import type { Metadata } from "next";
import { todayIST } from "@/lib/dates";
import { measure } from "@/lib/progress";
import { rupees } from "@/lib/rules";
import { demoMode, getDb, requireUser } from "@/lib/server";
import { listApplications, listHistoryFor } from "@/lib/store";

export const metadata: Metadata = { title: "प्रगति" };

const days = (n: number | null) => (n === null ? "अभी आँकड़ा नहीं" : `${n} कार्य दिवस`);

export default async function ProgressPage() {
  const user = await requireUser();
  const db = await getDb();
  const apps = await listApplications(db, user);
  const p = measure(apps, await listHistoryFor(db, apps.map((a) => a.id)), todayIST());

  const rows: [string, string, string][] = [
    ["आवेदन से खेत के सर्वे तक", days(p.daysToSurvey), "बीच का मान। किसानों की शिकायत रही है कि कोई देखने नहीं आया।"],
    ["आवेदन से निर्णय तक", days(p.daysToDecision), "बीच का मान। लोक सेवा गारंटी की सीमा 30 कार्य दिवस है।"],
    ["समय पर निर्णय", `${p.decided} में से ${p.decidedInTime}`, "30 कार्य दिवस के भीतर स्वीकृत या अस्वीकृत।"],
    ["समय-सीमा निकल चुकी", `${p.open} खुले में से ${p.overdue}`, "इन्हें सूची में सबसे ऊपर रखा जाता है।"],
    ["दोबारा सर्वे के लिए लौटे", `${p.reachedDecision} में से ${p.returned}`, "कम होना चाहिए: मतलब सर्वे पहली बार में पूरा है।"],
    ["AI की मदद वाले प्रकरण", `${p.total} में से ${p.aiHelped}`, "नोटशीट में दर्ज है कि AI ने क्या भरा और कर्मचारी ने क्या बदला।"],
    ["स्वीकृत राहत", rupees(p.sanctioned), ""],
  ];

  return (
    <div className="narrow">
      <h1>काम कितना समय पर हो रहा है</h1>
      <p className="muted">{user.halka ? `हल्का ${user.halka}` : "पूरी तहसील"}, कुल {p.total} प्रकरण।{demoMode() && " डेमो के काल्पनिक आँकड़े।"}</p>
      <dl className="measures">
        {rows.map(([name, value, why]) => (
          <div key={name}><dt>{name}</dt><dd><b>{value}</b>{why && <span>{why}</span>}</dd></div>
        ))}
      </dl>
    </div>
  );
}
