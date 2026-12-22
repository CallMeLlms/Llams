import NavReveal from "@/components/nav/NavReveal";
import PondBackground from "@/components/visuals/pond/PondBackground";

export default function MainLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <div className="min-h-screen overflow-x-hidden text-foreground">
      <PondBackground />
      <NavReveal />
      <div data-page-content>{children}</div>
    </div>
  );
}
