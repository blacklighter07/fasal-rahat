"use client";

import { useEffect, useState } from "react";
import { askAi, submitCommand } from "@/app/actions";
import type { SurveyDraft, SurveyField } from "@/lib/ai/tasks";
import { toNumber } from "@/lib/digits";
import { computeRelief, CROP_TYPES, rupees, type CropType } from "@/lib/rules";
import { CAUSES, TEAM, type Survey, type TeamMember } from "@/lib/types";
import { AiButton, Points, useAi } from "./ai";
import { Check, Field, FormShell, Select, TextArea, useSubmit } from "./form";
import { shrinkPhoto } from "./photo";

type Values = Record<SurveyField | "visitedOn" | "cropValue" | "notes", string> & { team: TeamMember[]; gps: Survey["gps"] };

const FIELD_LABEL: Record<SurveyField, string> = {
  crop: "फसल", cropType: "फसल का प्रकार", affectedHa: "रकबा", damagePercent: "क्षति %", cause: "कारण", witnesses: "गवाह",
};

const blank = (today: string): Values => ({ visitedOn: today, crop: "", cropType: "", affectedHa: "", damagePercent: "", cause: "", witnesses: "", cropValue: "", notes: "", team: [], gps: null });

export function SurveyPanel({ id, version, today, holdingHa, previous }: { id: string; version: number; today: string; holdingHa: number; previous: Survey | null }) {
  const draftKey = `fasal-rahat:survey:${id}:${version}`;
  const { busy, problem, submit } = useSubmit(() => localStorage.removeItem(draftKey));
  const ai = useAi<SurveyDraft>();
  const [v, setV] = useState<Values>(() => blank(today));
  const [filled, setFilled] = useState<SurveyDraft["fields"]>({});
  const [verified, setVerified] = useState(false);
  const [photo, setPhoto] = useState<string | null>(null);
  const [placeNote, setPlaceNote] = useState("");
  const [needVerify, setNeedVerify] = useState(false);

  // खेत में नेटवर्क या फोन बंद हो जाए तो भी लिखा हुआ न खोए।
  useEffect(() => {
    const saved = localStorage.getItem(draftKey);
    if (!saved) return;
    try {
      const draft = JSON.parse(saved) as { v: Values; filled: SurveyDraft["fields"] };
      setV({ ...blank(today), ...draft.v });
      setFilled(draft.filled ?? {});
    } catch {
      localStorage.removeItem(draftKey);
    }
  }, [draftKey, today]);

  const update = (next: Values, nextFilled = filled) => {
    setV(next);
    setFilled(nextFilled);
    localStorage.setItem(draftKey, JSON.stringify({ v: next, filled: nextFilled }));
  };
  const set = (key: keyof Values) => (value: string) => update({ ...v, [key]: value });
  // कर्मचारी मान बदल दे तो "AI ने भरा" वाला निशान हट जाता है।
  const quoteFor = (key: SurveyField) => (filled[key] && filled[key].value === v[key] ? filled[key].quote : undefined);
  const aiFields = (Object.keys(filled) as SurveyField[]).filter((k) => filled[k]);
  const untouched = aiFields.filter((k) => quoteFor(k));

  const fillFromNotes = () =>
    ai.ask(() => askAi(id, { kind: "survey", text: v.notes }), (draft) => {
      const next = { ...v };
      for (const key of Object.keys(draft.fields) as SurveyField[]) next[key] = draft.fields[key]!.value;
      setVerified(false);
      update(next, draft.fields);
    });

  const locate = () => {
    setPlaceNote("स्थान खोज रहे हैं…");
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        update({ ...v, gps: { lat: coords.latitude, lng: coords.longitude, accuracy: coords.accuracy } });
        setPlaceNote("");
      },
      () => setPlaceNote("स्थान नहीं मिला। फोन की लोकेशन चालू करके फिर कोशिश करें, या मौके का फोटो लगाएँ।"),
      { enableHighAccuracy: true, timeout: 15000 },
    );
  };

  const area = toNumber(v.affectedHa);
  const percent = toNumber(v.damagePercent);
  const relief = v.cropType && area && percent !== undefined && percent <= 100 ? computeRelief({ holdingHa, cropType: v.cropType as CropType, affectedHa: area, damagePercent: percent, cropValue: toNumber(v.cropValue) }) : null;

  const send = () => {
    if (untouched.length > 0 && !verified) return setNeedVerify(true);
    setNeedVerify(false);
    const changed = aiFields.filter((k) => !quoteFor(k));
    const names = (keys: SurveyField[]) => keys.map((k) => FIELD_LABEL[k]).join(", ");
    const aiNote = aiFields.length ? `AI ने नोट से भरा: ${names(aiFields)}। पटवारी ने ${changed.length ? `बदला: ${names(changed)}` : "मिलान किया, कुछ नहीं बदला"}।` : null;
    submit(() =>
      submitCommand(id, version, { type: "survey", aiNote, survey: { ...v, affectedHa: area, damagePercent: percent, cropValue: toNumber(v.cropValue) ?? null } }, photo),
    );
  };

  return (
    <FormShell title="संयुक्त सर्वे दर्ज करें" intro="जो लिखेंगे वह इसी फोन में सुरक्षित रहता है, नेटवर्क चला जाए तब भी। फोटो भेजते समय लगाएँ।" problem={problem}>
      {previous && !v.notes && !v.crop && (
        <p className="muted">पिछला सर्वे बाईं ओर या ऊपर दिख रहा है। नया सर्वे नए सिरे से भरें।</p>
      )}
      <TextArea name="notes" label="मौके के नोट" rows={5} value={v.notes} onChange={set("notes")} hint="कीबोर्ड का माइक दबाकर बोल भी सकते हैं।"
        placeholder="जैसे: गोपाल और रामदीन के सामने खेत देखा। चना, बिना सिंचाई का। करीब 1.2 हेक्टेयर में ओले से 60 फीसदी नुकसान।" />
      <AiButton {...ai} disabled={v.notes.trim().length < 10} onClick={fillFromNotes}>नोट से नीचे के खाने भरें (AI)</AiButton>
      {ai.data && (
        <div className="ai-box" role="status">
          <p className="ai-tag">{aiFields.length ? `AI ने ${aiFields.length} खाने भरे हैं। हर खाने के नीचे देखें कि नोट के किन शब्दों से भरा।` : "नोट में कोई खाना भरने लायक साफ़ जानकारी नहीं मिली।"}</p>
          <Points title="नोट में यह नहीं मिला" items={ai.data.missing} />
        </div>
      )}

      <Field name="visitedOn" label="सर्वे की तारीख" type="date" max={today} value={v.visitedOn} onChange={set("visitedOn")} />
      <fieldset>
        <legend>आपके साथ दल में कौन था</legend>
        {(Object.keys(TEAM) as TeamMember[]).map((t) => (
          <Check key={t} name={`team-${t}`} checked={v.team.includes(t)} onChange={(on) => update({ ...v, team: on ? [...v.team, t] : v.team.filter((x) => x !== t) })}>{TEAM[t]}</Check>
        ))}
      </fieldset>
      <div className="pair">
        <Field name="crop" label="फसल" value={v.crop} onChange={set("crop")} quote={quoteFor("crop")} />
        <Select name="cropType" label="फसल का प्रकार" value={v.cropType} onChange={set("cropType")} options={CROP_TYPES} quote={quoteFor("cropType")} />
        <Field name="affectedHa" label="प्रभावित रकबा (हेक्टेयर)" inputMode="decimal" value={v.affectedHa} onChange={set("affectedHa")} quote={quoteFor("affectedHa")} />
        <Field name="damagePercent" label="क्षति (%)" inputMode="decimal" value={v.damagePercent} onChange={set("damagePercent")} quote={quoteFor("damagePercent")} />
        <Select name="cause" label="क्षति का कारण" value={v.cause} onChange={set("cause")} options={CAUSES} quote={quoteFor("cause")} />
        <Field name="cropValue" label="फसल का मूल्य ₹ (यदि आँका हो)" inputMode="numeric" value={v.cropValue} onChange={set("cropValue")} />
      </div>
      <Field name="witnesses" label="मौके पर मौजूद गवाह" value={v.witnesses} onChange={set("witnesses")} quote={quoteFor("witnesses")} />

      <div className="evidence">
        <label className="secondary file">
          {photo ? "फोटो बदलें" : "खेत का फोटो लें"}
          <input type="file" accept="image/*" capture="environment" onChange={async (e) => {
            const file = e.target.files?.[0];
            if (file) setPhoto(await shrinkPhoto(file).catch(() => null));
          }} />
        </label>
        <button type="button" className="secondary" onClick={locate}>{v.gps ? "स्थान फिर से लें" : "मौके का स्थान लें"}</button>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {photo && <img className="photo" src={`data:image/jpeg;base64,${photo}`} alt="चुना हुआ फोटो" />}
        {v.gps && <p>स्थान दर्ज: {v.gps.lat.toFixed(4)}, {v.gps.lng.toFixed(4)}</p>}
        {placeNote && <p role="status">{placeNote}</p>}
      </div>

      {relief && (
        <div className="sum">
          <p>इस सर्वे से देय राशि <strong>{rupees(relief.amount)}</strong></p>
          <ul>{relief.steps.map((s) => <li key={s}>{s}</li>)}</ul>
        </div>
      )}
      {untouched.length > 0 && (
        <Check name="verified" checked={verified} onChange={setVerified}>AI के भरे खाने ({untouched.map((k) => FIELD_LABEL[k]).join(", ")}) मैंने मौके की स्थिति से मिला लिए हैं</Check>
      )}
      {needVerify && !verified && <p role="alert" className="error">AI के भरे खाने मिलाकर ऊपर निशान लगाएँ।</p>}
      <button className="primary" disabled={busy} onClick={send}>{busy ? "भेज रहे हैं…" : "सर्वे सहेजें"}</button>
    </FormShell>
  );
}
