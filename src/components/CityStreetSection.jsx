import { useEffect, useRef } from "react";
import FrameSequenceCanvas from "./FrameSequenceCanvas";
import FoldText from "./FoldText";
import { useReducedMotion } from "../hooks/useReducedMotion";

const HEADLINE = "Morning wakes the avenue.";

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

export default function CityStreetSection({ progressRef }) {
  const reducedMotion = useReducedMotion();
  const localRef = useRef(0);
  const activeProgressRef = progressRef || localRef;
  const charRefs = useRef([]);

  // Scrub headline letter by letter from blurred -> sharp cleanly synced with scroll progress
  useEffect(() => {
    if (reducedMotion) return;
    let rafId = 0;
    let lastP = -1;
    const total = HEADLINE.length;

    const tick = () => {
      const p = clamp(activeProgressRef.current ?? 0, 0, 1);
      if (Math.abs(p - lastP) > 0.0004) {
        lastP = p;
        for (let i = 0; i < total; i++) {
          const el = charRefs.current[i];
          if (!el) continue;
          const start = 0.04 + (i / total) * 0.52;
          const localT = clamp((p - start) / 0.24, 0, 1);
          const eased = localT * (2 - localT);
          el.style.opacity = eased.toFixed(3);
          el.style.filter = eased > 0.98 ? "none" : `blur(${((1 - eased) * 8).toFixed(1)}px)`;
          el.style.transform = `translate3d(0, ${((1 - eased) * 14).toFixed(1)}px, 0)`;
        }
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [activeProgressRef, reducedMotion]);

  return (
    <section
      id="city-street"
      className="relative h-screen w-full overflow-hidden bg-[#4f8bc2]"
    >
      {/* Scroll-scrubbed Blender 5.3 EEVEE morning avenue sequence */}
      <div className="absolute inset-0">
        <FrameSequenceCanvas
          basePath="/media/street-seq"
          frameCount={72}
          fallbackFrame={24}
          priorityFrames={[1, 18, 36, 54, 72]}
          progressRef={activeProgressRef}
          alt="Blender-rendered morning tropical avenue dolly forward"
        />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#1d2838]/45 via-transparent to-[#1d2838]/25" />
      </div>

      {/* Editorial overlay: blurred-to-sharp letter reveal + FoldText sentence */}
      <div className="relative z-20 flex h-full flex-col justify-between px-6 py-10 md:px-12 md:py-12">
        <div className="flex items-center justify-between font-mono text-[11px] uppercase tracking-[0.2em] text-[#f0e4d4]/90">
          <span>SC 02 · CITY STREET</span>
          <span>BLENDER EEVEE · DOLLY FORWARD</span>
        </div>

        <div className="max-w-3xl pb-6">
          <h2
            aria-label={HEADLINE}
            className="font-serif text-5xl font-bold leading-[1.02] tracking-[-0.02em] text-[#f0e4d4] drop-shadow-[0_4px_24px_rgba(29,40,56,0.6)] sm:text-6xl md:text-[78px]"
          >
            {(() => {
              let globalIdx = 0;
              return HEADLINE.split(" ").map((word, wIdx, arr) => (
                <span key={wIdx} className="inline-block whitespace-nowrap">
                  {Array.from(word).map((ch) => {
                    const idx = globalIdx++;
                    return (
                      <span
                        key={idx}
                        ref={(el) => (charRefs.current[idx] = el)}
                        className="inline-block will-change-[transform,opacity,filter]"
                        style={reducedMotion ? undefined : { opacity: 0, filter: "blur(14px)" }}
                      >
                        {ch}
                      </span>
                    );
                  })}
                  {wIdx < arr.length - 1 && (
                    <span
                      ref={(el) => (charRefs.current[globalIdx++] = el)}
                      className="inline-block"
                    >
                      {"\u00A0"}
                    </span>
                  )}
                </span>
              ));
            })()}
          </h2>

          <div className="mt-4 max-w-md text-[#f0e4d4]/90">
            <FoldText
              text="Sunlight spills between shopfronts and autumn canopies as the city stretches awake."
              foldStyle="paper"
              splitBy="word"
              hinge="top"
              trigger="mount"
              foldAngle={92}
              duration={0.65}
              stagger={0.04}
              hoverRefold={true}
              fontSize="15px"
              fontWeight={500}
              className="font-sans drop-shadow-[0_2px_12px_rgba(29,40,56,0.65)]"
              style={{ lineHeight: 1.6, letterSpacing: "-0.01em" }}
            />
          </div>
        </div>
      </div>
    </section>
  );
}
