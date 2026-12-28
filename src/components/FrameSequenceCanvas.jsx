import { useEffect, useRef } from "react";
import { useReducedMotion } from "../hooks/useReducedMotion";

const sequenceCaches = new Map();

function ensureSequencePreload(basePath, frameCount, priorityFrames) {
  if (typeof window === "undefined") return [];
  let entry = sequenceCaches.get(basePath);
  if (entry) return entry.frames;

  const frames = new Array(frameCount).fill(null);
  entry = { frames };
  sequenceCaches.set(basePath, entry);

  const priority = priorityFrames || [1, Math.round(frameCount * 0.35), Math.round(frameCount * 0.7), frameCount];
  const order = [
    ...priority,
    ...Array.from({ length: frameCount }, (_, i) => i + 1).filter((n) => !priority.includes(n)),
  ];

  order.forEach((frameNum) => {
    const img = new Image();
    img.decoding = "async";
    img.src = `${basePath}/frame_${String(frameNum).padStart(3, "0")}.jpg`;
    img.onload = () => {
      frames[frameNum - 1] = img;
    };
  });

  return frames;
}

function getNearestLoadedFrame(frames, targetIdx) {
  if (frames[targetIdx]) return frames[targetIdx];
  const len = frames.length;
  for (let d = 1; d < len; d++) {
    if (targetIdx - d >= 0 && frames[targetIdx - d]) return frames[targetIdx - d];
    if (targetIdx + d < len && frames[targetIdx + d]) return frames[targetIdx + d];
  }
  return null;
}

/**
 * Reusable scroll-scrubbed Blender EEVEE frame sequence player.
 * Progressively preloads keyframes first, cover-fits any viewport aspect ratio,
 * and falls back to a static still when prefers-reduced-motion is enabled.
 */
export default function FrameSequenceCanvas({
  basePath,
  frameCount = 36,
  progressRef,
  fallbackFrame = 12,
  priorityFrames,
  alt = "Blender-rendered animated sequence",
  className = "block h-full w-full",
}) {
  const reducedMotion = useReducedMotion();
  const canvasRef = useRef(null);

  useEffect(() => {
    const frames = ensureSequencePreload(basePath, frameCount, priorityFrames);
    if (reducedMotion) return;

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
      const frameIdx = Math.min(frameCount - 1, Math.round(p * (frameCount - 1)));
      const img = getNearestLoadedFrame(frames, frameIdx);

      if (img && (img !== lastDrawnImg || w !== lastW || h !== lastH)) {
        lastDrawnImg = img;
        lastW = w;
        lastH = h;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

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

      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
    };
  }, [basePath, frameCount, progressRef, priorityFrames, reducedMotion]);

  if (reducedMotion) {
    return (
      <img
        src={`${basePath}/frame_${String(fallbackFrame).padStart(3, "0")}.jpg`}
        alt={alt}
        className="h-full w-full object-cover"
      />
    );
  }

  return <canvas ref={canvasRef} aria-label={alt} className={className} />;
}
