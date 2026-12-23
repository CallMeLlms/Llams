"use client";

import { usePathname } from "next/navigation";
import Link from "next/link";
import { navItems } from "@/lib/portfolio-data";

export default function SiteNav() {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Primary"
      className="fixed top-4 right-4 left-4 z-(--z-overlay) sm:top-8 sm:right-8 sm:left-8"
    >
      <ul className="flex flex-col font-body font-bold text-sm gap-2">
        {navItems.map(({ label, href }) => {
          const active = pathname === href;
          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={active ? "" : "opacity-60"}
              >
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
