import { workingDaysBetween } from "./dates.ts";
import type { Application } from "./types.ts";
import { reliefOf } from "./workflow.ts";

/** नियम से होने वाली जाँच। ये AI पर निर्भर नहीं हैं और कभी काम रोकती नहीं, केवल ध्यान दिलाती हैं। */
// इनमें किसी किसान का नाम न डालें: यही पाठ AI को भी जाता है।
export type Check = { tone: "stop" | "warn"; text: string };

export type Neighbour = Pick<Application, "id" | "khasra">;

const khasraParts = (s: string) => s.split(/[,\s]+/).filter(Boolean);

export function sameKhasra(a: string, b: string): boolean {
  const other = new Set(khasraParts(b));
  return khasraParts(a).some((k) => other.has(k));
}

export function runChecks(app: Application, neighbours: Neighbour[] = []): Check[] {
  const checks: Check[] = [];
  const warn = (text: string) => checks.push({ tone: "warn", text });
  const stop = (text: string) => checks.push({ tone: "stop", text });

  if (!app.khasra) stop("खसरा नंबर नहीं दिया है।");
  if (!/^\d{9,18}$/.test(app.bankAccount)) stop("बैंक खाता नंबर नहीं है या अधूरा है। भुगतान अटक जाएगा।");
  if (!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(app.ifsc)) stop("IFSC नहीं है या गलत है। भुगतान अटक जाएगा।");
  if (app.claimedHa > app.holdingHa) warn(`दावा ${app.claimedHa} हेक्टेयर का है, जबकि खाते में ${app.holdingHa} हेक्टेयर है। बटाई या सिकमी की ज़मीन हो सकती है, पूछ लें।`);
  for (const n of neighbours) {
    if (n.id !== app.id && sameKhasra(n.khasra, app.khasra)) warn(`इसी खसरे पर एक और आवेदन है: ${n.id}। दोहरा दावा तो नहीं, देख लें।`);
  }

  const s = app.survey;
  if (!s) return checks;

  if (s.affectedHa > app.claimedHa) warn(`सर्वे में ${s.affectedHa} हेक्टेयर प्रभावित है, जबकि दावा ${app.claimedHa} हेक्टेयर का था।`);
  if (s.affectedHa > app.holdingHa) warn(`सर्वे का रकबा खाते के रकबे (${app.holdingHa} हेक्टेयर) से अधिक है।`);
  if (s.cause !== app.cause) warn("आवेदन और सर्वे में क्षति का कारण अलग-अलग है।");
  if (!s.team.includes("krishi")) warn("संयुक्त दल में कृषि विभाग का कोई सदस्य दर्ज नहीं है।");
  if (!s.team.includes("sachiv")) warn("संयुक्त दल में पंचायत का कोई सदस्य दर्ज नहीं है।");
  if (!s.gps && !app.hasPhoto) warn("मौके का फोटो या GPS स्थान दर्ज नहीं है।");
  for (const edge of [25, 33, 50]) {
    if (Math.abs(s.damagePercent - edge) <= 2) {
      warn(`क्षति ${s.damagePercent}% है। ${edge}% की सीमा पर दर बदल जाती है, इसलिए आकलन का आधार देख लें।`);
      break;
    }
  }
  const lag = workingDaysBetween(app.lossDate, s.visitedOn);
  if (lag > 15) warn(`सर्वे क्षति के ${lag} कार्य दिवस बाद हुआ। खेत की हालत बदल चुकी हो सकती है।`);
  if (reliefOf(app)?.amount === 0) stop("क्षति 25% से कम है। नियम से राहत देय नहीं है।");
  return checks;
}
