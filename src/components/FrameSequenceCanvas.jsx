import { useEffect, useRef } from "react";
import { useReducedMotion } from "../hooks/useReducedMotion";

const sequenceCaches = new Map();

function ensureSequencePreload(basePath, frameCount, priorityFrames) {
  if (typeof window === "undefined") return [];
  let entry = sequenceCaches.get(basePath);
  if (entry && entry.frames.length === frameCount) return entry.frames;

  const frames = new Array(frameCount).fill(null);
  entry = { frames };
  sequenceCaches.set(basePath, entry);

  const priority =
    priorityFrames || [
      1,
      Math.round(frameCount * 0.25),
      Math.round(frameCount * 0.5),
      Math.round(frameCount * 0.75),
      frameCount,
    ];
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

function drawCover(ctx, img, w, h) {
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

/**
 * Reusable scroll-scrubbed Blender EEVEE frame sequence player.
 * Uses smooth sub-frame alpha crossfading + dirty-checking + capped DPR for silky 60 FPS scrubbing.
 */
export default function FrameSequenceCanvas({
  basePath,
  frameCount = 72,
  progressRef,
  fallbackFrame = 24,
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
    const ctx = canvas?.getContext("2d", { alpha: false });
    if (!canvas || !ctx) return;

    let disposed = false;
    let rafId = 0;
    let lastP = -1;
    let lastImg0 = null;
    let lastImg1 = null;
    let viewW = canvas.clientWidth || window.innerWidth;
    let viewH = canvas.clientHeight || window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, window.innerWidth < 768 ? 1.15 : 1.5);

    const resize = () => {
      viewW = canvas.clientWidth || window.innerWidth;
      viewH = canvas.clientHeight || window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, window.innerWidth < 768 ? 1.15 : 1.5);
      const tw = Math.round(viewW * dpr);
      const th = Math.round(viewH * dpr);
      if (canvas.width !== tw || canvas.height !== th) {
        canvas.width = tw;
        canvas.height = th;
        lastP = -1;
      }
    };

    resize();
    window.addEventListener("resize", resize, { passive: true });

    const draw = () => {
      if (disposed) return;

      const p = Math.max(0, Math.min(1, progressRef?.current ?? 0));
      const fPos = p * (frameCount - 1);
      const idx0 = Math.floor(fPos);
      const idx1 = Math.min(frameCount - 1, idx0 + 1);
      const blend = fPos - idx0;

      const img0 = getNearestLoadedFrame(frames, idx0);
      const img1 = blend > 0.02 ? getNearestLoadedFrame(frames, idx1) : null;

      if (
        img0 &&
        (Math.abs(p - lastP) > 0.00025 || img0 !== lastImg0 || img1 !== lastImg1)
      ) {
        lastP = p;
        lastImg0 = img0;
        lastImg1 = img1;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.globalAlpha = 1;
        drawCover(ctx, img0, viewW, viewH);

        if (img1 && img1 !== img0 && blend > 0.02) {
          ctx.globalAlpha = blend;
          drawCover(ctx, img1, viewW, viewH);
          ctx.globalAlpha = 1;
        }
      }

      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      window.removeEventListener("resize", resize);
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
