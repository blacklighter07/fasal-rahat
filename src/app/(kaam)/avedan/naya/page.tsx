import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { NewCaseForm } from "@/components/NewCaseForm";
import { todayIST } from "@/lib/dates";
import { VILLAGES } from "@/lib/seed";
import { requireUser } from "@/lib/server";

export const metadata: Metadata = { title: "नया प्रकरण" };

export default async function NewCasePage() {
  const user = await requireUser();
  if (user.role !== "patwari" || !user.halka) redirect("/");
  return (
    <div className="narrow">
      <NewCaseForm villages={VILLAGES[user.halka] ?? []} today={todayIST()} />
    </div>
  );
}
