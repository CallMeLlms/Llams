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
    {/* Whole layout will be 50/50 */}


    {/* This will be 50 percent of the viewport canvass occupying half of it */}
      <div className="relative z-10 flex w-full justify-end flex-col">
        {/* nav items */}
        <div>

        </div>
        
        <h1 data-pond-avoid className={styles.title}>Justine Llamera</h1>

        <div data-pond-avoid className="flex w-full justify-between">
          {/* <p className="font-body text-xl font-semibold">Year</p> */}
          <p className="font-body text-xl font-semibold">{DD} / {MM} / {YY} / {SS} </p>
        </div>
      </div>
    </section>
  );
}
