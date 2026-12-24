"use client";

import { useState, useTransition } from "react";
import type { AiResult } from "@/lib/ai/run";

export function useAi<T>() {
  const [busy, start] = useTransition();
  const [data, setData] = useState<T | null>(null);
  const [problem, setProblem] = useState("");
  const ask = (call: () => Promise<AiResult<T>>, onData?: (data: T) => void) => {
    setProblem("");
    start(async () => {
      try {
        const result = await call();
        if (!result.ok) return setProblem(result.message);
        setData(result.data);
        onData?.(result.data);
      } catch {
        setProblem("नेटवर्क नहीं मिला। आप बिना AI के आगे बढ़ सकते हैं।");
      }
    });
  };
  return { busy, data, problem, ask };
}

export function AiButton({ busy, problem, onClick, disabled, children }: { busy: boolean; problem: string; onClick: () => void; disabled?: boolean; children: React.ReactNode }) {
  return (
    <div className="ai-ask">
      <button type="button" className="ai-button" onClick={onClick} disabled={busy || disabled}>{busy ? "AI पढ़ रहा है…" : children}</button>
      {problem && <p role="status" className="ai-problem">{problem}</p>}
    </div>
  );
}

export function AiBox({ children }: { children: React.ReactNode }) {
  return (
    <div className="ai-box" role="status">
      <p className="ai-tag">AI का सुझाव। गलत हो सकता है, अभिलेख से मिला लें।</p>
      {children}
    </div>
  );
}

export function Points({ title, items }: { title: string; items: string[] }) {
  if (items.length === 0) return null;
  return (
    <>
      <h3>{title}</h3>
      <ul>{items.map((x) => <li key={x}>{x}</li>)}</ul>
    </>
  );
}
