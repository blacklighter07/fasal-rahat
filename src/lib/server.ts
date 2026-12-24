import type { Client } from "@libsql/client";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { createTables, openDb } from "./db.ts";
import { seed } from "./seed.ts";
import { createToken, readToken, SESSION_SECONDS } from "./session.ts";
import { findUser } from "./store.ts";
import type { User } from "./types.ts";

const COOKIE = "fasal_rahat";
export const demoMode = () => process.env.DEMO_MODE === "1";

// dev में हॉट रीलोड पर नया कनेक्शन न बने, इसलिए globalThis पर।
const store = globalThis as typeof globalThis & { __fasalDb?: Promise<Client> };

async function connect(): Promise<Client> {
  const db = openDb();
  await createTables(db);
  if (demoMode()) {
    const { rows } = await db.execute("SELECT count(*) AS n FROM users");
    if (Number(rows[0]?.n) === 0) await seed(db);
  }
  return db;
}

export function getDb(): Promise<Client> {
  return (store.__fasalDb ??= connect().catch((error) => {
    store.__fasalDb = undefined;
    throw error;
  }));
}

export const currentUser = cache(async (): Promise<User | null> => {
  const id = readToken((await cookies()).get(COOKIE)?.value);
  return id ? findUser(await getDb(), id) : null;
});

export async function requireUser(): Promise<User> {
  return (await currentUser()) ?? redirect("/login");
}

export async function startSession(userId: string) {
  (await cookies()).set(COOKIE, createToken(userId), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_SECONDS,
  });
}

export async function endSession() {
  (await cookies()).delete(COOKIE);
}
