import { useEffect, useRef } from "react";
import FoldText from "./FoldText";
import { useReducedMotion } from "../hooks/useReducedMotion";

const FRAME_COUNT = 36;

// Progressive preload cache so revisiting SC 04 or scrubbing backward is instant
const frameCache = new Array(FRAME_COUNT).fill(null);
let preloadStarted = false;

function preloadWindowFrames() {
  if (preloadStarted || typeof window === "undefined") return;
  preloadStarted = true;
  // Load keyframes first (1, 12, 22, 30, 36) for immediate display, then fill in the rest
  const priority = [1, 12, 22, 30, 36];
  const order = [
    ...priority,
    ...Array.from({ length: FRAME_COUNT }, (_, i) => i + 1).filter((n) => !priority.includes(n)),
  ];
  order.forEach((frameNum) => {
    const img = new Image();
    img.decoding = "async";
    img.src = `/media/window-seq/frame_${String(frameNum).padStart(3, "0")}.jpg`;
    img.onload = () => {
      frameCache[frameNum - 1] = img;
    };
  });
}

function getNearestLoadedFrame(targetIdx) {
  if (frameCache[targetIdx]) return frameCache[targetIdx];
  for (let d = 1; d < FRAME_COUNT; d++) {
    if (targetIdx - d >= 0 && frameCache[targetIdx - d]) return frameCache[targetIdx - d];
    if (targetIdx + d < FRAME_COUNT && frameCache[targetIdx + d]) return frameCache[targetIdx + d];
  }
  return null;
}

/**
 * Stage 6: Scroll-scrubbed Blender 5.3 EEVEE camera fly-through sequence
 * (procedural noise, soft box key light, bump mapping, Geometry Nodes instance scattering,
 * roughness variation, practical lights, 3D volumetric clouds, and compositor bloom + color grade).
 */
export default function WindowSection({ progressRef: externalProgressRef }) {
  const reducedMotion = useReducedMotion();
  const canvasRef = useRef(null);
  const localProgressRef = useRef(reducedMotion ? 0.45 : 0);
  const progressRef = externalProgressRef || localProgressRef;

  useEffect(() => {
    preloadWindowFrames();
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    let disposed = false;
    let rafId = 0;
    let lastDrawnImg = null;
    let lastW = 0;
    let lastH = 0;

    const draw = () => {
      if (disposed) return;
      const dpr = Math.min(window.devicePixelRatio || 1, window.innerWidth < 768 ? 1.25 : 2);
      const w = canvas.clientWidth || window.innerWidth;
      const h = canvas.clientHeight || window.innerHeight;
      const tw = Math.round(w * dpr);
      const th = Math.round(h * dpr);

      if (canvas.width !== tw || canvas.height !== th) {
        canvas.width = tw;
        canvas.height = th;
        lastDrawnImg = null;
      }

      const p = Math.max(0, Math.min(1, progressRef?.current ?? 0));
      const frameIdx = Math.min(FRAME_COUNT - 1, Math.round(p * (FRAME_COUNT - 1)));
      const img = getNearestLoadedFrame(frameIdx);

      if (img && (img !== lastDrawnImg || w !== lastW || h !== lastH)) {
        lastDrawnImg = img;
        lastW = w;
        lastH = h;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

        // Cover-fit 16:9 Blender render cleanly to any viewport aspect ratio
        const imgAspect = img.naturalWidth / Math.max(1, img.naturalHeight);
        const viewAspect = w / Math.max(1, h);
        let drawW = w;
        let drawH = h;
        let dx = 0;
        let dy = 0;
        if (viewAspect > imgAspect) {
          drawH = w / imgAspect;
          dy = (h - drawH) * 0.5;
        } else {
          drawW = h * imgAspect;
          dx = (w - drawW) * 0.5;
        }
        ctx.drawImage(img, dx, dy, drawW, drawH);
      }

      if (!reducedMotion) {
        rafId = requestAnimationFrame(draw);
      }
    };

    rafId = requestAnimationFrame(draw);
    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
    };
  }, [progressRef, reducedMotion]);

  return (
    <section
      id="window-studio"
      className="relative h-screen w-full overflow-hidden bg-[#f0e4d4]"
    >
      <div className="absolute inset-0">
        {reducedMotion ? (
          <img
            src="/media/window-seq/frame_014.jpg"
            alt="Studio Langit Pagi interior workspace rendered in Blender"
            className="h-full w-full object-cover"
          />
        ) : (
          <canvas
            ref={canvasRef}
            aria-label="Blender-rendered camera flying through studio window and workspace"
            className="block h-full w-full"
          />
        )}
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#1d2838]/65 via-transparent to-[#1d2838]/30" />
      </div>

      <div className="pointer-events-none relative z-20 flex h-full flex-col justify-between px-6 py-10 md:px-12 md:py-12">
        <div className="flex items-center justify-between font-mono text-[11px] uppercase tracking-[0.2em] text-[#f0e4d4] drop-shadow-[0_1px_10px_rgba(20,24,34,0.7)]">
          <span>SC 04 · THE STUDIO WINDOW</span>
          <span>BLENDER EEVEE · 36-FRAME FLY-THROUGH</span>
        </div>

        <div className="pointer-events-auto flex flex-col justify-between gap-6 pb-6 md:flex-row md:items-end">
          <div className="max-w-lg">
            <div className="mb-2 font-mono text-[11px] uppercase tracking-[0.22em] text-[#e8843c] drop-shadow-[0_1px_8px_rgba(20,24,34,0.7)]">
              Inside Langit Pagi
            </div>
            <h2 className="font-serif text-[#f0e4d4] drop-shadow-[0_3px_22px_rgba(20,24,34,0.78)]">
              <FoldText
                text={"Through the glass,\ninto the craft."}
                foldStyle="paper"
                splitBy="char"
                hinge="top"
                trigger="mount"
                foldAngle={92}
                duration={0.65}
                stagger={0.036}
                hoverRefold={true}
                fontSize="clamp(2.3rem, 4.6vw, 3.8rem)"
                fontWeight={700}
                className="font-serif"
                style={{ lineHeight: 1.02, letterSpacing: "-0.02em" }}
              />
            </h2>
            <div className="mt-3 text-[#f0e4d4]/95">
              <FoldText
                text="Every morning begins at the drafting table—warm lightboxes glowing beneath graphite sketches while the city breathes outside."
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
                className="font-sans drop-shadow-[0_2px_12px_rgba(20,24,34,0.75)]"
                style={{ lineHeight: 1.6, letterSpacing: "-0.01em" }}
              />
            </div>
          </div>

          <div className="max-w-xs text-left md:text-right text-[#f0e4d4]/90">
            <FoldText
              text="Scroll forward to glide past the brass desk lamp and back out into the morning clouds."
              foldStyle="paper"
              splitBy="word"
              hinge="top"
              trigger="mount"
              foldAngle={92}
              duration={0.65}
              stagger={0.04}
              hoverRefold={true}
              fontSize="13px"
              fontWeight={500}
              className="font-mono drop-shadow-[0_2px_10px_rgba(20,24,34,0.75)]"
              style={{ lineHeight: 1.65, letterSpacing: "0.02em" }}
            />
          </div>
        </div>
      </div>
    </section>
  );
}
