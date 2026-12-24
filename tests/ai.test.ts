import { describe, expect, it, vi } from "vitest";
import { factsText, redact } from "../src/lib/ai/facts.ts";
import { runTask, type AiClient } from "../src/lib/ai/run.ts";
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
  const withReply = (create: () => Promise<unknown>) => ({ interactions: { create } }) as unknown as AiClient;
  const task = visitTask(app(), []);
  const usage = { total_input_tokens: 10, total_output_tokens: 3, total_thought_tokens: 2 };
  const good = { summary: "सार", look: [] };

  it("सही जवाब लौटता है", async () => {
    const { result, usage: used } = await runTask(task, withReply(async () => ({ status: "completed", output_text: JSON.stringify(good), usage })));
    expect(result).toEqual({ ok: true, data: good });
    expect(used).toMatchObject({ ok: true, inputTokens: 10, outputTokens: 5 });
  });

  it("Google के पास अनुरोध जमा नहीं रहता", async () => {
    const create = vi.fn(async () => ({ status: "completed", output_text: JSON.stringify(good), usage }));
    await runTask(task, withReply(create));
    expect(create).toHaveBeenCalledWith(expect.objectContaining({ store: false }), expect.anything());
  });

  it("पहला मॉडल अटके तो दूसरा जवाब देता है", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const create = vi.fn()
      .mockRejectedValueOnce(Object.assign(new Error(), { name: "APIConnectionTimeoutError" }))
      .mockResolvedValueOnce({ status: "completed", output_text: JSON.stringify(good), usage });
    const { result } = await runTask(task, withReply(create));
    expect(result).toEqual({ ok: true, data: good });
    expect(create.mock.calls.map(([request]) => request.model)).toEqual(["gemini-helium", "gemini-3.5-flash-lite"]);
  });

  it("कुंजी गलत हो तो दूसरा मॉडल नहीं आज़माता", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const create = vi.fn().mockRejectedValue(Object.assign(new Error(), { name: "AuthenticationError", status: 401 }));
    await runTask(task, withReply(create));
    expect(create).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["अधूरा", "incomplete", JSON.stringify(good)],
    ["असफल", "failed", undefined],
    ["कटा हुआ JSON", "completed", '{"summary": "आ'],
    ["गलत ढाँचा", "completed", '{"summary": "आधा"}'],
  ])("%s जवाब नहीं दिखाता", async (_, status, output_text) => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { result } = await runTask(task, withReply(async () => ({ status, output_text, usage })));
    expect(result.ok).toBe(false);
  });

  it.each([
    [{ name: "APIConnectionTimeoutError" }, "AI ने समय पर जवाब नहीं दिया।"],
    [{ name: "RateLimitError", status: 429 }, "AI पर अभी बहुत काम है। थोड़ी देर में फिर कोशिश करें।"],
    [{ name: "BadRequestError", status: 400, body: '{"reason":"API_KEY_INVALID"}' }, "AI सेवा की कुंजी काम नहीं कर रही है।"],
    [{ name: "PermissionDeniedError", status: 403 }, "AI सेवा की कुंजी काम नहीं कर रही है।"],
  ])("$name पर साफ़ संदेश, और हाथ से काम का रास्ता", async (error, message) => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { result } = await runTask(task, withReply(async () => { throw Object.assign(new Error(), error); }));
    expect(result).toEqual({ ok: false, message: `${message} आप बिना AI के आगे बढ़ सकते हैं।` });
  });
});
