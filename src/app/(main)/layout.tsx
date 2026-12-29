import SiteNav from "@/components/nav/SiteNav";
import PondBackground from "@/components/visuals/pond/PondBackground";
import Preloader from "@/components/loader/Preloader";

export default function MainLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <div className="min-h-screen overflow-x-hidden text-foreground">
      {/* before Preloader: its effect reads the pond PondBackground mounts */}
      <PondBackground />
      {/* hidden and inert while the preloader plays */}
      <div data-page>
        <SiteNav />
        {children}
      </div>
      <Preloader />
    </div>
  );
}
