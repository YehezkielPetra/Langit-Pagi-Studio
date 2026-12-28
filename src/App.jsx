import { useEffect, useLayoutEffect, useRef, useState } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Lenis from "lenis";
import AsciiLoader from "./components/AsciiLoader";
import HeroSection from "./components/HeroSection";
import CloudWipe from "./components/CloudWipe";
import CityStreetSection from "./components/CityStreetSection";
import CharacterSection from "./components/CharacterSection";
import WindowSection from "./components/WindowSection";
import DualCarouselSection from "./components/DualCarouselSection";
import ClosingSection from "./components/ClosingSection";
import { useReducedMotion } from "./hooks/useReducedMotion";

gsap.registerPlugin(ScrollTrigger);

// Seamless scroll ranges within the pinned full-viewport story stage (0..1):
// Every page-to-page transition is covered 100% by <CloudWipe /> with zero visible seams!
const WIPE_RANGES = [
  [0.015, 0.135], // Wipe 1: Hero -> City Street (swaps at 0.075)
  [0.315, 0.425], // Wipe 2: City Street -> Character Orbit (swaps at 0.370)
  [0.575, 0.675], // Wipe 3: Character Orbit -> Window Studio (swaps at 0.625)
  [0.795, 0.885], // Wipe 4: Window Studio -> Dual 3D Carousels (swaps at 0.840)
];

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function normRange(p, start, end) {
  return clamp((p - start) / Math.max(1e-5, end - start), 0, 1);
}

export default function App() {
  const reducedMotion = useReducedMotion();
  const [loaderDone, setLoaderDone] = useState(false);
  const [activeScene, setActiveScene] = useState("hero");

  const mainRef = useRef(null);
  const stageRef = useRef(null);
  const lenisRef = useRef(null);
  const lastSceneRef = useRef("hero");
  const wipeProgressRef = useRef(0);
  const streetProgressRef = useRef(0);
  const charProgressRef = useRef(0);
  const windowProgressRef = useRef(0);
  const carouselProgressRef = useRef(0);

  // Sync Lenis smooth scroll with GSAP ScrollTrigger (cleaned up on unmount)
  useEffect(() => {
    if (reducedMotion) return;

    const lenis = new Lenis({
      duration: 0.72,
      wheelMultiplier: 1.15,
      smoothWheel: true,
    });
    lenisRef.current = lenis;

    const onScroll = () => ScrollTrigger.update();
    lenis.on("scroll", onScroll);

    const onTick = (time) => {
      lenis.raf(time * 1000);
    };
    gsap.ticker.add(onTick);
    gsap.ticker.lagSmoothing(0);

    return () => {
      lenisRef.current = null;
      gsap.ticker.remove(onTick);
      lenis.off("scroll", onScroll);
      lenis.destroy();
    };
  }, [reducedMotion]);

  // Master pinned ScrollTrigger driving all 5 scenes + 4 instant <CloudWipe /> transitions
  useLayoutEffect(() => {
    if (reducedMotion || !stageRef.current) return;

    const ctx = gsap.context(() => {
      ScrollTrigger.create({
        trigger: stageRef.current,
        start: "top top",
        end: "+=880%",
        pin: true,
        scrub: true,
        anticipatePin: 1,
        onUpdate: (self) => {
          const p = self.progress;

          // Determine active wipe progress (0 outside wipe windows, 0..1 inside any wipe window)
          let wp = 0;
          for (let i = 0; i < WIPE_RANGES.length; i++) {
            const [s, e] = WIPE_RANGES[i];
            if (p >= s && p <= e) {
              wp = normRange(p, s, e);
              break;
            }
          }
          wipeProgressRef.current = wp;

          // Swap underlying full-screen scene cleanly at the 50% midpoint of each cloud wipe
          let nextScene = "hero";
          if (p >= 0.84) {
            nextScene = "carousels";
          } else if (p >= 0.625) {
            nextScene = "window";
          } else if (p >= 0.37) {
            nextScene = "character";
          } else if (p >= 0.075) {
            nextScene = "street";
          }

          if (nextScene !== lastSceneRef.current) {
            lastSceneRef.current = nextScene;
            setActiveScene(nextScene);
          }

          // Drive each scene's local 0..1 animation progress
          streetProgressRef.current = normRange(p, 0.11, 0.34);
          charProgressRef.current = normRange(p, 0.40, 0.60);
          windowProgressRef.current = normRange(p, 0.65, 0.82);
          carouselProgressRef.current = normRange(p, 0.86, 1.0);
        },
      });
      // Refresh child ScrollTriggers (e.g. sticky reveal footer) after pin-spacer is created
      ScrollTrigger.refresh();
    }, stageRef);

    return () => ctx.revert();
  }, [reducedMotion]);

  const navigateToScene = (sceneKey) => {
    const maxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
    const targets = {
      hero: 0,
      street: 0.22,
      character: 0.46,
      window: 0.68,
      carousels: 0.86,
      closing: 1.0,
    };
    const frac = targets[sceneKey] ?? 0;
    const y = Math.round(maxScroll * frac);
    if (lenisRef.current) {
      lenisRef.current.scrollTo(y, { duration: 1.1 });
    } else {
      window.scrollTo({ top: y, behavior: "smooth" });
    }
  };

  if (reducedMotion) {
    return (
      <div className="relative min-h-screen w-full bg-[#f0e4d4] text-[#1d2838]">
        <div className="scanline-overlay fixed inset-0 z-40" aria-hidden="true" />
        <HeroSection ready={true} />
        <CityStreetSection />
        <CharacterSection />
        <WindowSection />
        <DualCarouselSection />
        <ClosingSection />
      </div>
    );
  }

  return (
    <div className="relative min-h-screen w-full bg-[#f0e4d4] text-[#1d2838]">
      {/* Subtle painted film-scanline overlay across the entire site */}
      <div className="scanline-overlay fixed inset-0 z-40" aria-hidden="true" />

      {/* Stage 1: ASCII Loader (small centered card -> expands to full screen -> crossfades to Hero) */}
      {!loaderDone && <AsciiLoader onComplete={() => setLoaderDone(true)} />}

      <main
        ref={mainRef}
        className="relative z-20 rounded-b-[22px] bg-[#f0e4d4] shadow-[0_24px_64px_rgba(12,20,34,0.45)] md:rounded-b-[28px]"
      >
        {/* Seamless pinned full-viewport stage for Stages 2-7 (zero seams between pages!) */}
        <div
          ref={stageRef}
          data-active-scene={activeScene}
          className="relative h-screen w-full overflow-hidden rounded-b-[22px] bg-[#f0e4d4] md:rounded-b-[28px]"
        >
          {activeScene === "hero" && <HeroSection ready={loaderDone} onNavigate={navigateToScene} />}
          {activeScene === "street" && <CityStreetSection progressRef={streetProgressRef} />}
          {activeScene === "character" && <CharacterSection progressRef={charProgressRef} />}
          {activeScene === "window" && <WindowSection progressRef={windowProgressRef} />}
          {activeScene === "carousels" && <DualCarouselSection progressRef={carouselProgressRef} />}

          {/* Reusable <CloudWipe /> sweeps directly over the active page on every page change */}
          <CloudWipe progressRef={wipeProgressRef} />
        </div>
      </main>

      {/* Stage 8: Sticky Curtain-Reveal Footer with 3-speed parallax clouds & scrubbed wordmark */}
      <ClosingSection curtainRef={mainRef} />
    </div>
  );
}
