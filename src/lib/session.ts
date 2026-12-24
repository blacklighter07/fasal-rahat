import { createHmac, timingSafeEqual } from "node:crypto";

/** कुकी में केवल कर्मचारी की ID और समाप्ति का समय, HMAC हस्ताक्षर के साथ। भूमिका हर बार डेटाबेस से पढ़ी जाती है। */
export const SESSION_SECONDS = 12 * 3600;

function secret(): string {
  const value = process.env.SESSION_SECRET;
  if (value && value.length >= 32) return value;
  if (process.env.NODE_ENV === "production") throw new Error("SESSION_SECRET must be set to at least 32 characters");
  return "local-development-only-secret-000000";
}

const sign = (body: string) => createHmac("sha256", secret()).update(body).digest("base64url");

export function createToken(userId: string, now = Date.now()): string {
  const body = `${userId}.${Math.floor(now / 1000) + SESSION_SECONDS}`;
  return `${body}.${sign(body)}`;
}

export function readToken(token: string | undefined, now = Date.now()): string | null {
  const [userId, expires, signature] = token?.split(".") ?? [];
  if (!userId || !expires || !signature) return null;
  const expected = Buffer.from(sign(`${userId}.${expires}`));
  const given = Buffer.from(signature);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  return Number(expires) * 1000 > now ? userId : null;
}
