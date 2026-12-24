import Link from "next/link";
import { todayIST } from "@/lib/dates";
import { urgency } from "@/lib/priority";
import { getDb, requireUser } from "@/lib/server";
import { listApplications } from "@/lib/store";
import { STAGE_LABEL, type Application } from "@/lib/types";
import { ownerOf } from "@/lib/workflow";

export default async function WorkPage({ searchParams }: { searchParams: Promise<{ gaon?: string; bheja?: string }> }) {
  const [params, user] = await Promise.all([searchParams, requireUser()]);
  const gaon = params.gaon?.normalize("NFC");
  const today = todayIST();
  const all = (await listApplications(await getDb(), user)).map((app) => ({ app, u: urgency(app, today) }));
  const mine = all.filter(({ app }) => ownerOf(app.stage) === user.role).sort((a, b) => a.u.rank - b.u.rank);
  const others = all.filter(({ app }) => ownerOf(app.stage) && ownerOf(app.stage) !== user.role).sort((a, b) => a.u.rank - b.u.rank);
  const closed = all.filter(({ app }) => !ownerOf(app.stage)).reverse();

  const villages = [...new Set(mine.map(({ app }) => app.village))];
  const shown = gaon ? mine.filter(({ app }) => app.village === gaon) : mine;
  const late = mine.filter(({ u }) => u.tone === "late").length;
  const sent = all.find(({ app }) => app.id === params.bheja)?.app;

  return (
    <>
      {sent && (
        <p role="status" className="done">
          {sent.farmerName} का प्रकरण सहेज लिया। अब: <b>{STAGE_LABEL[sent.stage]}</b>। <Link href={`/avedan/${sent.id}`}>देखें</Link>
        </p>
      )}
      <div className="headline">
        <h1>{mine.length ? `आपके पास ${mine.length} प्रकरण हैं` : "आपके पास अभी कोई प्रकरण नहीं है"}</h1>
        {late > 0 && <p className="late-line">{late} की 30 कार्य दिवस की समय-सीमा निकल चुकी है। {late === 1 ? "वह सबसे ऊपर है।" : "वे सबसे ऊपर हैं।"}</p>}
        {user.role === "patwari" && <Link className="button" href="/avedan/naya">नया प्रकरण दर्ज करें</Link>}
      </div>

      {villages.length > 1 && (
        <nav className="chips" aria-label="गाँव से छाँटें">
          <Link href="/" aria-current={gaon ? undefined : "true"}>सभी गाँव</Link>
          {villages.map((v) => (
            <Link key={v} href={`/?gaon=${encodeURIComponent(v)}`} aria-current={gaon === v ? "true" : undefined}>
              {v} ({mine.filter(({ app }) => app.village === v).length})
            </Link>
          ))}
        </nav>
      )}

      <ol className="queue">{shown.map((x) => <Row key={x.app.id} {...x} />)}</ol>

      {others.length > 0 && (
        <details className="more">
          <summary>औरों के पास ({others.length})</summary>
          <ol className="queue">{others.map((x) => <Row key={x.app.id} {...x} />)}</ol>
        </details>
      )}
      {closed.length > 0 && (
        <details className="more">
          <summary>पूरे हुए ({closed.length})</summary>
          <ol className="queue">{closed.map(({ app }) => <Row key={app.id} app={app} />)}</ol>
        </details>
      )}
    </>
  );
}

function Row({ app, u }: { app: Application; u?: ReturnType<typeof urgency> }) {
  return (
    <li>
      <Link href={`/avedan/${app.id}`} className={`row ${u?.tone ?? ""}`}>
        <span className="row-name">{app.farmerName}</span>
        <span className="row-stage">{STAGE_LABEL[app.stage]}</span>
        <span className="row-where">{app.village}, खसरा {app.khasra || "नहीं दिया"}, {app.claimedCrop}</span>
        {u && <span className="row-why">{u.reason}</span>}
      </Link>
    </li>
  );
}
