"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { redact } from "@/lib/ai/facts";
import { aiConfigured, runTask, type AiResult } from "@/lib/ai/run";
import { caseTask, groundSurvey, objectionTask, reasonTask, surveyTask, visitTask, type CaseBrief, type ObjectionHelp, type ReasonDraft, type SurveyDraft, type Task, type VisitBrief } from "@/lib/ai/tasks";
import { runChecks } from "@/lib/checks";
import { todayIST } from "@/lib/dates";
import { checkPassword } from "@/lib/password";
import { seed } from "@/lib/seed";
import { currentUser, demoMode, endSession, getDb, startSession } from "@/lib/server";
import { countAiCalls, createByPatwari, findLogin, getApplication, intakeSchema, listNeighbours, logAiCall, runCommand } from "@/lib/store";
import { canAct, commandSchema, WorkflowError } from "@/lib/workflow";

export type ActionResult = { ok: true; id: string } | { ok: false; error: string; field?: string };

const SIGNED_OUT = "सत्र समाप्त हो गया है। दोबारा लॉगिन करें।";
const clock = () => ({ now: new Date().toISOString(), today: todayIST() });

const invalid = (error: z.ZodError): ActionResult => {
  const issue = error.issues[0]!;
  return { ok: false, error: issue.message, field: String(issue.path.at(-1) ?? "") };
};

async function guarded(work: () => Promise<ActionResult>): Promise<ActionResult> {
  try {
    return await work();
  } catch (error) {
    if (error instanceof WorkflowError) return { ok: false, error: error.message };
    console.error("action failed", error);
    return { ok: false, error: "कुछ गड़बड़ हुई और बदलाव सहेजा नहीं गया। दोबारा कोशिश करें।" };
  }
}

export async function login(_: string | null, form: FormData): Promise<string | null> {
  const username = String(form.get("username") ?? "").trim().toLowerCase();
  const found = await findLogin(await getDb(), username);
  if (!found || !checkPassword(String(form.get("password") ?? ""), found.passHash)) return "नाम या पासवर्ड सही नहीं है।";
  await startSession(found.user.id);
  redirect("/");
}

export async function logout() {
  await endSession();
  redirect("/login");
}

export async function resetDemo() {
  if (!demoMode() || !(await currentUser())) return;
  await seed(await getDb());
  redirect("/");
}

const MAX_PHOTO = 600_000;

function decodePhoto(base64: string): Uint8Array {
  const bytes = Buffer.from(base64, "base64");
  const isJpeg = bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  if (!isJpeg || bytes.length > MAX_PHOTO) throw new WorkflowError("फोटो सही नहीं है या बहुत बड़ा है। दोबारा खींचें।");
  return bytes;
}

export async function submitCommand(id: string, version: number, command: unknown, photo?: string | null): Promise<ActionResult> {
  return guarded(async () => {
    const user = await currentUser();
    if (!user) return { ok: false, error: SIGNED_OUT };
    const parsed = commandSchema.safeParse(command);
    if (!parsed.success) return invalid(parsed.error);
    await runCommand(await getDb(), user, String(id), Number(version), parsed.data, clock(), photo ? decodePhoto(photo) : null);
    return { ok: true, id };
  });
}

export async function createCase(intake: unknown): Promise<ActionResult> {
  return guarded(async () => {
    const user = await currentUser();
    if (!user) return { ok: false, error: SIGNED_OUT };
    const parsed = intakeSchema.safeParse(intake);
    if (!parsed.success) return invalid(parsed.error);
    return { ok: true, id: await createByPatwari(await getDb(), user, parsed.data, clock()) };
  });
}

const askSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("visit") }),
  z.object({ kind: z.literal("survey"), text: z.string().trim().min(10).max(3000) }),
  z.object({ kind: z.literal("objection"), text: z.string().trim().min(5).max(1500) }),
  z.object({ kind: z.literal("case") }),
  z.object({ kind: z.literal("reason"), decision: z.enum(["approve", "reject", "return", "forward"]), text: z.string().trim().max(1500) }),
]);
export type Ask = z.infer<typeof askSchema>;
type Answers = { visit: VisitBrief; survey: SurveyDraft; objection: ObjectionHelp; case: CaseBrief; reason: ReasonDraft };

export async function askAi<K extends Ask["kind"]>(id: string, input: Extract<Ask, { kind: K }>): Promise<AiResult<Answers[K]>> {
  const fail = (message: string) => ({ ok: false as const, message });
  const user = await currentUser();
  if (!user) return fail(SIGNED_OUT);
  const parsed = askSchema.safeParse(input);
  if (!parsed.success) return fail("पहले थोड़ा और लिखें, फिर AI की मदद लें।");
  if (!aiConfigured()) return fail("इस सर्वर पर AI चालू नहीं है। आप बिना AI के आगे बढ़ सकते हैं।");

  const db = await getDb();
  const app = await getApplication(db, user, String(id));
  if (!app || !canAct(user, app)) return fail("यह प्रकरण अभी आपके पास नहीं है।");
  const dayAgo = new Date(Date.now() - 86_400_000).toISOString();
  if ((await countAiCalls(db, dayAgo)) >= Number(process.env.AI_DAILY_LIMIT || 200)) return fail("आज की AI सीमा पूरी हो गई है। आप बिना AI के आगे बढ़ सकते हैं।");

  const ask = parsed.data;
  const checks = runChecks(app, await listNeighbours(db, app));
  const words = "text" in ask ? redact(ask.text, app) : "";

  const run = async <T>(task: Task<T>): Promise<AiResult<T>> => {
    const { result, usage } = await runTask(task);
    await logAiCall(db, { at: new Date().toISOString(), userId: user.id, applicationId: app.id, task: ask.kind, ...usage });
    return result;
  };

  const answer = async (): Promise<AiResult<Answers[Ask["kind"]]>> => {
    switch (ask.kind) {
      case "visit":
        return run(visitTask(app, checks));
      case "survey": {
        const raw = await run(surveyTask(app, words));
        return raw.ok ? { ok: true, data: groundSurvey(raw.data, words) } : raw;
      }
      case "objection":
        return run(objectionTask(app, words));
      case "case":
        return run(caseTask(app, checks));
      case "reason":
        return run(reasonTask(app, checks, ask.decision, words));
    }
  };
  return (await answer()) as AiResult<Answers[K]>;
}
