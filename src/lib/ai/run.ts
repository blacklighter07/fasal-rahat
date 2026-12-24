import { GoogleGenAI } from "@google/genai";
import { z } from "zod";
import type { Task } from "./tasks.ts";

export type AiResult<T> = { ok: true; data: T } | { ok: false; message: string };
export type AiUsage = { ok: boolean; ms: number; inputTokens: number; outputTokens: number };

export const aiConfigured = () => Boolean(process.env.GEMINI_API_KEY);

const BAD_KEY = "AI सेवा की कुंजी काम नहीं कर रही है।";
const MANUAL = "आप बिना AI के आगे बढ़ सकते हैं।";

export type AiClient = Pick<GoogleGenAI, "interactions">;

let shared: AiClient | undefined;
const client = () => (shared ??= new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY }));

// पहला मॉडल बेहतर लिखता है, पर कभी-कभी Google पर कतार लग जाती है। तब तेज़ मॉडल से जवाब लेते हैं।
// सबसे खराब हालत में 8 + 8 × 3 सेकंड: होस्टिंग की 60 सेकंड की सीमा के भीतर।
const attempts = () => [
  { model: process.env.AI_MODEL || "gemini-helium", thinking_level: "low" as const, timeout: 8_000, maxRetries: 0 },
  { model: "gemini-3.5-flash-lite", thinking_level: "minimal" as const, timeout: 8_000, maxRetries: 2 },
];

export async function runTask<T>(task: Task<T>, gemini: AiClient = client()): Promise<{ result: AiResult<T>; usage: AiUsage }> {
  const started = Date.now();
  const tokens = { inputTokens: 0, outputTokens: 0 };
  const done = (result: AiResult<T>) => ({ result, usage: { ok: result.ok, ms: Date.now() - started, ...tokens } });
  let problem = "";

  for (const { model, thinking_level, timeout, maxRetries } of attempts()) {
    try {
      const response = await gemini.interactions.create(
        {
          model,
          system_instruction: task.system,
          input: task.prompt,
          // Google के पास अनुरोध जमा न रहे।
          store: false,
          generation_config: { thinking_level, max_output_tokens: 8000 },
          response_format: { type: "text", mime_type: "application/json", schema: z.toJSONSchema(task.schema) },
        },
        { timeout, maxRetries },
      );
      const used = response.usage;
      tokens.inputTokens += used?.total_input_tokens ?? 0;
      tokens.outputTokens += (used?.total_output_tokens ?? 0) + (used?.total_thought_tokens ?? 0);
      const data = response.status === "completed" ? parse(task.schema, response.output_text) : undefined;
      if (data) return done({ ok: true, data });
      console.error("ai: unusable output", model, response.status);
      problem = "AI इस बार सही जवाब नहीं दे पाया।";
    } catch (error) {
      problem = explain(error, model);
      if (problem === BAD_KEY) break;
    }
  }
  return done({ ok: false, message: `${problem} ${MANUAL}` });
}

function parse<T>(schema: z.ZodType<T>, text = ""): T | undefined {
  try {
    return schema.safeParse(JSON.parse(text)).data;
  } catch {
    return undefined;
  }
}

function explain(error: unknown, model: string): string {
  // संदेश में प्रकरण की जानकारी हो सकती है, इसलिए लॉग में केवल किस्म और स्थिति जाती है।
  // SDK अपनी त्रुटियों की क्लास बाहर नहीं देता, इसलिए नाम और HTTP स्थिति से पहचानते हैं।
  const name = error instanceof Error ? error.name : "unknown";
  const { status, body } = (error ?? {}) as { status?: number; body?: unknown };
  console.error("ai: call failed", model, name, status ?? "");
  if (name === "APIConnectionTimeoutError") return "AI ने समय पर जवाब नहीं दिया।";
  if (name === "APIConnectionError") return "AI सेवा से संपर्क नहीं हो पाया।";
  if (status === 429 || status === 503) return "AI पर अभी बहुत काम है। थोड़ी देर में फिर कोशिश करें।";
  // गलत कुंजी पर Google 400 भेजता है, 401 नहीं।
  if (status === 401 || status === 403 || String(body).includes("API_KEY_INVALID")) return BAD_KEY;
  return "AI सहायता अभी नहीं मिल पाई।";
}
