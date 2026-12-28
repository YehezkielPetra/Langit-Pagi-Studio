import { useEffect, useRef } from "react";
import { useReducedMotion } from "../hooks/useReducedMotion";

// 8 transparent cloud PNGs sliding in from left & right edges, covering the screen at 0.5,
// then drifting cleanly back out to the edges by 1.0 (works identically forward & backward).
const WIPE_CLOUDS = [
  { src: "/clouds/cloud-5.png", top: "18%", width: "76vw", coverX: 22, outX: -68, scaleCover: 1.58 },
  { src: "/clouds/cloud-1.png", top: "48%", width: "82vw", coverX: 26, outX: -72, scaleCover: 1.68 },
  { src: "/clouds/cloud-4.png", top: "78%", width: "70vw", coverX: 24, outX: -64, scaleCover: 1.52 },
  { src: "/clouds/cloud-2.png", top: "34%", width: "62vw", coverX: 36, outX: -58, scaleCover: 1.50 },

  { src: "/clouds/cloud-3.png", top: "16%", width: "74vw", coverX: 78, outX: 168, scaleCover: 1.58 },
  { src: "/clouds/cloud-5.png", top: "50%", width: "84vw", coverX: 74, outX: 172, scaleCover: 1.70 },
  { src: "/clouds/cloud-6.png", top: "80%", width: "70vw", coverX: 76, outX: 164, scaleCover: 1.52 },
  { src: "/clouds/cloud-1.png", top: "36%", width: "64vw", coverX: 64, outX: 158, scaleCover: 1.54 },
];

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function smoothstep(e0, e1, x) {
  const t = clamp((x - e0) / Math.max(1e-5, e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * Reusable scroll-scrubbed <CloudWipe /> overlay.
 * 100% GPU-composited (transform + opacity only, zero layout reflow, dirty-checked).
 */
export default function CloudWipe({ progressRef }) {
  const reducedMotion = useReducedMotion();
  const rootRef = useRef(null);
  const veilRef = useRef(null);
  const cloudRefs = useRef([]);

  useEffect(() => {
    if (reducedMotion) return;
    let rafId = 0;
    let lastP = -1;

    const tick = () => {
      const p = clamp(progressRef?.current ?? 0, 0, 1);

      if (Math.abs(p - lastP) > 0.0002) {
        lastP = p;
        const enterT = smoothstep(0.0, 0.46, p);
        const partT = smoothstep(0.54, 1.0, p);
        const visIn = smoothstep(0.0, 0.16, p);
        const visOut = 1.0 - smoothstep(0.84, 1.0, p);
        const vis = visIn * visOut;

        if (rootRef.current) {
          rootRef.current.style.visibility = vis <= 0.002 ? "hidden" : "visible";
        }

        if (veilRef.current) {
          const vIn = smoothstep(0.32, 0.46, p);
          const vOut = 1.0 - smoothstep(0.54, 0.68, p);
          veilRef.current.style.opacity = (vIn * vOut * 0.96).toFixed(3);
        }

        if (vis > 0.002) {
          const visStr = vis.toFixed(3);
          for (let i = 0; i < WIPE_CLOUDS.length; i++) {
            const cfg = WIPE_CLOUDS[i];
            const el = cloudRefs.current[i];
            if (!el) continue;

            let xVw;
            let scale;
            if (p <= 0.5) {
              xVw = cfg.outX + (cfg.coverX - cfg.outX) * enterT;
              scale = 0.88 + (cfg.scaleCover - 0.88) * enterT;
            } else {
              xVw = cfg.coverX + (cfg.outX - cfg.coverX) * partT;
              scale = cfg.scaleCover + 0.34 * partT;
            }

            el.style.opacity = visStr;
            el.style.transform = `translate3d(calc(${xVw.toFixed(2)}vw - 50%), -50%, 0) scale(${scale.toFixed(3)})`;
          }
        }
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [progressRef, reducedMotion]);

  if (reducedMotion) return null;

  return (
    <div
      ref={rootRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-30 overflow-hidden"
      style={{ visibility: "hidden" }}
    >
      <div
        ref={veilRef}
        className="absolute inset-0 opacity-0 will-change-[opacity]"
        style={{
          background:
            "radial-gradient(circle at 50% 50%, rgba(250,245,238,0.98) 0%, rgba(240,228,212,0.96) 60%, rgba(214,228,242,0.93) 100%)",
        }}
      />
      {WIPE_CLOUDS.map((cfg, idx) => (
        <img
          key={idx}
          ref={(el) => (cloudRefs.current[idx] = el)}
          src={cfg.src}
          alt=""
          decoding="async"
          className="absolute left-0 h-auto select-none will-change-[transform,opacity]"
          style={{
            top: cfg.top,
            width: cfg.width,
            opacity: 0,
            transform: `translate3d(calc(${cfg.outX}vw - 50%), -50%, 0) scale(0.88)`,
          }}
        />
      ))}
    </div>
  );
}
