import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import type { Task } from "./tasks.ts";

export type AiResult<T> = { ok: true; data: T } | { ok: false; message: string };
export type AiUsage = { ok: boolean; ms: number; inputTokens: number; outputTokens: number };

export const aiConfigured = () => Boolean(process.env.ANTHROPIC_API_KEY);

const MANUAL = "आप बिना AI के आगे बढ़ सकते हैं।";

let shared: Anthropic | undefined;
// एक कोशिश 25 सेकंड, एक बार दोबारा: कुल मिलाकर होस्टिंग की 60 सेकंड की सीमा के भीतर।
const client = () => (shared ??= new Anthropic({ timeout: 25_000, maxRetries: 1 }));

export async function runTask<T>(task: Task<T>, anthropic: Anthropic = client()): Promise<{ result: AiResult<T>; usage: AiUsage }> {
  const started = Date.now();
  let tokens = { inputTokens: 0, outputTokens: 0 };
  const done = (result: AiResult<T>) => ({ result, usage: { ok: result.ok, ms: Date.now() - started, ...tokens } });

  try {
    const response = await anthropic.beta.messages.parse({
      model: process.env.AI_MODEL || "claude-opus-5-6",
      max_tokens: 8000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      system: task.system,
      messages: [{ role: "user", content: task.prompt }],
      output_config: { effort: "low", format: betaZodOutputFormat(task.schema) },
    });
    tokens = { inputTokens: response.usage.input_tokens, outputTokens: response.usage.output_tokens };
    if (response.stop_reason !== "end_turn" || !response.parsed_output) {
      console.error("ai: unusable output", response.stop_reason);
      return done({ ok: false, message: `AI इस बार सही जवाब नहीं दे पाया। ${MANUAL}` });
    }
    return done({ ok: true, data: response.parsed_output });
  } catch (error) {
    return done({ ok: false, message: `${explain(error)} ${MANUAL}` });
  }
}

function explain(error: unknown): string {
  // संदेश में प्रकरण की जानकारी हो सकती है, इसलिए लॉग में केवल किस्म और स्थिति जाती है।
  const status = error instanceof Anthropic.APIError ? error.status : undefined;
  console.error("ai: call failed", error instanceof Error ? error.constructor.name : "unknown", status ?? "");
  if (error instanceof Anthropic.APIConnectionTimeoutError) return "AI ने समय पर जवाब नहीं दिया।";
  if (error instanceof Anthropic.APIConnectionError) return "AI सेवा से संपर्क नहीं हो पाया।";
  if (error instanceof Anthropic.RateLimitError) return "AI पर अभी बहुत काम है। थोड़ी देर में फिर कोशिश करें।";
  if (error instanceof Anthropic.AuthenticationError || error instanceof Anthropic.PermissionDeniedError) return "AI सेवा की कुंजी काम नहीं कर रही है।";
  return "AI सहायता अभी नहीं मिल पाई।";
}
