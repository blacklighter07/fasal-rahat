import { describe, expect, it } from "vitest";
import { runChecks } from "../src/lib/checks.ts";
import { addWorkingDays, dueDate, workingDaysBetween } from "../src/lib/dates.ts";
import { urgency } from "../src/lib/priority.ts";
import type { Role, Stage } from "../src/lib/types.ts";
import { commandSchema, decide, WorkflowError, type Command } from "../src/lib/workflow.ts";
import { app, survey, user } from "./fixtures.ts";

const TODAY = "2026-11-20";
const why = "मौके और अभिलेख से मिलान किया।";
const publication = { publishedOn: "2026-11-12", place: "पंचायत भवन", readAloud: true, panchayatVerified: true, objection: "", resolution: "" } as const;
const commands: Command[] = [
  { type: "accept" },
  { type: "ask_farmer", reason: why },
  { type: "corrected", khasra: "9", mobile: "9000000001", bankAccount: "100200300401", ifsc: "SBIN0001234" },
  { type: "survey", survey, aiNote: null },
  { type: "publish", publication },
  { type: "resurvey", reason: why },
  { type: "approve", reason: why },
  { type: "forward", reason: why },
  { type: "reject", reason: why },
  { type: "return", reason: why },
  { type: "pay", reference: "TXN-123456" },
];
const roles: Role[] = ["patwari", "tehsildar", "sdo"];
const stages: Stage[] = ["janch", "sudhar", "survey", "prakashan", "nirnay", "sdo", "bhugtan", "poorn", "nirast"];

describe("कार्यप्रवाह", () => {
  it("हर भूमिका × चरण × काम में से केवल तय रास्ते खुलते हैं", () => {
    const allowed: string[] = [];
    for (const role of roles)
      for (const stage of stages)
        for (const command of commands) {
          // 60,000 की राशि: तहसीलदार की सीमा से ऊपर, SDO की सीमा में
          const file = app({ stage, holdingHa: 6, survey: { ...survey, affectedHa: 60000 / 14600 } });
          try {
            allowed.push(`${role}:${stage}:${command.type}>${decide(file, user(role), command, TODAY).to}`);
          } catch (e) {
            expect(e).toBeInstanceOf(WorkflowError);
          }
        }
    expect(allowed).toEqual([
      "patwari:janch:accept>survey",
      "patwari:janch:ask_farmer>sudhar",
      "patwari:sudhar:corrected>janch",
      "patwari:survey:survey>prakashan",
      "patwari:prakashan:publish>nirnay",
      "patwari:prakashan:resurvey>survey",
      "tehsildar:nirnay:forward>sdo",
      "tehsildar:nirnay:reject>nirast",
      "tehsildar:nirnay:return>survey",
      "tehsildar:bhugtan:pay>poorn",
      "sdo:sdo:approve>bhugtan",
      "sdo:sdo:reject>nirast",
      "sdo:sdo:return>survey",
    ]);
  });

  it("तहसीलदार 50,000 तक स्वीकृत कर सकता है, और तब SDO को नहीं भेज सकता", () => {
    const file = app({ stage: "nirnay", survey });
    const out = decide(file, user("tehsildar"), { type: "approve", reason: why }, TODAY);
    expect(out.patch).toMatchObject({ sanctioned: 17000, decidedOn: TODAY });
    expect(() => decide(file, user("tehsildar"), { type: "forward", reason: why }, TODAY)).toThrow(/आपकी सीमा में/);
  });

  it("25% से कम क्षति स्वीकृत नहीं हो सकती", () => {
    const file = app({ stage: "nirnay", survey: { ...survey, damagePercent: 20 } });
    expect(() => decide(file, user("tehsildar"), { type: "approve", reason: why }, TODAY)).toThrow(/25%/);
  });

  it("दूसरे हल्के का पटवारी कुछ नहीं कर सकता", () => {
    expect(() => decide(app(), user("patwari", "13"), { type: "accept" }, TODAY)).toThrow(/अधिकार/);
  });

  it("सर्वे की तारीख क्षति से पहले या भविष्य की नहीं हो सकती", () => {
    for (const visitedOn of ["2026-10-31", "2026-11-21"]) {
      expect(() => decide(app({ stage: "survey" }), user("patwari"), { type: "survey", survey: { ...survey, visitedOn }, aiNote: null }, TODAY)).toThrow(WorkflowError);
    }
  });

  it("बिना कारण अस्वीकृति और बिना निराकरण आपत्ति नहीं चलती", () => {
    expect(commandSchema.safeParse({ type: "reject", reason: "  नहीं  " }).success).toBe(false);
    expect(commandSchema.safeParse({ type: "publish", publication: { ...publication, objection: "रकबा कम लिखा है" } }).success).toBe(false);
    expect(commandSchema.safeParse({ type: "publish", publication: { ...publication, readAloud: false } }).success).toBe(false);
  });

  it("लौटाने पर पुराना प्रकाशन हटता है ताकि सूची दोबारा लगे", () => {
    const out = decide(app({ stage: "nirnay", survey, publication }), user("tehsildar"), { type: "return", reason: why }, TODAY);
    expect(out.patch).toEqual({ returned: true, publication: null });
  });
});

describe("समय-सीमा और क्रम", () => {
  it("रविवार और राष्ट्रीय अवकाश नहीं गिने जाते", () => {
    expect(addWorkingDays("2026-11-21", 1)).toBe("2026-11-23"); // शनिवार → सोमवार
    expect(addWorkingDays("2026-10-01", 1)).toBe("2026-10-03"); // गांधी जयंती
    expect(workingDaysBetween("2026-11-02", dueDate("2026-11-02"))).toBe(30);
    expect(workingDaysBetween("2026-11-23", "2026-11-21")).toBe(-1);
  });

  it("देर वाला सबसे ऊपर, फिर कम समय, फिर लौटा हुआ, फिर बाकी", () => {
    const today = "2026-12-22";
    const at = (receivedOn: string, returned = false) => urgency({ receivedOn, returned, stage: "survey" }, today).rank;
    const late = at("2026-11-02"), soon = at("2026-11-20"), back = at("2026-12-10", true), fresh = at("2026-12-10");
    expect([fresh, back, soon, late].sort((a, b) => a - b)).toEqual([late, soon, back, fresh]);
  });
});

describe("नियम वाली जाँच", () => {
  it("साफ़ प्रकरण पर कोई चेतावनी नहीं", () => {
    expect(runChecks(app({ survey }))).toEqual([]);
  });

  it("दोहरा खसरा, अधूरा बैंक, सीमा वाला प्रतिशत पकड़ता है", () => {
    const text = runChecks(app({ bankAccount: "12", khasra: "112/2, 113", survey: { ...survey, damagePercent: 51 } }), [
      { id: "FR-2026-0009", khasra: "113" },
    ]).map((c) => c.text).join("\n");
    expect(text).toMatch(/बैंक खाता/);
    expect(text).toMatch(/FR-2026-0009/);
    expect(text).toMatch(/50% की सीमा/);
  });

  it("खसरा 11 और 112 को एक नहीं मानता", () => {
    expect(runChecks(app({ khasra: "11" }), [{ id: "X", khasra: "112" }])).toEqual([]);
  });
});

describe("छोटे सहायक", () => {
  it("हिंदी अंक और कॉमा वाली संख्या", async () => {
    const { toNumber } = await import("../src/lib/digits.ts");
    expect([toNumber("१.२५"), toNumber("1,20,000"), toNumber("60%"), toNumber(""), toNumber("तीन")]).toEqual([1.25, 120000, 60, undefined, undefined]);
  });
});
