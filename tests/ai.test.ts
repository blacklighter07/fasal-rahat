import Anthropic from "@anthropic-ai/sdk";
import { describe, expect, it, vi } from "vitest";
import { factsText, redact } from "../src/lib/ai/facts.ts";
import { runTask } from "../src/lib/ai/run.ts";
import { groundSurvey, visitTask } from "../src/lib/ai/tasks.ts";
import { app, survey } from "./fixtures.ts";

const empty = { crop: null, cropType: null, affectedArea: null, damagePercent: null, cause: null, witnesses: null, missing: [] };

describe("AI को जाने वाली जानकारी", () => {
  it("नाम, मोबाइल, खाता और IFSC नहीं जाते", () => {
    const text = factsText(app({ description: "मैं हरिओम, खाता 1002 0030 0401, IFSC SBIN0001234, फोन 9000000001", survey: { ...survey, notes: "मोहनलाल मौके पर मिले" } }));
    for (const secret of ["हरिओम", "कुशवाह", "मोहनलाल", "9000000001", "100200300401", "0401", "SBIN", "24.1"]) expect(text).not.toContain(secret);
    expect(text).toContain("112/2");
  });

  it("ड़ दो में से किसी भी रूप में लिखा हो, नाम हटता है", () => {
    const farmer = { farmerName: "गौड़ा", fatherName: "" };
    for (const written of ["गौ\u095Cा", "गौ\u0921\u093Cा"]) expect(redact(`${written} मिले`, farmer)).toBe("[किसान] मिले");
  });

  it("रकबा और तारीख जैसे छोटे अंक नहीं हटते", () => {
    expect(redact("खसरा 112/2 में 1.25 हेक्टेयर, 60%", app())).toBe("खसरा 112/2 में 1.25 हेक्टेयर, 60%");
  });
});

describe("सर्वे नोट से भरे मान", () => {
  const notes = "चना गिरा हुआ है। करीब 1.2 हेक्टेयर में नुकसान, 60 फीसदी।";

  it("नोट में मौजूद शब्द वाला मान रखा जाता है", () => {
    const draft = groundSurvey({ ...empty, crop: { value: "चना", quote: "चना गिरा हुआ" }, damagePercent: { value: 60, quote: "60 फीसदी" } }, notes);
    expect(draft.fields).toEqual({ crop: { value: "चना", quote: "चना गिरा हुआ" }, damagePercent: { value: "60", quote: "60 फीसदी" } });
  });

  it("गढ़ा हुआ उद्धरण या असंभव प्रतिशत हटता है", () => {
    const draft = groundSurvey({ ...empty, cause: { value: "ola", quote: "ओले गिरे थे" }, crop: { value: "चना", quote: " " }, damagePercent: { value: 160, quote: "60 फीसदी" } }, notes);
    expect(draft.fields).toEqual({});
  });

  it("बीघा को हेक्टेयर मानकर नहीं भरता", () => {
    const draft = groundSurvey({ ...empty, affectedArea: { value: { number: 3, unit: "bigha" }, quote: "3 बीघा" } }, "3 बीघा में नुकसान");
    expect(draft.fields.affectedHa).toBeUndefined();
    expect(draft.missing[0]).toContain("3 बीघा");
  });
});

describe("AI न चले तो", () => {
  const withParse = (parse: () => Promise<unknown>) => ({ beta: { messages: { parse } } }) as unknown as Anthropic;
  const task = visitTask(app(), []);
  const usage = { input_tokens: 10, output_tokens: 5 };

  it("सही जवाब लौटता है", async () => {
    const data = { summary: "सार", look: [] };
    const { result, usage: used } = await runTask(task, withParse(async () => ({ stop_reason: "end_turn", parsed_output: data, usage })));
    expect(result).toEqual({ ok: true, data });
    expect(used).toMatchObject({ ok: true, inputTokens: 10, outputTokens: 5 });
  });

  it.each(["refusal", "max_tokens", "schema_enforcement_failed"])("%s पर अधूरा जवाब नहीं दिखाता", async (stop_reason) => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { result } = await runTask(task, withParse(async () => ({ stop_reason, parsed_output: { summary: "आधा" }, usage })));
    expect(result.ok).toBe(false);
  });

  it("समय निकलने पर साफ़ संदेश, और हाथ से काम का रास्ता", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { result } = await runTask(task, withParse(async () => { throw new Anthropic.APIConnectionTimeoutError(); }));
    expect(result).toEqual({ ok: false, message: "AI ने समय पर जवाब नहीं दिया। आप बिना AI के आगे बढ़ सकते हैं।" });
  });
});
