"use client";

import { useRouter } from "next/navigation";
import { createContext, useContext, useEffect, useRef, useState, useTransition } from "react";
import type { ActionResult } from "@/app/actions";

const BadField = createContext("");

/** भेजना, गलती वाला खाना दिखाना और नेटवर्क टूटने पर साफ़ संदेश: हर फॉर्म के लिए एक ही तरीका। */
export function useSubmit(onDone?: () => void) {
  const router = useRouter();
  const [busy, start] = useTransition();
  const [problem, setProblem] = useState<{ error: string; field?: string } | null>(null);

  const submit = (send: () => Promise<ActionResult>) => {
    setProblem(null);
    start(async () => {
      try {
        const result = await send();
        if (!result.ok) return setProblem(result);
        onDone?.();
        router.push(`/?bheja=${result.id}`);
      } catch {
        setProblem({ error: "नेटवर्क नहीं मिला, इसलिए भेजा नहीं गया। नेटवर्क आने पर फिर दबाएँ।" });
      }
    });
  };
  return { busy, problem, submit };
}

export function FormShell({ title, intro, problem, children }: { title: string; intro?: string; problem: { error: string; field?: string } | null; children: React.ReactNode }) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    if (problem?.field) ref.current?.querySelector<HTMLElement>(`[name="${problem.field}"]`)?.focus();
  }, [problem]);
  return (
    <BadField value={problem?.field ?? ""}>
      <section ref={ref} className="card panel stack">
        <div>
          <h2>{title}</h2>
          {intro && <p className="muted">{intro}</p>}
        </div>
        {children}
        {problem && <p role="alert" className="error">{problem.error}</p>}
      </section>
    </BadField>
  );
}

type FieldProps = {
  name: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  hint?: string;
  /** AI ने नोट के किन शब्दों से भरा */
  quote?: string;
} & Omit<React.InputHTMLAttributes<HTMLInputElement>, "onChange" | "value" | "name">;

export function Field({ label, hint, quote, onChange, name, ...input }: FieldProps) {
  const bad = useContext(BadField) === name;
  return (
    <label className={`field ${quote ? "from-ai" : ""}`}>
      <span>{label}</span>
      <input {...input} name={name} aria-invalid={bad || undefined} onChange={(e) => onChange(e.target.value)} />
      <Hints hint={hint} quote={quote} />
    </label>
  );
}

export function TextArea({ label, hint, name, value, onChange, rows = 3, placeholder }: Pick<FieldProps, "label" | "hint" | "name" | "value" | "onChange"> & { rows?: number; placeholder?: string }) {
  const bad = useContext(BadField) === name;
  return (
    <label className="field">
      <span>{label}</span>
      <textarea name={name} rows={rows} value={value} placeholder={placeholder} aria-invalid={bad || undefined} onChange={(e) => onChange(e.target.value)} />
      <Hints hint={hint} />
    </label>
  );
}

export function Select({ label, hint, quote, name, value, onChange, options }: Pick<FieldProps, "label" | "hint" | "quote" | "name" | "value" | "onChange"> & { options: Record<string, string> }) {
  const bad = useContext(BadField) === name;
  return (
    <label className={`field ${quote ? "from-ai" : ""}`}>
      <span>{label}</span>
      <select name={name} value={value} aria-invalid={bad || undefined} onChange={(e) => onChange(e.target.value)}>
        <option value="">चुनें</option>
        {Object.entries(options).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
      </select>
      <Hints hint={hint} quote={quote} />
    </label>
  );
}

function Hints({ hint, quote }: { hint?: string; quote?: string }) {
  return (
    <>
      {quote && <small className="quote">AI ने नोट से भरा: “{quote}”</small>}
      {hint && <small>{hint}</small>}
    </>
  );
}

export function Check({ name, checked, onChange, children }: { name: string; checked: boolean; onChange: (v: boolean) => void; children: React.ReactNode }) {
  const bad = useContext(BadField) === name;
  return (
    <label className="check">
      <input type="checkbox" name={name} checked={checked} aria-invalid={bad || undefined} onChange={(e) => onChange(e.target.checked)} />
      <span>{children}</span>
    </label>
  );
}
