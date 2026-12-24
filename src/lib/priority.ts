import { dueDate, workingDaysBetween } from "./dates.ts";
import type { Application } from "./types.ts";

export type Urgency = { daysLeft: number; tone: "late" | "soon" | "ok"; reason: string; rank: number };

/**
 * सूची का क्रम: समय-सीमा निकल चुकी → 7 दिन से कम → लौटाए गए → बाकी, सबमें कम दिन वाला पहले।
 * कारण शब्दों में साथ जाता है ताकि कर्मचारी को क्रम पर भरोसा हो।
 */
export function urgency(app: Pick<Application, "receivedOn" | "returned" | "stage">, today: string): Urgency {
  const daysLeft = workingDaysBetween(today, dueDate(app.receivedOn));
  // स्वीकृति हो चुकी हो तो निर्णय की समय-सीमा पूरी हो गई; अब केवल भुगतान बाकी है।
  if (app.stage === "bhugtan") return { daysLeft, tone: "soon", reason: "स्वीकृत हो चुका है, किसान को राशि देना बाकी है", rank: 500 };
  if (daysLeft < 0) return { daysLeft, tone: "late", reason: `समय-सीमा ${-daysLeft} कार्य दिवस पहले निकल गई`, rank: daysLeft };
  if (daysLeft <= 7) return { daysLeft, tone: "soon", reason: daysLeft === 0 ? "समय-सीमा आज पूरी हो रही है" : `समय-सीमा में ${daysLeft} कार्य दिवस बचे`, rank: daysLeft };
  if (app.returned) return { daysLeft, tone: "soon", reason: `दोबारा सर्वे के लिए लौटा है, ${daysLeft} कार्य दिवस बचे`, rank: 100 + daysLeft };
  return { daysLeft, tone: "ok", reason: `${daysLeft} कार्य दिवस बचे`, rank: 1000 + daysLeft };
}
