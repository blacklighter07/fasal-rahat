import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { DecisionPanel } from "@/components/DecisionPanel";
import { CorrectionPanel, IntakePanel, PaymentPanel } from "@/components/IntakePanel";
import { PublishPanel } from "@/components/PublishPanel";
import { SurveyPanel } from "@/components/SurveyPanel";
import { runChecks } from "@/lib/checks";
import { dueDate, showDate, showDateTime, todayIST } from "@/lib/dates";
import { urgency } from "@/lib/priority";
import { CROP_TYPES, LIMITS, rupees } from "@/lib/rules";
import { getDb, requireUser } from "@/lib/server";
import { getApplication, listHistory, listNeighbours } from "@/lib/store";
import { CAUSES, ROLE_LABEL, STAGE_LABEL, TEAM, type Application, type HistoryEntry, type Stage } from "@/lib/types";
import { canAct, ownerOf, reliefOf } from "@/lib/workflow";

// AI की एक मदद में दो कोशिशें (25 + 25 सेकंड) पूरी हो सकें।
export const maxDuration = 60;

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: (await params).id };
}

const STEPS: { label: string; stages: Stage[] }[] = [
  { label: "जाँच", stages: ["janch", "sudhar"] },
  { label: "सर्वे", stages: ["survey"] },
  { label: "सूची", stages: ["prakashan"] },
  { label: "निर्णय", stages: ["nirnay", "sdo", "nirast"] },
  { label: "भुगतान", stages: ["bhugtan", "poorn"] },
];

export default async function CasePage({ params }: Props) {
  const [{ id }, user, db] = await Promise.all([params, requireUser(), getDb()]);
  const app = await getApplication(db, user, id);
  if (!app) notFound();
  const [neighbours, history] = await Promise.all([listNeighbours(db, app), listHistory(db, id)]);

  const today = todayIST();
  const owner = ownerOf(app.stage);
  const checks = owner ? runChecks(app, neighbours) : [];
  const u = owner ? urgency(app, today) : null;
  const step = STEPS.findIndex((s) => s.stages.includes(app.stage));
  const mine = canAct(user, app);

  return (
    <article className="case">
      <header className="case-head">
        <Link href="/" className="back">सूची पर वापस</Link>
        <h1>{app.farmerName}</h1>
        <p>पिता/पति: {app.fatherName}<br />{app.village}, हल्का {app.halka}, प्रकरण {app.id}</p>
        <ol className="track" aria-label="प्रकरण कहाँ पहुँचा">
          {STEPS.map((s, i) => (
            <li key={s.label} className={i < step || app.stage === "poorn" ? "past" : i === step ? "now" : ""} aria-current={i === step ? "step" : undefined}>{s.label}</li>
          ))}
        </ol>
        <p className={`status ${u?.tone ?? ""}`}>
          <b>{STAGE_LABEL[app.stage]}</b>
          {u && <span>{u.reason}{app.stage !== "bhugtan" && ` (अंतिम तारीख ${showDate(dueDate(app.receivedOn))})`}</span>}
        </p>
      </header>

      <div className="case-grid">
        <div className="stack">
          {app.returned && owner === "patwari" && <ReturnedNote history={history} />}
          {checks.length > 0 && (
            <section className="card checks">
              <h2>इन बातों पर ध्यान दें</h2>
              <ul>{checks.map((c) => <li key={c.text} className={c.tone}>{c.text}</li>)}</ul>
            </section>
          )}
          <Claim app={app} />
          {app.survey && <SurveyRecord app={app} />}
        </div>

        <div className="stack">
          {mine && <Panel app={app} today={today} role={user.role} />}
          {!mine && owner && <p className="card">यह प्रकरण अभी {ROLE_LABEL[owner]} के पास है।</p>}
          <Notesheet history={history} />
        </div>
      </div>
    </article>
  );
}

function Panel({ app, today, role }: { app: Application; today: string; role: string }) {
  const key = `${app.id}-${app.version}`;
  switch (app.stage) {
    case "janch":
      return <IntakePanel key={key} id={app.id} version={app.version} />;
    case "sudhar":
      return <CorrectionPanel key={key} id={app.id} version={app.version} khasra={app.khasra} mobile={app.mobile} bankAccount={app.bankAccount} ifsc={app.ifsc} />;
    case "survey":
      return <SurveyPanel key={key} id={app.id} version={app.version} today={today} holdingHa={app.holdingHa} previous={app.survey} />;
    case "prakashan":
      return <PublishPanel key={key} id={app.id} version={app.version} today={today} village={app.village} />;
    case "nirnay":
    case "sdo": {
      const amount = reliefOf(app)?.amount ?? 0;
      const limit = role === "sdo" ? LIMITS.sdo : LIMITS.tehsildar;
      return <DecisionPanel key={key} id={app.id} version={app.version} amount={amount} limit={limit} />;
    }
    case "bhugtan":
      return <PaymentPanel key={key} id={app.id} version={app.version} amount={app.sanctioned ?? 0} account={app.bankAccount} ifsc={app.ifsc} />;
    default:
      return null;
  }
}

function ReturnedNote({ history }: { history: HistoryEntry[] }) {
  const last = [...history].reverse().find((h) => h.to === "survey" && h.note);
  if (!last) return null;
  return (
    <section className="card returned">
      <h2>दोबारा सर्वे का कारण</h2>
      <p>{last.note}</p>
      <p className="muted">{last.actorName}, {showDateTime(last.at)}</p>
    </section>
  );
}

function Claim({ app }: { app: Application }) {
  return (
    <section className="card">
      <h2>किसान का दावा</h2>
      <dl className="facts">
        <div><dt>फसल</dt><dd>{app.claimedCrop}</dd></div>
        <div><dt>प्रभावित रकबा</dt><dd>{app.claimedHa} हेक्टेयर</dd></div>
        <div><dt>कारण</dt><dd>{CAUSES[app.cause]}, {showDate(app.lossDate)}</dd></div>
        <div><dt>खसरा</dt><dd>{app.khasra || "नहीं दिया"}</dd></div>
        <div><dt>खाते का कुल रकबा</dt><dd>{app.holdingHa} हेक्टेयर</dd></div>
        <div><dt>आवेदन मिला</dt><dd>{showDate(app.receivedOn)}, {app.source === "lsk" ? "लोक सेवा केंद्र" : "पटवारी ने दर्ज किया"}</dd></div>
        <div><dt>मोबाइल</dt><dd><a href={`tel:${app.mobile}`}>{app.mobile}</a></dd></div>
      </dl>
      {app.description && <blockquote>{app.description}</blockquote>}
    </section>
  );
}

function SurveyRecord({ app }: { app: Application }) {
  const s = app.survey!;
  const relief = reliefOf(app)!;
  return (
    <section className="card">
      <h2>सर्वे में क्या मिला</h2>
      <dl className="facts">
        <div><dt>फसल</dt><dd>{s.crop}, {CROP_TYPES[s.cropType]}</dd></div>
        <div><dt>प्रभावित रकबा</dt><dd>{s.affectedHa} हेक्टेयर</dd></div>
        <div><dt>क्षति</dt><dd>{s.damagePercent}%, {CAUSES[s.cause]}</dd></div>
        <div><dt>सर्वे की तारीख</dt><dd>{showDate(s.visitedOn)}</dd></div>
        <div><dt>संयुक्त दल</dt><dd>पटवारी{s.team.map((t) => `, ${TEAM[t]}`)}</dd></div>
        <div><dt>गवाह</dt><dd>{s.witnesses}</dd></div>
        {s.gps && <div><dt>मौके का स्थान</dt><dd>{s.gps.lat.toFixed(4)}, {s.gps.lng.toFixed(4)} (±{Math.round(s.gps.accuracy)} मी)</dd></div>}
      </dl>
      {s.notes && <blockquote>{s.notes}</blockquote>}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {app.hasPhoto && <img className="photo" src={`/avedan/${app.id}/photo?v=${app.version}`} alt="सर्वे के समय खेत का फोटो" />}
      <div className="sum">
        <p>नियम से देय राशि <strong>{rupees(relief.amount)}</strong></p>
        <ul>{relief.steps.map((x) => <li key={x}>{x}</li>)}</ul>
      </div>
      {app.publication && (
        <p>सूची {showDate(app.publication.publishedOn)} को लगी: {app.publication.place}। {app.publication.objection ? "आपत्ति और निराकरण नोटशीट में हैं।" : "कोई आपत्ति नहीं आई।"}</p>
      )}
    </section>
  );
}

function Notesheet({ history }: { history: HistoryEntry[] }) {
  return (
    <section className="notesheet">
      <h2>नोटशीट</h2>
      <ol>
        {history.map((h) => (
          <li key={h.id}>
            <p className="note-action">{h.action}</p>
            {h.note && <p className="note-text">{h.note}</p>}
            {h.ai && <p className="note-ai">{h.ai}</p>}
            <p className="note-sign">{h.actorName}{h.actorRole !== "system" && `, ${ROLE_LABEL[h.actorRole]}`}<br />{showDateTime(h.at)}</p>
            {h.to === "nirast" && <span className="stamp red">अस्वीकृत</span>}
            {h.to === "bhugtan" && <span className="stamp">स्वीकृत</span>}
            {h.to === "poorn" && <span className="stamp">भुगतान</span>}
          </li>
        ))}
      </ol>
    </section>
  );
}
