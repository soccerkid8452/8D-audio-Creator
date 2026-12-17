import gsap from "gsap";
import { CustomEase } from "gsap/CustomEase";
import { ScrollTrigger } from "gsap/ScrollTrigger";

gsap.registerPlugin(CustomEase, ScrollTrigger);

// Same defaults the reference site uses for its timelines.
gsap.defaults({ ease: "power2.inOut", duration: 0.6, overwrite: "auto" });
gsap.config({ force3D: true });

// Easing curves lifted from the reference site's GSAP setup.
CustomEase.create("entry_ease", "M0,0 C0.358,0 0.336,0.209 0.442,0.519 0.59,0.952 0.768,0.918 1,1");
CustomEase.create("entry_ease_2", "M0,0 C0.388,0.082 0.924,0.862 1,1");
CustomEase.create("entry_ease_3", "M0,0 C0.272,0 0.472,0.454 0.496,0.496 0.66,0.79 0.685,1 1,1");
CustomEase.create("igloo_ease_1", "M0,0 C0.662,0.073 0.047,1 1,1");
CustomEase.create("inOut1", "M0,0 C0.5,0 0.1,1 1,1");
CustomEase.create("inOut3", "M0,0 C0.6,0 0,1 1,1");
CustomEase.create("inOut4", "M0,0 C0.4,0 -0.06,1 1,1");

export { gsap, ScrollTrigger };
