import type { StaticImageData } from "next/image";
import bloggemi from "@/assets/projects/bloggemi.jpg";

export type ProjectStatus = string;

// export type ProjectScreenshot = {
//   src: string;
//   alt: string;
//   width: number;
//   height: number;
// };

export type Project = {
  title: string;
  status: ProjectStatus;
  type: string;
  year: string;
  description: string;
  // screenshots: ProjectScreenshot[];
  href?: string;
  // shown in the Experience hover gallery; without one the slide shows the title
  image?: StaticImageData;
};

export type NavigationItem = {
  label: string;
  href: string;
};

export const portfolioName = "Justine Llamera";

export const brand: NavigationItem = {
  label: portfolioName,
  href: "/",
};

export const navigationItems: NavigationItem[] = [
  {
    label: "GitHub",
    href: "https://github.com/CallMeLlms",
  },
  {
    label: "LinkedIn",
    href: "https://ph.linkedin.com/in/justine-llamera-4107842a3",
  },
];

export const projects: Project[] = [
  {
    title: "Flowerstore",
    status: "Junior Development",
    type: "Junior Developer",
    year: "2026-2027",
    description: "Worked on flowerstore and potico mobile application, implementing various features such as OTA (Over the Air Updates), with quick and secured deployment process using fingerprint hashing stored in AWS, cloudflare workers and serverless database, and github CI workflow",
    href: "https://flowerstore.ph/",
  },
  {
    title: "MathSync",
    status: "Development",
    type: "Capstone",
    year: "2026",
    description: "4th year capstone project. Lead Mobile Developer for a capstone from Oct 2025 to May 2026, building a cross-platform React Native and Expo app with Zustand, SQLite, AsyncStorage, Axios.",
    href: "https://github.com/CallMeLlms/MathSync",
  },
  {
    title: "BatumBAKAL",
    status: "Development",
    type: "Project",
    year: "2026",
    description: "Full-stack fitness management product focused on backend architecture, secure JWT authentication, and mobile-first workout program engineering with Node.js, Express, PostgreSQL, Prisma, React Native, and Expo.",
    href: "https://github.com/CallMeLlms/BatumBAKAL-Mobile"
  },

  {
    title: "Moodlearning (Internship)",
    status: "Internship",
    type: "Internship",
    year: "2026",
    description: "Software Developer Intern from Oct 2025 to Apr 2026, contributing 500 hours to a full stack application with Laravel, JavaScript, Blade, and MariaDB.",
    // href: "#",
  },
    {
    title: "Student Performance Dashboard",
    status: "Development",
    type: "Project",
    year: "2026",
    description: "A dataset that came from kaggle, transformed the dataset using python numpy and used PowerBI for the dashboard presentation. Modifed the project to support web dashboard analytics using fastAPI backend and vite react frontend framework <3",
    href: "https://github.com/CallMeLlms/Stud-Performance-Dashboard"
  },
   {
    title: "Bloggemi",
    status: "Development",
    type: "Project",
    year: "2025",
    description: "Small fun project meant to generally learn about react, gemini and supabase funamentals stuff. Currenly un-maintained back when everything was made with love <3",
    href: 'https://bloggemi.vercel.app/',
    image: bloggemi,
  },
  {
    title: "Weather API",
    status: "Development",
    type: "Project",
    year: "2025",
    description:"The beginning, project that started it all. <3",
    href: 'https://weather-project-rose-five.vercel.app/',
  },
  // {
  //   title: "API Toolkit",
  //   status: "Completed",
  //   description:
  //     "A backend-oriented helper layer for organizing request handlers, shared utilities, and integration boundaries.",
  //   screenshots: [
  //     { src: "/file.svg", alt: "API Toolkit screenshot placeholder" },
  //   ],
  // },
];

export const navItems: NavigationItem[] = [
  // { label: "Home", href: "/" },
  // a panel, not a route: SiteNav renders it as a toggle
  { label: "About", href: "#about" },
  { label: "Experience", href: "/experience" },
];

export const about = {
  intro: "Full stack developer based in the Philippines, harnessing AI agents, building for mobile and web",
  facts: [
    ["Based in", "Philippines"],
    // ["Focus", "Web and mobile"],
    ["Equipment", "Laravel, React, React Native, Node.js, Typescript, Claude, Codex, Gemini, Opencode, Git, Express, Python, PgSQL, MySQL, Docker, Postman, MongoDB, Prisma, Drizzle, FastApi, Bootstrap"],
  ],
};

// Mock content, to be replaced.
export const experienceMock = [
  { role: "Software Developer Intern", org: "Moodlearning", period: "Oct 2025 – Apr 2026" },
  { role: "Lead Mobile Developer", org: "MathSync capstone", period: "Oct 2025 – May 2026" },
  { role: "Mock role", org: "Mock company", period: "2026" },
];
