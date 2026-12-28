import { useEffect, useRef, useState } from "react";
import gsap from "gsap";
import { useReducedMotion } from "../hooks/useReducedMotion";

const ASCII_RAMP = " .:-=+*#%@";

export default function AsciiLoader({ onComplete }) {
  const reducedMotion = useReducedMotion();
  const overlayRef = useRef(null);
  const cardRef = useRef(null);
  const canvasRef = useRef(null);
  const captionRef = useRef(null);
  const [percent, setPercent] = useState(0);
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (reducedMotion) {
      setPercent(100);
      const t = setTimeout(() => {
        setDone(true);
        onComplete?.();
      }, 280);
      return () => clearTimeout(t);
    }

    let cancelled = false;
    let rafId = 0;
    let tl = null;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    const img = new Image();
    img.src = "/media/hero-cloud.png";

    const state = { progress: 0 };
    // High-res offscreen luminance sample of the cloud image so ASCII stays crisp as card expands
    const sampleCols = 96;
    const sampleRows = 54;
    let lumGrid = null;

    const sampleImage = () => {
      const off = document.createElement("canvas");
      off.width = sampleCols;
      off.height = sampleRows;
      const octx = off.getContext("2d", { willReadFrequently: true });
      octx.drawImage(img, 0, 0, sampleCols, sampleRows);
      const data = octx.getImageData(0, 0, sampleCols, sampleRows).data;
      const grid = new Float32Array(sampleCols * sampleRows);
      for (let i = 0; i < grid.length; i++) {
        const p = i * 4;
        grid[i] = (0.299 * data[p] + 0.587 * data[p + 1] + 0.114 * data[p + 2]) / 255;
      }
      lumGrid = grid;
    };

    const drawAscii = (timeMs) => {
      if (cancelled || !lumGrid || !cardRef.current) return;

      const rect = cardRef.current.getBoundingClientRect();
      const w = Math.max(1, rect.width);
      const h = Math.max(1, rect.height);
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const targetW = Math.round(w * dpr);
      const targetH = Math.round(h * dpr);

      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = "#f5ece0";
      ctx.fillRect(0, 0, w, h);

      // Adapt character grid cleanly to current card size as it expands from small card -> full screen
      const cellW = w < 520 ? 6.5 : 10.5;
      const cellH = w < 520 ? 9.5 : 14.5;
      const cols = Math.max(24, Math.floor(w / cellW));
      const rows = Math.max(14, Math.floor(h / cellH));
      const stepX = w / cols;
      const stepY = h / rows;

      ctx.font = `500 ${Math.max(8, Math.round(stepY - 1.5))}px "IBM Plex Mono", monospace`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";

      const t = timeMs * 0.0018;
      const reveal = Math.min(1, state.progress / 100);

      for (let r = 0; r < rows; r++) {
        const sy = Math.min(sampleRows - 1, Math.floor((r / rows) * sampleRows));
        const cy = (r + 0.5) * stepY;
        for (let c = 0; c < cols; c++) {
          const sx = Math.min(sampleCols - 1, Math.floor((c / cols) * sampleCols));
          const baseLum = lumGrid[sy * sampleCols + sx];
          const wave = Math.sin(t + c * 0.16 + r * 0.12) * 0.045;
          // Higher brightness = denser character so the cloud form reads clearly in blue on cream
          const lum = Math.max(0, Math.min(1, baseLum + wave)) * (0.28 + 0.72 * reveal);
          const rampIdx = Math.min(
            ASCII_RAMP.length - 1,
            Math.max(0, Math.floor(lum * (ASCII_RAMP.length - 1)))
          );
          const ch = ASCII_RAMP[rampIdx];
          if (ch === " ") continue;

          const alpha = 0.42 + lum * 0.58;
          ctx.fillStyle =
            lum > 0.68
              ? `rgba(28, 72, 126, ${alpha.toFixed(2)})`
              : `rgba(74, 134, 192, ${alpha.toFixed(2)})`;
          ctx.fillText(ch, (c + 0.5) * stepX, cy);
        }
      }

      rafId = requestAnimationFrame(drawAscii);
    };

    const startSequence = () => {
      if (cancelled) return;
      sampleImage();
      rafId = requestAnimationFrame(drawAscii);

      const card = cardRef.current;
      const caption = captionRef.current;
      const overlay = overlayRef.current;

      tl = gsap.timeline({
        onComplete: () => {
          if (!cancelled) {
            setDone(true);
            onComplete?.();
          }
        },
      });

      // 1. Small centered ASCII card entrance + loading percentage 0 -> 100%
      tl.fromTo(
        card,
        { opacity: 0, scale: 0.92, y: 12 },
        { opacity: 1, scale: 1, y: 0, duration: 0.45, ease: "power2.out" },
        0
      );

      tl.to(
        state,
        {
          progress: 100,
          duration: 1.5,
          ease: "power2.inOut",
          onUpdate: () => {
            if (!cancelled) setPercent(Math.round(state.progress));
          },
        },
        0.1
      );

      // 2. Fade out caption beneath the card at 100%
      tl.to(
        caption,
        {
          opacity: 0,
          y: 8,
          duration: 0.25,
          ease: "power2.out",
        },
        "+=0.14"
      );

      // 3. Expand the small ASCII card smoothly to fill the entire viewport (100vw x 100vh)
      tl.to(
        card,
        {
          width: "100vw",
          height: "100vh",
          borderRadius: 0,
          borderColor: "rgba(36, 79, 130, 0)",
          boxShadow: "0 0 0 rgba(29, 40, 56, 0)",
          duration: 0.9,
          ease: "power3.inOut",
        },
        "<0.05"
      );

      // 4. Crossfade smoothly from the full-screen ASCII cloud into the looping Hero sky
      tl.to(
        overlay,
        {
          opacity: 0,
          duration: 0.55,
          ease: "power2.inOut",
        },
        "-=0.22"
      );
    };

    img.onload = startSequence;
    img.onerror = startSequence;

    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
      tl?.kill();
    };
  }, [onComplete, reducedMotion]);

  if (done) return null;

  return (
    <div
      ref={overlayRef}
      aria-label="Loading Studio Langit Pagi"
      className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#f0e4d4]"
    >
      {/* Small centered ASCII card that expands smoothly to full screen at 100% */}
      <div
        ref={cardRef}
        className="relative overflow-hidden rounded-xl border border-[#244f82]/25 bg-[#f5ece0] shadow-[0_22px_60px_rgba(36,79,130,0.14)] will-change-[width,height,transform]"
        style={{
          width: "min(400px, 82vw)",
          height: "min(250px, 52vw)",
        }}
      >
        <canvas ref={canvasRef} className="block h-full w-full" />
      </div>

      {/* Monospace loading percentage & studio label below the small card */}
      <div
        ref={captionRef}
        className="pointer-events-none absolute bottom-[max(12vh,44px)] flex flex-col items-center gap-2.5 px-6"
      >
        <div className="flex items-center gap-3 font-mono text-[11px] uppercase tracking-[0.22em] text-[#244f82]">
          <span>Studio Langit Pagi</span>
          <span className="text-[#e8843c]">•</span>
          <span className="tabular-nums font-medium">
            {String(percent).padStart(3, "0")}%
          </span>
        </div>
        <div className="h-[2px] w-44 overflow-hidden bg-[#244f82]/15">
          <div
            className="h-full bg-[#e8843c] transition-[width] duration-75"
            style={{ width: `${percent}%` }}
          />
        </div>
      </div>
    </div>
  );
}
