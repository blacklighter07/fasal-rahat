"use client";

import { useActionState } from "react";
import { login } from "@/app/actions";

type Demo = { username: string; name: string; about: string };

export function LoginForm({ demo, password }: { demo: Demo[]; password: string }) {
  const [error, action, busy] = useActionState(login, null);

  return (
    <>
      <form action={action} className="card stack">
        <label className="field">
          <span>लॉगिन नाम</span>
          <input name="username" autoComplete="username" autoCapitalize="none" required />
        </label>
        <label className="field">
          <span>पासवर्ड</span>
          <input name="password" type="password" autoComplete="current-password" required />
        </label>
        {error && <p role="alert" className="error">{error}</p>}
        <button className="primary" disabled={busy}>{busy ? "खुल रहा है…" : "लॉगिन करें"}</button>
      </form>
      {demo.length > 0 && (
        <section className="demo">
          <h2>डेमो खाते</h2>
          <p>किसी खाते को दबाएँ, वह सीधे खुल जाएगा। पासवर्ड सबका एक है: <b>{password}</b></p>
          <ul>
            {demo.map((d) => (
              <li key={d.username}>
                <form action={action}>
                  <input type="hidden" name="username" value={d.username} />
                  <input type="hidden" name="password" value={password} />
                  <button disabled={busy}>
                    <b>{d.username}</b>
                    <span>{d.about}</span>
                  </button>
                </form>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
