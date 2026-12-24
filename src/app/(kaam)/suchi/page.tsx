import type { Metadata } from "next";
import Link from "next/link";
import { PrintButton } from "@/components/PrintButton";
import { showDate, todayIST } from "@/lib/dates";
import { category } from "@/lib/rules";
import { getDb, requireUser } from "@/lib/server";
import { listApplications } from "@/lib/store";
import { CAUSES } from "@/lib/types";
import { reliefOf } from "@/lib/workflow";

export const metadata: Metadata = { title: "फसल क्षति पत्रक" };

export default async function ListPage({ searchParams }: { searchParams: Promise<{ gaon?: string }> }) {
  const [params, user] = await Promise.all([searchParams, requireUser()]);
  const gaon = params.gaon?.normalize("NFC");
  const surveyed = (await listApplications(await getDb(), user)).filter((a) => a.survey && a.stage !== "nirast");
  const villages = [...new Set(surveyed.map((a) => a.village))];
  const village = gaon && villages.includes(gaon) ? gaon : villages[0];
  const rows = surveyed.filter((a) => a.village === village);

  return (
    <>
      <nav className="chips no-print" aria-label="गाँव चुनें">
        {villages.map((v) => <Link key={v} href={`/suchi?gaon=${encodeURIComponent(v)}`} aria-current={v === village ? "true" : undefined}>{v}</Link>)}
      </nav>
      {!village ? <p className="card">अभी किसी गाँव का सर्वे दर्ज नहीं हुआ है।</p> : (
        <section className="sheet">
          <h1>फसल क्षति पत्रक: ग्राम {village}</h1>
          <p>हल्का {rows[0]!.halka}, तहसील सिरोंज, ज़िला विदिशा (डेमो)। {showDate(todayIST())} की स्थिति।</p>
          <div className="scroll">
            <table>
              <thead><tr><th>क्र.</th><th>कृषक, पिता/पति</th><th>खसरा</th><th>श्रेणी</th><th>फसल</th><th>प्रभावित रकबा (हे.)</th><th>क्षति %</th><th>कारण</th><th>देय राशि ₹</th></tr></thead>
              <tbody>
                {rows.map((a, i) => (
                  <tr key={a.id}>
                    <td>{i + 1}</td><td>{a.farmerName}, {a.fatherName}</td><td>{a.khasra}</td><td>{category(a.holdingHa) === "laghu" ? "लघु/सीमांत" : "अन्य"}</td>
                    <td>{a.survey!.crop}</td><td>{a.survey!.affectedHa}</td><td>{a.survey!.damagePercent}</td><td>{CAUSES[a.survey!.cause]}</td>
                    <td>{(a.sanctioned ?? reliefOf(a)!.amount).toLocaleString("en-IN")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p>इस सूची पर दावा या आपत्ति हो तो पटवारी को बताएँ। राशि अंतिम निर्णय के बाद ही पक्की होगी।</p>
          <div className="signs"><span>पटवारी</span><span>ग्रामीण कृषि विस्तार अधिकारी</span><span>पंचायत सचिव</span><span>सरपंच</span></div>
          <p className="muted no-print">बैंक खाता और मोबाइल सार्वजनिक सूची में नहीं छपते।</p>
          <PrintButton />
        </section>
      )}
    </>
  );
}
