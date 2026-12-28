import styles from "./HeroSection.module.css";

export default function HeroSection() {  
  const now = new Date(Date.now());
  // Will be transformed into a component later 
  const DD = String(now.getUTCDate()).padStart(2, "0");
  const MM = String(now.getUTCMonth() + 1).padStart(2, "0");
  const YY = String(now.getUTCFullYear()).slice(-2);
  const SS = String(now.getUTCSeconds()).padStart(2, "0");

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
          <p className="font-body text-xl font-semibold">{DD} / {MM} / {YY} / {SS} </p>
        
        
        </div>
      </div>
    </section>
  );
}
