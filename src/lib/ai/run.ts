import { GoogleGenAI } from "@google/genai";
import { z } from "zod";
import type { Task } from "./tasks.ts";

export type AiResult<T> = { ok: true; data: T } | { ok: false; message: string };
export type AiUsage = { ok: boolean; ms: number; inputTokens: number; outputTokens: number };

export const aiConfigured = () => Boolean(process.env.GEMINI_API_KEY);

const MANUAL = "आप बिना AI के आगे बढ़ सकते हैं।";

export type AiClient = Pick<GoogleGenAI, "interactions">;

let shared: AiClient | undefined;
const client = () => (shared ??= new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY }));

export async function runTask<T>(task: Task<T>, gemini: AiClient = client()): Promise<{ result: AiResult<T>; usage: AiUsage }> {
  const started = Date.now();
  let tokens = { inputTokens: 0, outputTokens: 0 };
  const done = (result: AiResult<T>) => ({ result, usage: { ok: result.ok, ms: Date.now() - started, ...tokens } });

  try {
    const response = await gemini.interactions.create(
      {
        model: process.env.AI_MODEL || "gemini-helium",
        system_instruction: task.system,
        input: task.prompt,
        // Google के पास अनुरोध जमा न रहे।
        store: false,
        generation_config: { thinking_level: "low", max_output_tokens: 8000 },
        response_format: { type: "text", mime_type: "application/json", schema: z.toJSONSchema(task.schema) },
      },
      // एक कोशिश 25 सेकंड, एक बार दोबारा: कुल मिलाकर होस्टिंग की 60 सेकंड की सीमा के भीतर।
      { timeout: 25_000, maxRetries: 1 },
    );
    const used = response.usage;
    tokens = { inputTokens: used?.total_input_tokens ?? 0, outputTokens: (used?.total_output_tokens ?? 0) + (used?.total_thought_tokens ?? 0) };
    const data = response.status === "completed" ? parse(task.schema, response.output_text) : undefined;
    if (!data) {
      console.error("ai: unusable output", response.status);
      return done({ ok: false, message: `AI इस बार सही जवाब नहीं दे पाया। ${MANUAL}` });
    }
    return done({ ok: true, data });
  } catch (error) {
    return done({ ok: false, message: `${explain(error)} ${MANUAL}` });
  }
}

function parse<T>(schema: z.ZodType<T>, text = ""): T | undefined {
  try {
    return schema.safeParse(JSON.parse(text)).data;
  } catch {
    return undefined;
  }
}

function explain(error: unknown): string {
  // संदेश में प्रकरण की जानकारी हो सकती है, इसलिए लॉग में केवल किस्म और स्थिति जाती है।
  // SDK अपनी त्रुटियों की क्लास बाहर नहीं देता, इसलिए नाम और HTTP स्थिति से पहचानते हैं।
  const name = error instanceof Error ? error.name : "unknown";
  const { status, body } = (error ?? {}) as { status?: number; body?: unknown };
  console.error("ai: call failed", name, status ?? "");
  if (name === "APIConnectionTimeoutError") return "AI ने समय पर जवाब नहीं दिया।";
  if (name === "APIConnectionError") return "AI सेवा से संपर्क नहीं हो पाया।";
  if (status === 429) return "AI पर अभी बहुत काम है। थोड़ी देर में फिर कोशिश करें।";
  // गलत कुंजी पर Google 400 भेजता है, 401 नहीं।
  if (status === 401 || status === 403 || String(body).includes("API_KEY_INVALID")) return "AI सेवा की कुंजी काम नहीं कर रही है।";
  return "AI सहायता अभी नहीं मिल पाई।";
}
