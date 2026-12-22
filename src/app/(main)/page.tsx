import HeroSection from "@/components/sections/HeroSection";
import Loader from "@/components/loader/Loader";

export default function HomePage() {
  // Loader is a temporary blocker while the site is under changes.
  if (process.env.DEV_ENVIRONMENT === "true") return <Loader />;

  return <HeroSection />;
}
