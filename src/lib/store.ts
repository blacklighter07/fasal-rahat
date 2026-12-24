import type { Client, InValue, Row, Transaction } from "@libsql/client";
import { z } from "zod";
import { CAUSES, type Application, type Cause, type HistoryEntry, type Stage, type User } from "./types.ts";
import { canView, decide, WorkflowError, type Command } from "./workflow.ts";

type Db = Pick<Client | Transaction, "execute">;

const COLUMNS = `a.*, EXISTS (SELECT 1 FROM photos p WHERE p.application_id = a.id) AS has_photo`;

const toUser = (r: Row): User => ({ id: String(r.id), username: String(r.username), name: String(r.name), role: r.role as User["role"], halka: r.halka as string | null });

const json = <T>(v: unknown): T | null => (typeof v === "string" ? (JSON.parse(v) as T) : null);

const toApplication = (r: Row): Application => ({
  id: String(r.id),
  version: Number(r.version),
  stage: r.stage as Stage,
  halka: String(r.halka),
  village: String(r.village),
  farmerName: String(r.farmer_name),
  fatherName: String(r.father_name),
  mobile: String(r.mobile),
  bankAccount: String(r.bank_account),
  ifsc: String(r.ifsc),
  khasra: String(r.khasra),
  holdingHa: Number(r.holding_ha),
  claimedCrop: String(r.claimed_crop),
  claimedHa: Number(r.claimed_ha),
  cause: r.cause as Cause,
  lossDate: String(r.loss_date),
  description: String(r.description),
  source: r.source as Application["source"],
  receivedOn: String(r.received_on),
  survey: json(r.survey),
  publication: json(r.publication),
  sanctioned: r.sanctioned === null ? null : Number(r.sanctioned),
  paymentRef: r.payment_ref as string | null,
  decidedOn: r.decided_on as string | null,
  returned: Boolean(r.returned),
  hasPhoto: Boolean(r.has_photo),
});

export async function findUser(db: Db, id: string): Promise<User | null> {
  const { rows } = await db.execute({ sql: "SELECT * FROM users WHERE id = ?", args: [id] });
  return rows[0] ? toUser(rows[0]) : null;
}

export async function findLogin(db: Db, username: string): Promise<{ user: User; passHash: string } | null> {
  const { rows } = await db.execute({ sql: "SELECT * FROM users WHERE username = ?", args: [username] });
  return rows[0] ? { user: toUser(rows[0]), passHash: String(rows[0].pass_hash) } : null;
}

/** पटवारी को केवल अपना हल्का दिखता है; यह सीमा SQL में है, स्क्रीन पर नहीं। */
export async function listApplications(db: Db, user: User): Promise<Application[]> {
  const mine = user.role === "patwari";
  const { rows } = await db.execute({
    sql: `SELECT ${COLUMNS} FROM applications a ${mine ? "WHERE a.halka = ?" : ""} ORDER BY a.received_on, a.id`,
    args: mine ? [user.halka] : [],
  });
  return rows.map(toApplication);
}

export async function getApplication(db: Db, user: User, id: string): Promise<Application | null> {
  const { rows } = await db.execute({ sql: `SELECT ${COLUMNS} FROM applications a WHERE a.id = ?`, args: [id] });
  const app = rows[0] ? toApplication(rows[0]) : null;
  return app && canView(user, app) ? app : null;
}

/** उसी गाँव में 90 दिन के भीतर की क्षति वाले दूसरे आवेदन, दोहरे दावे की जाँच के लिए। */
export async function listNeighbours(db: Db, app: Application): Promise<Application[]> {
  const { rows } = await db.execute({
    sql: `SELECT ${COLUMNS} FROM applications a
          WHERE a.village = ? AND a.id <> ? AND a.stage <> 'nirast' AND abs(julianday(a.loss_date) - julianday(?)) <= 90`,
    args: [app.village, app.id, app.lossDate],
  });
  return rows.map(toApplication);
}

export async function listHistory(db: Db, applicationId: string): Promise<HistoryEntry[]> {
  const { rows } = await db.execute({ sql: "SELECT * FROM history WHERE application_id = ? ORDER BY id", args: [applicationId] });
  return rows.map((r) => ({
    id: Number(r.id),
    at: String(r.at),
    actorName: String(r.actor_name),
    actorRole: r.actor_role as HistoryEntry["actorRole"],
    action: String(r.action),
    from: r.from_stage as Stage | null,
    to: r.to_stage as Stage,
    note: String(r.note),
    ai: r.ai as string | null,
  }));
}

export async function getPhoto(db: Db, applicationId: string): Promise<ArrayBuffer | null> {
  const { rows } = await db.execute({ sql: "SELECT bytes FROM photos WHERE application_id = ?", args: [applicationId] });
  return (rows[0]?.bytes as ArrayBuffer | undefined) ?? null;
}

type NewHistory = { applicationId: string; at: string; actor: User | null; action: string; from: Stage | null; to: Stage; note: string; ai?: string | null };

export async function addHistory(db: Db, h: NewHistory) {
  await db.execute({
    sql: `INSERT INTO history (application_id, at, actor_id, actor_name, actor_role, action, from_stage, to_stage, note, ai)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    args: [h.applicationId, h.at, h.actor?.id ?? null, h.actor?.name ?? "लोक सेवा केंद्र", h.actor?.role ?? "system", h.action, h.from, h.to, h.note, h.ai ?? null],
  });
}

const PATCH_COLUMNS = {
  khasra: "khasra",
  mobile: "mobile",
  bankAccount: "bank_account",
  ifsc: "ifsc",
  survey: "survey",
  publication: "publication",
  sanctioned: "sanctioned",
  paymentRef: "payment_ref",
  decidedOn: "decided_on",
  returned: "returned",
} as const satisfies Partial<Record<keyof Application, string>>;

const toSql = (v: unknown): InValue => (v !== null && typeof v === "object" ? JSON.stringify(v) : typeof v === "boolean" ? Number(v) : (v as InValue));

/**
 * प्रकरण आगे बढ़ाने का एकमात्र रास्ता। नियम decide() तय करता है; यहाँ बदलाव और इतिहास एक ही
 * लेन-देन में लिखे जाते हैं। version से दो लोगों का एक साथ किया निर्णय टकराता नहीं।
 */
export async function runCommand(
  db: Client,
  user: User,
  id: string,
  version: number,
  command: Command,
  clock: { now: string; today: string },
  photo?: Uint8Array | null,
): Promise<Application> {
  const tx = await db.transaction("write");
  try {
    const app = await getApplication(tx, user, id);
    if (!app) throw new WorkflowError("यह प्रकरण नहीं मिला।");
    if (app.version !== version) throw new WorkflowError("इस बीच प्रकरण बदल चुका है। पेज दोबारा खोलकर देखें।");
    const out = decide(app, user, command, clock.today);

    const sets = ["stage = ?", "version = version + 1"];
    const args: InValue[] = [out.to];
    for (const [key, column] of Object.entries(PATCH_COLUMNS)) {
      if (key in out.patch) {
        sets.push(`${column} = ?`);
        args.push(toSql(out.patch[key as keyof typeof PATCH_COLUMNS]));
      }
    }
    await tx.execute({ sql: `UPDATE applications SET ${sets.join(", ")} WHERE id = ?`, args: [...args, id] });
    if (photo && command.type === "survey") {
      await tx.execute({ sql: "INSERT INTO photos VALUES (?, ?) ON CONFLICT (application_id) DO UPDATE SET bytes = excluded.bytes", args: [id, photo] });
    }
    await addHistory(tx, { applicationId: id, at: clock.now, actor: user, action: out.label, from: app.stage, to: out.to, note: out.note, ai: out.ai });
    await tx.commit();
    return { ...app, ...out.patch, stage: out.to, version: version + 1 };
  } finally {
    tx.close();
  }
}

const text = (message: string, max = 80) => z.string().trim().normalize("NFC").min(2, message).max(max);
const hectares = (message: string) => z.number(message).positive(message).max(100, "रकबा हेक्टेयर में भरें");

export const intakeSchema = z.object({
  village: text("गाँव चुनें"),
  farmerName: text("किसान का नाम भरें"),
  fatherName: text("पिता/पति का नाम भरें"),
  mobile: z.string().trim().regex(/^[6-9]\d{9}$/, "मोबाइल नंबर 10 अंक का हो"),
  bankAccount: z.string().trim().regex(/^(\d{9,18})?$/, "खाता नंबर 9 से 18 अंक का हो"),
  ifsc: z.string().trim().toUpperCase().regex(/^([A-Z]{4}0[A-Z0-9]{6})?$/, "IFSC 11 अक्षर का हो, जैसे SBIN0001234"),
  khasra: z.string().trim().min(1, "खसरा नंबर भरें").max(60),
  holdingHa: hectares("खाते का कुल रकबा भरें"),
  claimedCrop: text("फसल का नाम भरें", 60),
  claimedHa: hectares("प्रभावित रकबा भरें"),
  cause: z.enum(Object.keys(CAUSES) as [Cause, ...Cause[]], "क्षति का कारण चुनें"),
  lossDate: z.iso.date("क्षति की तारीख भरें"),
  description: z.string().trim().max(800),
});
export type Intake = z.infer<typeof intakeSchema>;

export type InsertRow = Intake & { halka: string; source: Application["source"]; receivedOn: string };

export async function insertApplication(db: Db, row: InsertRow): Promise<string> {
  const year = row.receivedOn.slice(0, 4);
  const { rows } = await db.execute({ sql: "SELECT max(id) AS last FROM applications WHERE id LIKE ?", args: [`FR-${year}-%`] });
  const next = Number(String(rows[0]?.last ?? "0").slice(-4)) + 1;
  const id = `FR-${year}-${String(next).padStart(4, "0")}`;
  await db.execute({
    sql: `INSERT INTO applications (id, stage, halka, village, farmer_name, father_name, mobile, bank_account, ifsc, khasra,
            holding_ha, claimed_crop, claimed_ha, cause, loss_date, description, source, received_on)
          VALUES (?, 'janch', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    args: [id, row.halka, row.village, row.farmerName, row.fatherName, row.mobile, row.bankAccount, row.ifsc, row.khasra, row.holdingHa, row.claimedCrop, row.claimedHa, row.cause, row.lossDate, row.description, row.source, row.receivedOn],
  });
  return id;
}

/** पटवारी का सीधे दर्ज किया प्रकरण: RBC 6-4 कण्डिका 6, व्यापक आपदा में किसान का आवेदन अनिवार्य नहीं। */
export async function createByPatwari(db: Client, user: User, intake: Intake, clock: { now: string; today: string }): Promise<string> {
  if (user.role !== "patwari" || !user.halka) throw new WorkflowError("नया प्रकरण केवल पटवारी दर्ज कर सकता है।");
  if (intake.lossDate > clock.today) throw new WorkflowError("क्षति की तारीख आज के बाद की नहीं हो सकती।");
  const tx = await db.transaction("write");
  try {
    const id = await insertApplication(tx, { ...intake, halka: user.halka, source: "patwari", receivedOn: clock.today });
    await addHistory(tx, { applicationId: id, at: clock.now, actor: user, action: "पटवारी ने प्रकरण दर्ज किया", from: null, to: "janch", note: "" });
    await tx.commit();
    return id;
  } finally {
    tx.close();
  }
}

export async function countAiCalls(db: Db, since: string): Promise<number> {
  const { rows } = await db.execute({ sql: "SELECT count(*) AS n FROM ai_calls WHERE at >= ?", args: [since] });
  return Number(rows[0]?.n ?? 0);
}

export async function logAiCall(db: Db, c: { at: string; userId: string; applicationId: string; task: string; ok: boolean; ms: number; inputTokens: number; outputTokens: number }) {
  await db.execute({
    sql: "INSERT INTO ai_calls (at, user_id, application_id, task, ok, ms, input_tokens, output_tokens) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
    args: [c.at, c.userId, c.applicationId, c.task, Number(c.ok), c.ms, c.inputTokens, c.outputTokens],
  });
}

export async function listHistoryFor(db: Db, applicationIds: string[]): Promise<Map<string, HistoryEntry[]>> {
  const all = await Promise.all(applicationIds.map(async (id) => [id, await listHistory(db, id)] as const));
  return new Map(all);
}
