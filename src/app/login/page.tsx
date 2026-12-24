import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { LoginForm } from "@/components/LoginForm";
import { DEMO_PASSWORD, DEMO_USERS } from "@/lib/seed";
import { currentUser, demoMode } from "@/lib/server";

export const metadata: Metadata = { title: "लॉगिन" };

export default async function LoginPage() {
  if (await currentUser()) redirect("/");
  const demo = demoMode() ? DEMO_USERS.map(({ username, name, about }) => ({ username, name, about })) : [];
  return (
    <main className="login">
      <h1>फसल राहत</h1>
      <p className="lead">ओला, पाला या बारिश से फसल बिगड़े तो किसान का आवेदन यहाँ जाँच से भुगतान तक पहुँचता है।</p>
      <LoginForm demo={demo} password={demo.length ? DEMO_PASSWORD : ""} />
    </main>
  );
}
