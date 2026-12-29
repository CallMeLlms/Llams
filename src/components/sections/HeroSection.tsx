import styles from "./HeroSection.module.css";
import LiveDate from "./LiveDate";

export default function HeroSection() {
  return (
    <section
      id="intro"
      className="relative flex min-h-screen overflow-hidden px-4 py-8 sm:px-8"
    >

      <div data-hero-content className="relative flex w-full justify-end flex-col">
        
        
        <h1 data-pond-avoid data-hero-name className={styles.title}>Justine Llamera</h1>
        {/* data-hero-date: a mask for the preloader handoff */}
        <div data-pond-avoid data-hero-date className="flex w-full justify-between overflow-hidden">
          {/* <p className="font-body text-xl font-semibold">Year</p> */}
          <LiveDate />
        
        
        </div>
      </div>
    </section>
  );
}
