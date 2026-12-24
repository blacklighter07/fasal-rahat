import Link from "next/link";
import { logout } from "@/app/actions";
import { NavLinks } from "@/components/NavLinks";
import { ResetDemo } from "@/components/ResetDemo";
import { demoMode, requireUser } from "@/lib/server";
import { ROLE_LABEL } from "@/lib/types";

export default async function WorkLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  return (
    <>
      <header className="top">
        <div className="wrap">
          <Link href="/" className="brand">फसल राहत</Link>
          <p className="who">
            {user.name}
            <small>{ROLE_LABEL[user.role]}{user.halka && `, हल्का ${user.halka}`}</small>
          </p>
          <form action={logout}><button className="quiet">लॉगआउट</button></form>
        </div>
        <NavLinks />
      </header>
      <main className="wrap">{children}</main>
      <footer className="wrap foot">
        {demoMode() && <ResetDemo />}
      </footer>
    </>
  );
}
