import SiteNav from "@/components/nav/SiteNav";
import PondBackground from "@/components/visuals/pond/PondBackground";

export default function MainLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <div className="min-h-screen overflow-x-hidden text-foreground">
      <PondBackground />
      {/* <SiteNav /> */}
      {children}
    </div>
  );
}
