"use client";

import { useState } from "react";
import { askAi, submitCommand } from "@/app/actions";
import type { CaseBrief, DecisionType, ReasonDraft } from "@/lib/ai/tasks";
import { rupees } from "@/lib/rules";
import { AiBox, AiButton, Points, useAi } from "./ai";
import { FormShell, TextArea, useSubmit } from "./form";

const CONFIRM: Record<DecisionType, string> = {
  approve: "राशि स्वीकृत करें",
  forward: "SDO को भेजें",
  return: "दोबारा सर्वे के लिए लौटाएँ",
  reject: "आवेदन अस्वीकृत करें",
};

export function DecisionPanel({ id, version, amount, limit }: { id: string; version: number; amount: number; limit: number }) {
  const { busy, problem, submit } = useSubmit();
  const brief = useAi<CaseBrief>();
  const draft = useAi<ReasonDraft>();
  const [choice, setChoice] = useState<DecisionType | null>(null);
  const [reason, setReason] = useState("");
  const [drafted, setDrafted] = useState("");

  const options: [DecisionType, string][] = [];
  if (amount > limit) options.push(["forward", "SDO को भेजें"]);
  else if (amount > 0) options.push(["approve", `${rupees(amount)} स्वीकृत करें`]);
  options.push(["return", "दोबारा सर्वे कराएँ"], ["reject", "अस्वीकृत करें"]);

  const send = () => {
    const aiNote = drafted ? (reason === drafted ? "कारण का मसौदा AI ने लिखा, अधिकारी ने पढ़कर रखा।" : "कारण का मसौदा AI ने लिखा, अधिकारी ने बदला।") : null;
    submit(() => submitCommand(id, version, { type: choice, reason, aiNote }));
  };

  return (
    <FormShell title="निर्णय लें" problem={problem}
      intro={amount > limit ? `देय राशि ${rupees(amount)} है। आपकी स्वीकृति सीमा ${rupees(limit)} है, इसलिए यह SDO के पास जाएगा।` : amount > 0 ? `देय राशि ${rupees(amount)} है, जो आपकी ${rupees(limit)} की सीमा में है।` : "क्षति 25% से कम दर्ज है, इसलिए राशि स्वीकृत नहीं हो सकती।"}>
      <AiButton {...brief} onClick={() => brief.ask(() => askAi(id, { kind: "case" }))}>पूरे प्रकरण का सार, AI से</AiButton>
      {brief.data && (
        <AiBox>
          <p>{brief.data.summary}</p>
          <Points title="दावे के पक्ष में दर्ज बातें" items={brief.data.supports} />
          <Points title="हस्ताक्षर से पहले देख लें" items={brief.data.doubts} />
        </AiBox>
      )}

      <fieldset className="decisions">
        <legend>आपका निर्णय</legend>
        {options.map(([key, label]) => (
          <label key={key} className={key}>
            <input type="radio" name="decision" checked={choice === key} onChange={() => setChoice(key)} /> {label}
          </label>
        ))}
      </fieldset>

      {choice && (
        <>
          <TextArea name="reason" label="कारण" rows={5} value={reason} onChange={setReason} hint="दो-चार शब्द लिखकर AI से पूरा मसौदा बनवा सकते हैं। यही कारण नोटशीट में दर्ज होगा।" />
          <AiButton {...draft} onClick={() => draft.ask(() => askAi(id, { kind: "reason", decision: choice, text: reason }), (d) => { setReason(d.text); setDrafted(d.text); })}>सरल हिंदी में मसौदा बनाएँ (AI)</AiButton>
          <button className={`primary ${choice === "reject" ? "danger" : ""}`} disabled={busy} onClick={send}>{CONFIRM[choice]}</button>
        </>
      )}
    </FormShell>
  );
}
