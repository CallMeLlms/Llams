"use client";

import Link from "next/link";
import { useDitherNavigate } from "./Dither";

type Props = Omit<React.ComponentProps<typeof Link>, "href"> & { href: string };

export default function TransitionLink({ href, onClick, ...props }: Props) {
  const navigate = useDitherNavigate();

  return (
    <Link
      href={href}
      {...props}
      onClick={(e) => {
        onClick?.(e);
        if (
          !navigate ||
          e.defaultPrevented ||
          e.button !== 0 ||
          e.metaKey ||
          e.ctrlKey ||
          e.shiftKey ||
          e.altKey ||
          e.currentTarget.target === "_blank"
        ) {
          return;
        }
        e.preventDefault();
        navigate(href, e);
      }}
    />
  );
}
