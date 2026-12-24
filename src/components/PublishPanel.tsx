"use client";

import Link from "next/link";
import { useState } from "react";
import { askAi, submitCommand } from "@/app/actions";
import type { ObjectionHelp } from "@/lib/ai/tasks";
import { AiBox, AiButton, Points, useAi } from "./ai";
import { Check, Field, FormShell, TextArea, useSubmit } from "./form";

export function PublishPanel({ id, version, today, village }: { id: string; version: number; today: string; village: string }) {
  const { busy, problem, submit } = useSubmit();
  const ai = useAi<ObjectionHelp>();
  const [f, setF] = useState({ publishedOn: today, place: "ग्राम पंचायत भवन का सूचना पटल", readAloud: false, panchayatVerified: false, objection: "", resolution: "" });
  const [came, setCame] = useState<boolean | null>(null);
  const [resurvey, setResurvey] = useState<string | null>(null);
  const set = <K extends keyof typeof f>(key: K) => (value: (typeof f)[K]) => setF({ ...f, [key]: value });
  const publication = came ? f : { ...f, objection: "", resolution: "" };

  return (
    <FormShell title="सूची लगाएँ और आपत्ति लें" intro="प्रभावित किसानों की सूची पंचायत के सूचना पटल पर लगती है और गाँव में पढ़कर सुनाई जाती है।" problem={problem}>
      <Link className="button" href={`/suchi?gaon=${encodeURIComponent(village)}`}>{village} की सूची खोलें और छापें</Link>
      <div className="pair">
        <Field name="publishedOn" label="सूची लगाने की तारीख" type="date" max={today} value={f.publishedOn} onChange={set("publishedOn")} />
        <Field name="place" label="कहाँ लगाई" value={f.place} onChange={set("place")} />
      </div>
      <Check name="readAloud" checked={f.readAloud} onChange={set("readAloud")}>सूची गाँव में पढ़कर सुनाई</Check>
      <Check name="panchayatVerified" checked={f.panchayatVerified} onChange={set("panchayatVerified")}>ग्राम पंचायत ने सूची सत्यापित की</Check>

      <fieldset className="choice">
        <legend>इस प्रकरण पर कोई दावा या आपत्ति आई?</legend>
        <label><input type="radio" name="came" checked={came === false} onChange={() => setCame(false)} /> नहीं</label>
        <label><input type="radio" name="came" checked={came === true} onChange={() => setCame(true)} /> हाँ</label>
      </fieldset>

      {came && (
        <>
          <TextArea name="objection" label="क्या आपत्ति आई" value={f.objection} onChange={set("objection")} />
          <AiButton {...ai} disabled={f.objection.trim().length < 5} onClick={() => ai.ask(() => askAi(id, { kind: "objection", text: f.objection }))}>आपत्ति में क्या जाँचना है, AI से पूछें</AiButton>
          {ai.data && (
            <AiBox>
              <p>{ai.data.gist}</p>
              <Points title="पहले यह जाँचें" items={ai.data.verify} />
              <h3>निराकरण का मसौदा</h3>
              <p>{ai.data.draft}</p>
              <button type="button" className="secondary" onClick={() => set("resolution")(ai.data!.draft)}>मसौदा नीचे लाएँ और बदलें</button>
            </AiBox>
          )}
          <TextArea name="resolution" label="निराकरण" rows={4} value={f.resolution} onChange={set("resolution")} hint="क्या जाँचा और क्या पाया, यह लिखें।" />
          {f.resolution.includes("____") && <p className="error">खाली जगह (____) में अपनी जाँच का नतीजा लिखें।</p>}
        </>
      )}

      {resurvey === null ? (
        <div className="buttons">
          <button className="primary" disabled={busy || came === null || publication.resolution.includes("____")} onClick={() => submit(() => submitCommand(id, version, { type: "publish", publication }))}>तहसीलदार को भेजें</button>
          {came && <button className="secondary" onClick={() => setResurvey("")}>दोबारा सर्वे करना है</button>}
        </div>
      ) : (
        <>
          <TextArea name="reason" label="दोबारा सर्वे क्यों" value={resurvey} onChange={setResurvey} />
          <div className="buttons">
            <button className="primary" disabled={busy} onClick={() => submit(() => submitCommand(id, version, { type: "resurvey", reason: resurvey }))}>दोबारा सर्वे तय करें</button>
            <button className="quiet" onClick={() => setResurvey(null)}>रहने दें</button>
          </div>
        </>
      )}
    </FormShell>
  );
}
