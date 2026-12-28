import { useEffect, useMemo, useRef, useState } from "react";
import CircularCarousel from "./CircularCarousel";
import FoldText from "./FoldText";
import { useReducedMotion } from "../hooks/useReducedMotion";

const PROJECTS = [
  {
    id: "p1",
    index: "01",
    title: "Langit Jakarta",
    tag: "SHORT FILM · 2025",
    image: "/media/carousel/carousel-1.jpg",
    accent: "#e8843c",
    jp: "朝の空",
  },
  {
    id: "p2",
    index: "02",
    title: "Kereta Pagi",
    tag: "SERIES PILOT · 2025",
    image: "/media/carousel/carousel-2.jpg",
    accent: "#5ba4e0",
    jp: "始発電車",
  },
  {
    id: "p3",
    index: "03",
    title: "Angin Selatan",
    tag: "MUSIC VIDEO · 2024",
    image: "/media/carousel/carousel-3.jpg",
    accent: "#e8843c",
    jp: "南風",
  },
  {
    id: "p4",
    index: "04",
    title: "Rumah Kaca",
    tag: "BRAND FILM · 2024",
    image: "/media/carousel/carousel-4.jpg",
    accent: "#e8843c",
    jp: "硝子の家",
  },
  {
    id: "p5",
    index: "05",
    title: "Awan Kembar",
    tag: "FEATURE TEASER · 2026",
    image: "/media/carousel/carousel-1.jpg",
    accent: "#5ba4e0",
    jp: "双子雲",
  },
  {
    id: "p6",
    index: "06",
    title: "Pelabuhan Senja",
    tag: "EXHIBITION · 2026",
    image: "/media/carousel/carousel-3.jpg",
    accent: "#e8843c",
    jp: "夕暮れ港",
  },
];

function makePaintedCard(proj, variant = 0) {
  return {
    id: `${proj.id}-${variant}`,
    title: proj.title,
    render: () => (
      <div className="relative flex h-full w-full flex-col justify-between overflow-hidden bg-[#1d2838] p-3.5 text-[#f0e4d4]">
        <img
          src={proj.image}
          alt={proj.title}
          className="pointer-events-none absolute inset-0 h-full w-full object-cover"
          loading="eager"
          decoding="async"
        />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#121926]/82 via-[#121926]/12 to-[#121926]/42" />
        <div className="relative z-10 flex items-center justify-between font-mono text-[9px] uppercase tracking-[0.18em] text-[#f0e4d4]/92 drop-shadow-[0_1px_6px_rgba(10,14,22,0.75)]">
          <span>{proj.index}</span>
          <span className="font-serif text-xs">{proj.jp}</span>
        </div>
        <div className="relative z-10">
          <div className="mb-1 h-[2px] w-6" style={{ backgroundColor: proj.accent }} />
          <div className="font-serif text-lg font-bold leading-tight text-[#f0e4d4] drop-shadow-[0_2px_10px_rgba(10,14,22,0.85)]">
            {proj.title}
          </div>
          <div className="font-mono text-[8px] uppercase tracking-[0.16em] text-[#f0e4d4]/80">
            {proj.tag}
          </div>
        </div>
      </div>
    ),
  };
}

export default function DualCarouselSection({ progressRef }) {
  const reducedMotion = useReducedMotion();
  const topRingRef = useRef(null);
  const bottomRingRef = useRef(null);
  const [activeIdx, setActiveIdx] = useState(0);
  const lastIdxRef = useRef(0);

  const topItems = useMemo(
    () => [...PROJECTS, ...PROJECTS].map((p, i) => makePaintedCard(p, i)),
    []
  );
  const bottomItems = useMemo(
    () => [...PROJECTS.slice().reverse(), ...PROJECTS.slice().reverse()].map((p, i) => makePaintedCard(p, i + 1)),
    []
  );

  useEffect(() => {
    if (reducedMotion) return;
    let rafId = 0;
    let idleDeg = 0;
    let lastTime = performance.now();
    const IDLE_SPEED_DEG_PER_SEC = 7.5; // slow continuous drift even when not scrolling

    const tick = (now) => {
      const dt = Math.min(0.05, Math.max(0, (now - lastTime) / 1000));
      lastTime = now;
      idleDeg = (idleDeg + dt * IDLE_SPEED_DEG_PER_SEC) % 360;

      const p = Math.max(0, Math.min(1, progressRef?.current ?? 0));
      const deg = p * 360 + idleDeg;
      topRingRef.current?.setAngle(deg);
      bottomRingRef.current?.setAngle(-deg);

      const nextIdx = Math.min(
        PROJECTS.length - 1,
        Math.floor(p * PROJECTS.length)
      );
      if (nextIdx !== lastIdxRef.current) {
        lastIdxRef.current = nextIdx;
        setActiveIdx(nextIdx);
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [progressRef, reducedMotion]);

  const current = PROJECTS[activeIdx] || PROJECTS[0];

  return (
    <section
      id="projects"
      className="relative flex h-screen w-full flex-col justify-between overflow-hidden bg-[#f0e4d4] text-[#1d2838]"
    >
      {/* Top 3D Cylinder Ring (32vh) */}
      <div className="h-[32vh] w-full pt-2">
        <CircularCarousel
          ref={topRingRef}
          items={topItems}
          preset="cylinder"
          intro="none"
          autoplay="off"
          draggable={false}
          snap={false}
          focusOnClick={false}
          aspectRatio={0.75}
          fadeColor="#f0e4d4"
          className="h-full"
        />
      </div>

      {/* Center Project Title band (36vh) */}
      <div className="relative z-20 flex h-[36vh] flex-col items-center justify-center px-6 text-center">
        <div className="mb-2 flex items-center gap-3 font-mono text-[11px] uppercase tracking-[0.22em] text-[#244f82]">
          <span>SC 05 · SELECTED WORKS</span>
          <span className="text-[#e8843c]">•</span>
          <span className="tabular-nums">
            {current.index} / 0{PROJECTS.length}
          </span>
        </div>

        <h2 className="font-serif text-[#1d2838]">
          <FoldText
            key={current.id}
            text={current.title}
            foldStyle="paper"
            splitBy="char"
            hinge="top"
            trigger="mount"
            foldAngle={92}
            duration={0.55}
            stagger={0.03}
            hoverRefold={true}
            fontSize="clamp(2.5rem, 5.5vw, 4.5rem)"
            fontWeight={700}
            className="font-serif"
            style={{ lineHeight: 1.0, letterSpacing: "-0.02em" }}
          />
        </h2>

        <div className="mt-2.5 font-mono text-[11px] uppercase tracking-[0.2em] text-[#1d2838]/70">
          {current.tag} · {current.jp}
        </div>
      </div>

      {/* Bottom 3D Cylinder Ring (32vh) — spins opposite to top ring */}
      <div className="h-[32vh] w-full pb-2">
        <CircularCarousel
          ref={bottomRingRef}
          items={bottomItems}
          preset="cylinder"
          intro="none"
          autoplay="off"
          draggable={false}
          snap={false}
          focusOnClick={false}
          aspectRatio={0.75}
          fadeColor="#f0e4d4"
          className="h-full"
        />
      </div>
    </section>
  );
}
