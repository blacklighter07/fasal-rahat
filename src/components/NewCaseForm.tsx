"use client";

import { useState } from "react";
import { createCase } from "@/app/actions";
import { latinDigits, toNumber } from "@/lib/digits";
import { CAUSES } from "@/lib/types";
import { Field, FormShell, Select, TextArea, useSubmit } from "./form";

const EMPTY = { village: "", farmerName: "", fatherName: "", mobile: "", bankAccount: "", ifsc: "", khasra: "", holdingHa: "", claimedCrop: "", claimedHa: "", cause: "", lossDate: "", description: "" };

export function NewCaseForm({ villages, today }: { villages: string[]; today: string }) {
  const { busy, problem, submit } = useSubmit();
  const [f, setF] = useState(EMPTY);
  const set = (key: keyof typeof f) => (value: string) => setF({ ...f, [key]: value });
  const digits = (key: keyof typeof f) => (value: string) => set(key)(latinDigits(value));

  return (
    <FormShell title="नया प्रकरण दर्ज करें" intro="बड़ी आपदा में किसान का आवेदन ज़रूरी नहीं है। पटवारी खुद प्रकरण बना सकता है (RBC 6-4, कण्डिका 6)।" problem={problem}>
      <div className="pair">
        <Field name="farmerName" label="किसान का नाम" value={f.farmerName} onChange={set("farmerName")} hint="जिसने फसल बोई है, चाहे खाता किसी और का हो" />
        <Field name="fatherName" label="पिता/पति का नाम" value={f.fatherName} onChange={set("fatherName")} />
        <Select name="village" label="गाँव" value={f.village} onChange={set("village")} options={Object.fromEntries(villages.map((x) => [x, x]))} />
        <Field name="mobile" label="मोबाइल" inputMode="numeric" value={f.mobile} onChange={digits("mobile")} />
        <Field name="khasra" label="खसरा नंबर" value={f.khasra} onChange={digits("khasra")} hint="एक से अधिक हों तो कॉमा लगाएँ" />
        <Field name="holdingHa" label="खाते का कुल रकबा (हेक्टेयर)" inputMode="decimal" value={f.holdingHa} onChange={set("holdingHa")} />
        <Field name="claimedCrop" label="फसल" value={f.claimedCrop} onChange={set("claimedCrop")} />
        <Field name="claimedHa" label="प्रभावित रकबा (हेक्टेयर)" inputMode="decimal" value={f.claimedHa} onChange={set("claimedHa")} />
        <Select name="cause" label="क्षति का कारण" value={f.cause} onChange={set("cause")} options={CAUSES} />
        <Field name="lossDate" label="क्षति की तारीख" type="date" max={today} value={f.lossDate} onChange={set("lossDate")} />
        <Field name="bankAccount" label="बैंक खाता नंबर" inputMode="numeric" value={f.bankAccount} onChange={digits("bankAccount")} hint="अभी न हो तो बाद में भर सकते हैं" />
        <Field name="ifsc" label="IFSC" value={f.ifsc} onChange={digits("ifsc")} autoCapitalize="characters" />
      </div>
      <TextArea name="description" label="किसान ने क्या बताया" value={f.description} onChange={set("description")} />
      <button className="primary" disabled={busy} onClick={() => submit(() => createCase({ ...f, holdingHa: toNumber(f.holdingHa), claimedHa: toNumber(f.claimedHa) }))}>प्रकरण दर्ज करें</button>
    </FormShell>
  );
}
