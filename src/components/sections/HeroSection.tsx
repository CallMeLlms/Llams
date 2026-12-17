import styles from "./HeroSection.module.css";

export default function HeroSection() {
  return (
    <section
      id="intro"
      className="flex min-h-screen px-4 py-8 sm:px-8"
    >
    {/* Whole layout will be 50/50 */}


    {/* This will be 50 percent of the viewport canvass occupying half of it */}
      <div className="flex w-full justify-end flex-col">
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
