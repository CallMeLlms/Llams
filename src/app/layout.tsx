import type { Metadata } from "next";
import { fontPixelta, fontRoboto } from "@/utils/font";
import SmoothScroll from "@/components/motion/SmoothScroll";
import { PRELOADED_KEY } from "@/lib/preloader";
import "./globals.css";
import "lenis/dist/lenis.css";
export const metadata: Metadata = {
  title: "Justine Llamera",
  description: "Justine Llamera — Full Stack Developer.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`h-full ${fontPixelta.variable} ${fontRoboto.variable}`} suppressHydrationWarning>
      <head>
        {/* Before first paint: a repeat visit this session skips the preloader, so it never flashes.
            A plain inline script, since next/script's beforeInteractive doesn't block rendering. */}
        <script
          dangerouslySetInnerHTML={{
            __html: `try{if(sessionStorage.getItem(${JSON.stringify(PRELOADED_KEY)}))document.documentElement.dataset.preloaded=""}catch(e){}`,
          }}
        />
      </head>
      <body className="flex min-h-full flex-col antialiased">
        <SmoothScroll>{children}</SmoothScroll>
      </body>
    </html>
  );
}
