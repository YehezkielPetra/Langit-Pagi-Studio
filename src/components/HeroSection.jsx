import { useEffect, useRef, useState } from "react";
import { useReducedMotion } from "../hooks/useReducedMotion";
import FoldText from "./FoldText";

const DRIFT_CLOUDS = [
  { src: "/clouds/cloud-5.png", top: "14%", left: "-8%", width: "44vw", opacity: 0.72, speed: 0.008 },
  { src: "/clouds/cloud-1.png", top: "24%", left: "58%", width: "38vw", opacity: 0.68, speed: -0.006 },
  { src: "/clouds/cloud-3.png", top: "54%", left: "64%", width: "46vw", opacity: 0.78, speed: 0.005 },
  { src: "/clouds/cloud-4.png", top: "64%", left: "6%", width: "34vw", opacity: 0.62, speed: -0.007 },
];

function formatMorningClock(secOffset) {
  const total = 6 * 3600 + 14 * 60 + 22 + secOffset;
  const h = String(Math.floor(total / 3600) % 24).padStart(2, "0");
  const m = String(Math.floor(total / 60) % 60).padStart(2, "0");
  const s = String(total % 60).padStart(2, "0");
  return `${h}:${m}:${s}`;
}

export default function HeroSection({ ready = true, onNavigate }) {
  const reducedMotion = useReducedMotion();
  const [clock, setClock] = useState(() => formatMorningClock(0));
  const cloudRefs = useRef([]);

  const handleNav = (key) => (e) => {
    if (!onNavigate) return;
    e.preventDefault();
    onNavigate(key);
  };

  useEffect(() => {
    let sec = 0;
    const id = setInterval(() => {
      sec += 1;
      setClock(formatMorningClock(sec));
    }, 1000);
    return () => clearInterval(id);
  }, []);

  // Gentle slow looping cloud drift (skipped under prefers-reduced-motion)
  useEffect(() => {
    if (reducedMotion) return;
    let rafId = 0;
    const start = performance.now();

    const tick = (now) => {
      const t = (now - start) * 0.001;
      DRIFT_CLOUDS.forEach((cfg, idx) => {
        const el = cloudRefs.current[idx];
        if (!el) return;
        const dx = Math.sin(t * 0.22 + idx * 1.7) * 3.5 + ((t * cfg.speed * 100) % 14);
        const dy = Math.cos(t * 0.18 + idx * 1.3) * 1.2;
        el.style.transform = `translate3d(${dx.toFixed(2)}vw, ${dy.toFixed(2)}vh, 0)`;
      });
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [reducedMotion]);

  const marqueeItems = [
    "SC 01 — TROPICAL MORNING",
    "FRAME 0001 / 0450",
    "24 FPS",
    "PAINTED BY HAND",
    "STUDIO LANGIT PAGI",
    "JAKARTA, 06:14",
    "SCROLL TO PART THE CLOUDS",
  ];

  return (
    <section
      id="hero"
      className="relative flex h-screen w-full flex-col justify-between overflow-hidden bg-[#4f8bc2]"
    >
      {/* Hand-painted looping morning cloud backdrop (still image under prefers-reduced-motion) */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <img
          src="/media/hero-cloud.png"
          alt="Hand-painted tropical morning clouds"
          className="h-full w-full object-cover"
        />
        {!reducedMotion &&
          DRIFT_CLOUDS.map((cfg, idx) => (
            <img
              key={idx}
              ref={(el) => (cloudRefs.current[idx] = el)}
              src={cfg.src}
              alt=""
              aria-hidden="true"
              className="absolute h-auto select-none will-change-transform"
              style={{
                top: cfg.top,
                left: cfg.left,
                width: cfg.width,
                opacity: cfg.opacity,
              }}
            />
          ))}
        {/* Soft morning top/bottom atmospheric gradient for legibility */}
        <div className="absolute inset-0 bg-gradient-to-b from-[#1d2838]/35 via-transparent to-[#f0e4d4]/45" />
      </div>

      {/* Editorial Studio Navbar */}
      <header className="relative z-20 grid grid-cols-[auto_1fr_auto] items-start gap-6 px-6 pt-6 md:grid-cols-[1fr_auto_auto_auto] md:gap-12 md:px-10 md:pt-7">
        <a
          href="#hero"
          aria-label="Studio Langit Pagi"
          className="relative grid h-11 w-11 place-items-center font-serif text-xl font-semibold text-[#f0e4d4]"
        >
          <span className="pointer-events-none absolute inset-0 border border-[#f0e4d4]/70 [mask-image:linear-gradient(#000_0_0),linear-gradient(#000_0_0),linear-gradient(#000_0_0),linear-gradient(#000_0_0)]" />
          朝
        </a>

        <nav
          aria-label="Primary navigation"
          className="hidden gap-12 text-[13px] text-[#f0e4d4]/90 md:flex"
        >
          <div className="flex flex-col gap-1">
            <a href="#city-street" onClick={handleNav("street")} className="hover:text-white">Street</a>
            <a href="#character" onClick={handleNav("character")} className="hover:text-white">Character</a>
            <a href="#window-studio" onClick={handleNav("window")} className="hover:text-white">Studio</a>
          </div>
          <div className="flex flex-col gap-1">
            <a href="#projects" onClick={handleNav("carousels")} className="hover:text-white">Projects</a>
            <a href="#window-studio" onClick={handleNav("window")} className="hover:text-white">Process</a>
            <a href="#closing" onClick={handleNav("closing")} className="hover:text-white">Journal</a>
          </div>
          <div className="flex flex-col gap-1">
            <a href="#closing" onClick={handleNav("closing")} className="hover:text-white">Say hello</a>
            <a href="#closing" onClick={handleNav("closing")} className="hover:text-white">Contact</a>
          </div>
        </nav>

        <div className="hidden flex-col items-start gap-1.5 font-mono text-[#f0e4d4] md:flex">
          <div className="rounded-[3px] border border-[#f0e4d4]/60 bg-[#1d2838]/20 px-2.5 py-1 text-xs tracking-[0.14em] tabular-nums">
            {clock}
          </div>
          <div className="text-[10px] uppercase leading-relaxed tracking-[0.16em] text-[#f0e4d4]/85">
            <div>LANGIT PAGI</div>
            <div>SC 01</div>
          </div>
        </div>

        <a
          href="#closing"
          onClick={handleNav("closing")}
          className="inline-flex items-center justify-self-end gap-2.5 text-[13px] text-[#f0e4d4] transition-opacity hover:opacity-85"
        >
          <span>Start a project</span>
          <span className="h-2 w-2 rounded-full bg-[#e8843c] shadow-[0_0_10px_rgba(232,132,60,0.85)]" />
        </a>
      </header>

      {/* Upper-right studio manifesto (FoldText word-by-word paper unfold) */}
      <div className="relative z-20 ml-auto mr-6 max-w-xs text-[16px] leading-relaxed text-[#1d2838] md:mr-[9vw] md:max-w-[340px]">
        {ready && (
          <FoldText
            text={"We make animated films the slow way:\npencil first, morning light second, software last."}
            foldStyle="paper"
            splitBy="word"
            hinge="top"
            trigger="mount"
            foldAngle={92}
            duration={0.5}
            stagger={0.025}
            staggerFrom="start"
            ease="power3.out"
            hoverRefold={true}
            refoldRadius={140}
            refoldAngle={45}
            perspective={700}
            creaseShading={0.55}
            fontSize="16px"
            fontWeight={500}
            className="font-sans drop-shadow-[0_1px_10px_rgba(240,228,212,0.75)]"
            style={{ lineHeight: 1.55, letterSpacing: "-0.01em" }}
          />
        )}
      </div>

      {/* Lower-left display serif headline (FoldText char-by-char paper unfold) + lower-right morning label */}
      <div className="relative z-20 flex items-end justify-between px-6 pb-14 md:px-10 md:pb-16">
        <h1 className="max-w-3xl font-serif text-[#1d2838] drop-shadow-[0_2px_18px_rgba(240,228,212,0.8)]">
          {ready && (
            <FoldText
              text={"We paint the morning\none frame at a time."}
              foldStyle="paper"
              splitBy="char"
              hinge="top"
              trigger="mount"
              foldAngle={92}
              duration={0.5}
              stagger={0.02}
              staggerFrom="start"
              ease="power3.out"
              hoverRefold={true}
              refoldRadius={140}
              refoldAngle={45}
              perspective={700}
              creaseShading={0.55}
              fontSize="clamp(2.9rem, 6.2vw, 5.15rem)"
              fontWeight={700}
              className="font-serif"
              style={{ lineHeight: 0.98, letterSpacing: "-0.02em" }}
            />
          )}
        </h1>

        <div className="hidden flex-col items-center gap-2.5 pb-1 text-[#1d2838] md:flex">
          <span className="font-serif text-lg tracking-[0.28em] [writing-mode:vertical-rl]">
            朝の街
          </span>
          <span className="max-w-[68px] text-center font-mono text-[9px] uppercase leading-snug tracking-[0.16em] text-[#1d2838]/75">
            MORNING CITY
          </span>
        </div>
      </div>

      {/* Bottom Marquee Strip */}
      <div className="relative z-20 flex h-9 items-center overflow-hidden border-t border-[#1d2838]/20 bg-[#f0e4d4]/75 backdrop-blur-sm">
        <div className="marquee-track whitespace-nowrap font-mono text-[10px] uppercase tracking-[0.18em] text-[#1d2838]/85">
          {[0, 1].map((dup) => (
            <div key={dup} className="flex shrink-0 items-center gap-7 pr-7 whitespace-nowrap">
              {marqueeItems.map((item, idx) => (
                <span key={`${dup}-${idx}`} className="inline-flex shrink-0 items-center gap-7 whitespace-nowrap">
                  <span>{item}</span>
                  <span className="text-[#e8843c]">•</span>
                </span>
              ))}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
