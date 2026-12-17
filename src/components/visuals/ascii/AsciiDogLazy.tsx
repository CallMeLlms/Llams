"use client";

import dynamic from "next/dynamic";

// Client-side only: the WebGL scene stays out of the server render and the initial bundle.
const AsciiDogLazy = dynamic(() => import("./AsciiDog"), { ssr: false });

export default AsciiDogLazy;
