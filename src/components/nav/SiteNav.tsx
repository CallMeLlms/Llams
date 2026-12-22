"use client";

import { usePathname } from "next/navigation";
import TransitionLink from "@/components/transition/TransitionLink";
import { navItems } from "@/lib/portfolio-data";

export default function SiteNav() {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Primary"
      className="fixed top-4 right-4 z-(--z-overlay) sm:top-8 sm:right-8"
    >
      <ul className="flex gap-4 font-body text-sm">
        {navItems.map(({ label, href }) => {
          const active = pathname === href;
          return (
            <li key={href}>
              <TransitionLink
                href={href}
                aria-current={active ? "page" : undefined}
                className={active ? "underline underline-offset-4" : "opacity-60"}
              >
                {label}
              </TransitionLink>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
