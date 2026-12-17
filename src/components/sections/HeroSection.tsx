import styles from "./HeroSection.module.css";
import AsciiDogLazy from "@/components/visuals/ascii/AsciiDogLazy";

export default function HeroSection() {
  return (
    <section
      id="intro"
      className="relative flex min-h-screen overflow-hidden px-4 py-8 sm:px-8"
    >
      <AsciiDogLazy />
    {/* Whole layout will be 50/50 */}


    {/* This will be 50 percent of the viewport canvass occupying half of it */}
      <div className="relative z-10 flex w-full justify-end flex-col">
        {/* nav items */}
        <div>

        </div>
        
        <h1 className={styles.title}>Lorem ipsum dolor sit amet.</h1>

        <div className="flex w-full justify-between">
          <p className="font-body text-xl font-semibold">Year</p>
          <p className="font-body text-xl font-semibold">2000</p>
        </div>
      </div>
    </section>
  );
}
