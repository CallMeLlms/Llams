import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { CustomEase } from "gsap/CustomEase";
import { useGSAP } from "@gsap/react";

gsap.registerPlugin(ScrollTrigger, CustomEase, useGSAP);

// matches --motion-ease-expo in globals.css
CustomEase.create("expoOut", "0.16, 1, 0.3, 1");

export { gsap, ScrollTrigger, useGSAP };
