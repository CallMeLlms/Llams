import styles from "./HeroSection.module.css";

export default function HeroSection() {
  return (
    <section
      id="intro"
      className="flex min-h-screen px-4 py-20 sm:px-8"
    >
    {/* Whole layout will be 50/50 */}


    {/* This will be 50 percent of the viewport canvass occupying half of it */}
      <div className="flex w-full justify-end flex-col gap-4">
        {/* nav items */}
        <div>

        </div>
        <div className="flex w-full justify-between bg-amber-400">
          <p className="">year</p>
          <p className="">2000</p>
        </div>
        <h1 className={styles.title}>Lorem ipsum dolor sit amet.</h1>
      </div>
    </section>
  );
}
