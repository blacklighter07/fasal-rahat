/** लोक सेवा गारंटी, सेवा 4.11: निराकरण की समय-सीमा 30 कार्य दिवस। */
export const SERVICE_DAYS = 30;

/**
 * केवल रविवार और तीन राष्ट्रीय अवकाश गिने जाते हैं। बाकी शासकीय अवकाश जोड़ने से समय-सीमा आगे बढ़ती,
 * इसलिए यह गणना कभी देर से चेतावनी नहीं देती।
 */
const NATIONAL_HOLIDAYS = new Set(["01-26", "08-15", "10-02"]);

const DAY = 86_400_000;
const parse = (iso: string) => new Date(`${iso.slice(0, 10)}T00:00:00Z`);
const format = (d: Date) => d.toISOString().slice(0, 10);

export function todayIST(now = new Date()): string {
  return format(new Date(now.getTime() + 5.5 * 3_600_000));
}

export function isWorkingDay(iso: string): boolean {
  return parse(iso).getUTCDay() !== 0 && !NATIONAL_HOLIDAYS.has(iso.slice(5, 10));
}

export function addDays(iso: string, days: number): string {
  return format(new Date(parse(iso).getTime() + days * DAY));
}

export function addWorkingDays(iso: string, days: number): string {
  let current = iso.slice(0, 10);
  const step = days < 0 ? -1 : 1;
  for (let left = Math.abs(days); left > 0; ) {
    current = addDays(current, step);
    if (isWorkingDay(current)) left--;
  }
  return current;
}

/** from के बाद से to तक (to सहित) कार्य दिवस; to पहले हो तो ऋणात्मक। */
export function workingDaysBetween(from: string, to: string): number {
  const [a, b] = [from.slice(0, 10), to.slice(0, 10)];
  if (a > b) return -workingDaysBetween(b, a);
  let count = 0;
  for (let d = a; d < b; ) {
    d = addDays(d, 1);
    if (isWorkingDay(d)) count++;
  }
  return count;
}

export const dueDate = (receivedOn: string) => addWorkingDays(receivedOn, SERVICE_DAYS);

export function showDate(iso: string): string {
  return new Intl.DateTimeFormat("hi-IN-u-nu-latn", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(parse(iso));
}

export function showDateTime(isoUtc: string): string {
  return new Intl.DateTimeFormat("hi-IN-u-nu-latn", {
    day: "numeric",
    month: "long",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    timeZone: "Asia/Kolkata",
  }).format(new Date(isoUtc));
}
