import { createIglooScene, type IglooController } from "./scene/IglooScene";

const canvas = document.getElementById("scene-canvas") as HTMLCanvasElement | null;
const loader = document.getElementById("scene-loader");
const loaderPct = document.getElementById("scene-loader-pct");
const loaderAscii = document.getElementById("scene-loader-ascii");
const scrollPct = document.getElementById("scroll-percent");
const scrollLabel = document.getElementById("scroll-label");
const scrollBar = document.getElementById("scroll-progress");
const clock = document.getElementById("scroll-clock");
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
const sectionStops = [
  { id: "top", label: "Origin" },
  { id: "workspace", label: "Spatial field" },
  { id: "mix", label: "Sound design" },
  { id: "export", label: "Keypoint editor" },
];

let controller: IglooController | null = null;
let revealObserver: IntersectionObserver | null = null;
let lastSection = "";
let frame = 0;

const setPercent = (value: number) => {
  if (loaderPct) loaderPct.textContent = String(Math.round(value)).padStart(3, "0");
};

const asciiFrame = (n: number) => Array.from({ length: 14 }, (_, i) => {
  const v = Math.sin(n * 0.2 - i * 0.78) + 0.45 * Math.sin(n * 0.065 + i * 0.57);
  return v > 0.55 ? "+" : v > -0.25 ? "=" : "-";
}).join("");

const setReveals = () => {
  document.body.classList.add("intro-ready");
  revealObserver?.disconnect();
  const targets = document.querySelectorAll<HTMLElement>("[data-reveal]");
  if (!("IntersectionObserver" in window)) {
    targets.forEach((node) => node.classList.add("is-visible"));
    return;
  }
  revealObserver = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      (entry.target as HTMLElement).classList.add("is-visible");
      revealObserver?.unobserve(entry.target);
    }
  }, { threshold: 0.12, rootMargin: "0px 0px -5% 0px" });
  targets.forEach((node, i) => {
    node.style.transitionDelay = `${Math.min(i % 4, 3) * 90}ms`;
    revealObserver?.observe(node);
  });
};

const updateScroll = () => {
  const max = document.documentElement.scrollHeight - window.innerHeight;
  const progress = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0;
  controller?.setScroll(reducedMotion.matches ? 0 : progress);
  if (scrollPct) scrollPct.textContent = String(Math.round(progress * 100)).padStart(3, "0");
  if (scrollBar) scrollBar.style.transform = `scaleY(${progress})`;
  let active = sectionStops[0];
  for (const section of sectionStops) {
    const element = document.getElementById(section.id);
    if (element && element.getBoundingClientRect().top < window.innerHeight * 0.46) active = section;
  }
  if (active.label !== lastSection && scrollLabel) {
    lastSection = active.label;
    scrollLabel.textContent = `// ${active.label}`;
  }
};

window.addEventListener("scroll", updateScroll, { passive: true });
window.addEventListener("resize", updateScroll);
window.setInterval(() => {
  if (clock) clock.textContent = new Date().toLocaleTimeString([], { hour12: false });
}, 1000);
updateScroll();

const loaderTick = window.setInterval(() => {
  frame += 1;
  if (loaderAscii) loaderAscii.textContent = asciiFrame(frame);
}, 75);

if (canvas) {
  createIglooScene(canvas, {
    onProgress(progress) {
      setPercent(progress * 100);
    },
    onIntroUI() {
      setReveals();
    },
  }).then((scene) => {
    controller = scene;
    controller.setScroll(reducedMotion.matches ? 0 : window.scrollY / Math.max(1, document.documentElement.scrollHeight - window.innerHeight));
    controller.play();
    document.body.classList.remove("is-loading");
    document.body.classList.add("scene-ready");
    setPercent(100);
    window.clearInterval(loaderTick);
    window.setTimeout(() => loader?.classList.add("is-gone"), 180);
    updateScroll();
  }).catch((error: unknown) => {
    console.warn("Igloo animation unavailable; using the static ice background.", error);
    document.body.classList.remove("is-loading");
    document.body.classList.add("scene-fallback", "scene-ready");
    setPercent(100);
    window.clearInterval(loaderTick);
    window.setTimeout(() => loader?.classList.add("is-gone"), 180);
    setReveals();
  });
} else {
  document.body.classList.remove("is-loading");
  document.body.classList.add("scene-fallback", "scene-ready");
  window.clearInterval(loaderTick);
  setReveals();
}

reducedMotion.addEventListener?.("change", updateScroll);
document.addEventListener("click", (event) => {
  if ((event.target as HTMLElement).closest(".btn, .pill")) controller?.burst();
});
