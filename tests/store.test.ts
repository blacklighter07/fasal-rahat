import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Client } from "@libsql/client";
import { beforeAll, describe, expect, it } from "vitest";
import { openDb } from "../src/lib/db.ts";
import { checkPassword, hashPassword } from "../src/lib/password.ts";
import { seed } from "../src/lib/seed.ts";
import { createToken, readToken, SESSION_SECONDS } from "../src/lib/session.ts";
import { createByPatwari, findUser, getApplication, listApplications, listHistory, runCommand } from "../src/lib/store.ts";
import type { User } from "../src/lib/types.ts";
import { survey } from "./fixtures.ts";

const TODAY = "2026-12-22";
const clock = { now: "2026-12-22T06:00:00.000Z", today: TODAY };
const why = "अभिलेख और मौके से मिलान किया।";
let db: Client;
let patwari: User, other: User, tehsildar: User, sdo: User;

beforeAll(async () => {
  db = openDb(`file:${join(mkdtempSync(join(tmpdir(), "fasal-")), "test.db")}`);
  await seed(db, TODAY);
  [patwari, other, tehsildar, sdo] = (await Promise.all(["patwari12", "patwari13", "tehsildar", "sdo"].map((u) => findUser(db, `u-${u}`)))) as [User, User, User, User];
});

const intake = (over = {}) => ({
  village: "पीपलखेड़ी", farmerName: "परीक्षण किसान", fatherName: "परीक्षण पिता", mobile: "9000000099", bankAccount: "100200300499", ifsc: "DEMO0000012",
  khasra: "500", holdingHa: 3, claimedCrop: "चना", claimedHa: 2, cause: "ola" as const, lossDate: "2026-12-10", description: "", ...over,
});

describe("डेटाबेस के साथ पूरा रास्ता", () => {
  it("दर्ज करने से भुगतान तक, SDO होकर, हर कदम इतिहास में", async () => {
    const id = await createByPatwari(db, patwari, intake({ holdingHa: 6, claimedHa: 4 }), clock);
    const s = { ...survey, visitedOn: "2026-12-15", affectedHa: 4 };
    const publication = { publishedOn: "2026-12-18", place: "पंचायत भवन", readAloud: true, panchayatVerified: true, objection: "", resolution: "" } as const;
    let v = 1;
    await runCommand(db, patwari, id, v++, { type: "accept" }, clock);
    await runCommand(db, patwari, id, v++, { type: "survey", survey: s, aiNote: "AI से भरे: फसल" }, clock, new Uint8Array([0xff, 0xd8, 1]));
    await runCommand(db, patwari, id, v++, { type: "publish", publication }, clock);
    await expect(runCommand(db, tehsildar, id, v, { type: "approve", reason: why }, clock)).rejects.toThrow(/SDO को भेजें/);
    await runCommand(db, tehsildar, id, v++, { type: "forward", reason: why }, clock);
    await runCommand(db, sdo, id, v++, { type: "approve", reason: why }, clock);
    await runCommand(db, tehsildar, id, v++, { type: "pay", reference: "TXN-000001" }, clock);

    const file = (await getApplication(db, tehsildar, id))!;
    expect(file).toMatchObject({ stage: "poorn", sanctioned: 58400, paymentRef: "TXN-000001", hasPhoto: true });
    const history = await listHistory(db, id);
    expect(history.map((h) => h.to)).toEqual(["janch", "survey", "prakashan", "nirnay", "sdo", "bhugtan", "poorn"]);
    expect(history[2]!.ai).toBe("AI से भरे: फसल");
  });

  it("दो लोग एक साथ निर्णय लें तो दूसरा रुकता है और कुछ नहीं बदलता", async () => {
    const id = await createByPatwari(db, patwari, intake({ khasra: "501" }), clock);
    await runCommand(db, patwari, id, 1, { type: "accept" }, clock);
    await expect(runCommand(db, patwari, id, 1, { type: "ask_farmer", reason: why }, clock)).rejects.toThrow(/बदल चुका/);
    expect(await listHistory(db, id)).toHaveLength(2);
  });

  it("इतिहास बदला या मिटाया नहीं जा सकता", async () => {
    await expect(db.execute("UPDATE history SET note = 'x'")).rejects.toThrow(/append-only/);
    await expect(db.execute("DELETE FROM history")).rejects.toThrow(/append-only/);
  });

  it("पटवारी को दूसरे हल्के का प्रकरण न सूची में मिलता है, न सीधे", async () => {
    const mine = await listApplications(db, patwari);
    expect(new Set(mine.map((a) => a.halka))).toEqual(new Set(["12"]));
    expect(await getApplication(db, other, mine[0]!.id)).toBeNull();
    await expect(runCommand(db, other, mine[0]!.id, mine[0]!.version, { type: "accept" }, clock)).rejects.toThrow(/नहीं मिला/);
  });

  it("डेमो डेटा में हर चरण का कम से कम एक प्रकरण है, सुधार को छोड़कर", async () => {
    const stages = new Set((await listApplications(db, tehsildar)).map((a) => a.stage));
    expect([...stages].sort()).toEqual(["bhugtan", "janch", "nirast", "nirnay", "poorn", "prakashan", "sdo", "survey"]);
  });
});

describe("लॉगिन", () => {
  it("पासवर्ड और सत्र", () => {
    const hash = hashPassword("सही");
    expect(checkPassword("सही", hash)).toBe(true);
    expect(checkPassword("गलत", hash)).toBe(false);
    const token = createToken("u-1", 0);
    expect(readToken(token, 1000)).toBe("u-1");
    expect(readToken(token.replace("u-1", "u-2"), 1000)).toBeNull();
    expect(readToken(token, (SESSION_SECONDS + 1) * 1000)).toBeNull();
  });
});
