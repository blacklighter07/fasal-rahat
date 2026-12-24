import { dueDate, workingDaysBetween } from "./dates.ts";
import type { Application, HistoryEntry } from "./types.ts";
import { SERVICE_DAYS } from "./dates.ts";

export type Progress = {
  total: number;
  open: number;
  overdue: number;
  daysToSurvey: number | null;
  daysToDecision: number | null;
  decided: number;
  decidedInTime: number;
  returned: number;
  reachedDecision: number;
  sanctioned: number;
  aiHelped: number;
};

export function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const v = [...values].sort((a, b) => a - b);
  const mid = v.length >> 1;
  return v.length % 2 ? v[mid]! : (v[mid - 1]! + v[mid]!) / 2;
}

/** असर के माप सीधे नोटशीट के इतिहास से निकलते हैं; कर्मचारी को अलग से कुछ नहीं भरना पड़ता। */
export function measure(apps: Application[], history: Map<string, HistoryEntry[]>, today: string): Progress {
  const toSurvey: number[] = [];
  const toDecision: number[] = [];
  const out = { total: apps.length, open: 0, overdue: 0, decided: 0, decidedInTime: 0, returned: 0, reachedDecision: 0, sanctioned: 0, aiHelped: 0 };

  for (const app of apps) {
    const entries = history.get(app.id) ?? [];
    const surveyed = entries.find((h) => h.from === "survey" && h.to === "prakashan");
    if (surveyed) toSurvey.push(workingDaysBetween(app.receivedOn, surveyed.at));
    if (entries.some((h) => h.to === "nirnay")) out.reachedDecision++;
    if (entries.some((h) => (h.from === "nirnay" || h.from === "sdo") && h.to === "survey")) out.returned++;
    if (entries.some((h) => h.ai)) out.aiHelped++;
    if (app.decidedOn) {
      const days = workingDaysBetween(app.receivedOn, app.decidedOn);
      toDecision.push(days);
      out.decided++;
      if (days <= SERVICE_DAYS) out.decidedInTime++;
      out.sanctioned += app.sanctioned ?? 0;
    } else {
      out.open++;
      if (dueDate(app.receivedOn) < today) out.overdue++;
    }
  }
  return { ...out, daysToSurvey: median(toSurvey), daysToDecision: median(toDecision) };
}
