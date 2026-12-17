import SiteNav from "@/components/nav/SiteNav";

export default function MainLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <div className="min-h-screen overflow-x-hidden text-foreground">
      <SiteNav />
      {children}
    </div>
  );
}
