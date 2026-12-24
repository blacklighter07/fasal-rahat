"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  ["/", "मेरा काम"],
  ["/suchi", "गाँव की सूची"],
  ["/pragati", "प्रगति"],
] as const;

export function NavLinks() {
  const path = usePathname();
  return (
    <nav className="wrap">
      {LINKS.map(([href, label]) => {
        const here = href === "/" ? path === "/" || path.startsWith("/avedan") : path.startsWith(href);
        return <Link key={href} href={href} aria-current={here ? "page" : undefined}>{label}</Link>;
      })}
    </nav>
  );
}
