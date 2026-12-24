/** हिंदी कीबोर्ड से ०-९ आएँ तो 0-9 में बदलता है, ताकि संख्या वाले खाने दोनों स्वीकार करें। */
export const latinDigits = (s: string) => s.replace(/[०-९]/g, (d) => String(d.charCodeAt(0) - 0x0966));

/** खाली खाना undefined, बाकी संख्या। "1,20,000" भी चलता है। */
export function toNumber(s: string): number | undefined {
  const clean = latinDigits(s).replace(/[,\s%]/g, "");
  if (!clean) return undefined;
  const n = Number(clean);
  return Number.isFinite(n) ? n : undefined;
}
