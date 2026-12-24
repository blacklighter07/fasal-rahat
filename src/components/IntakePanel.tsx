"use client";

import { useState } from "react";
import { askAi, submitCommand } from "@/app/actions";
import type { VisitBrief } from "@/lib/ai/tasks";
import { latinDigits } from "@/lib/digits";
import { rupees } from "@/lib/rules";
import { AiBox, AiButton, Points, useAi } from "./ai";
import { Field, FormShell, TextArea, useSubmit } from "./form";

type Case = { id: string; version: number };

export function IntakePanel({ id, version }: Case) {
  const { busy, problem, submit } = useSubmit();
  const ai = useAi<VisitBrief>();
  const [asking, setAsking] = useState(false);
  const [reason, setReason] = useState("");

  return (
    <FormShell title="आवेदन की जाँच करें" intro="सब ठीक हो तो सर्वे के लिए लें। कुछ अधूरा हो तो किसान से सुधार माँगें।" problem={problem}>
      <AiButton {...ai} onClick={() => ai.ask(() => askAi(id, { kind: "visit" }))}>खेत पर क्या देखना है, AI से पूछें</AiButton>
      {ai.data && (
        <AiBox>
          <p>{ai.data.summary}</p>
          <Points title="मौके पर देखें या पूछें" items={ai.data.look} />
        </AiBox>
      )}
      {asking ? (
        <>
          <TextArea name="reason" label="किसान से क्या चाहिए" value={reason} onChange={setReason} hint="ऐसे लिखें कि किसान पढ़कर समझ जाए।" />
          <div className="buttons">
            <button className="primary" disabled={busy} onClick={() => submit(() => submitCommand(id, version, { type: "ask_farmer", reason }))}>सुधार माँगें</button>
            <button className="quiet" onClick={() => setAsking(false)}>रहने दें</button>
          </div>
        </>
      ) : (
        <div className="buttons">
          <button className="primary" disabled={busy} onClick={() => submit(() => submitCommand(id, version, { type: "accept" }))}>सर्वे के लिए लें</button>
          <button className="secondary" onClick={() => setAsking(true)}>किसान से सुधार माँगें</button>
        </div>
      )}
    </FormShell>
  );
}

export function CorrectionPanel({ id, version, ...current }: Case & { khasra: string; mobile: string; bankAccount: string; ifsc: string }) {
  const { busy, problem, submit } = useSubmit();
  const [f, setF] = useState(current);
  const set = (key: keyof typeof f) => (value: string) => setF({ ...f, [key]: latinDigits(value) });
  return (
    <FormShell title="किसान का सुधार दर्ज करें" intro="पासबुक और खसरे से मिलाकर भरें।" problem={problem}>
      <Field name="khasra" label="खसरा नंबर" value={f.khasra} onChange={set("khasra")} />
      <Field name="mobile" label="मोबाइल" inputMode="numeric" value={f.mobile} onChange={set("mobile")} />
      <Field name="bankAccount" label="बैंक खाता नंबर" inputMode="numeric" value={f.bankAccount} onChange={set("bankAccount")} />
      <Field name="ifsc" label="IFSC" value={f.ifsc} onChange={set("ifsc")} autoCapitalize="characters" hint="पासबुक के पहले पन्ने पर 11 अक्षर" />
      <button className="primary" disabled={busy} onClick={() => submit(() => submitCommand(id, version, { type: "corrected", ...f }))}>सुधार सहेजें</button>
    </FormShell>
  );
}

export function PaymentPanel({ id, version, amount, account, ifsc }: Case & { amount: number; account: string; ifsc: string }) {
  const { busy, problem, submit } = useSubmit();
  const [reference, setReference] = useState("");
  return (
    <FormShell title="भुगतान दर्ज करें" intro="राशि कोषालय से भेजने के बाद ही दर्ज करें। यह ऐप पैसा नहीं भेजता।" problem={problem}>
      <dl className="facts">
        <div><dt>स्वीकृत राशि</dt><dd>{rupees(amount)}</dd></div>
        <div><dt>खाता</dt><dd>…{account.slice(-4)}, {ifsc}</dd></div>
      </dl>
      <Field name="reference" label="भुगतान का संदर्भ क्रमांक" value={reference} onChange={(v) => setReference(latinDigits(v))} />
      <button className="primary" disabled={busy} onClick={() => submit(() => submitCommand(id, version, { type: "pay", reference }))}>भुगतान दर्ज करें</button>
    </FormShell>
  );
}
