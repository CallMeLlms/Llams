"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import Link from "next/link";
import { navItems } from "@/lib/portfolio-data";
import ColumnDropdown from "./ColumnDropdown";

export default function SiteNav() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [lastPath, setLastPath] = useState(pathname);

  // close the panel on route change
  if (pathname !== lastPath) {
    setLastPath(pathname);
    setOpen(false);
  }

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <>
      <nav
        aria-label="Primary"
        className="fixed top-4 right-4 left-4 z-(--z-overlay) sm:top-8 sm:right-8 sm:left-8"
      >
        <ul className="flex flex-col font-body font-extrabold text-sm gap-2">
          {navItems.map(({ label, href }) => {
            if (label === "Experience") {
              return (
                <li key={href}>
                  <button
                    type="button"
                    aria-expanded={open}
                    aria-controls="experience-panel"
                    onClick={() => setOpen((o) => !o)}
                    className={`cursor-pointer ${open ? "" : "opacity-60"}`}
                  >
                    {label}
                  </button>
                </li>
              );
            }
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
      <ColumnDropdown open={open} />
    </>
  );
}
