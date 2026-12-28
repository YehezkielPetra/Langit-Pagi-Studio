import { useRef } from "react";
import FrameSequenceCanvas from "./FrameSequenceCanvas";
import FoldText from "./FoldText";

/**
 * Stage 6: Scroll-scrubbed Blender 5.3 EEVEE camera fly-through sequence (72 frames, sub-frame blended)
 * with all 8 Blender techniques.
 */
export default function WindowSection({ progressRef: externalProgressRef }) {
  const localProgressRef = useRef(0);
  const progressRef = externalProgressRef || localProgressRef;

  return (
    <section
      id="window-studio"
      className="relative h-screen w-full overflow-hidden bg-[#f0e4d4]"
    >
      <div className="absolute inset-0">
        <FrameSequenceCanvas
          basePath="/media/window-seq"
          frameCount={72}
          fallbackFrame={28}
          priorityFrames={[1, 18, 36, 54, 72]}
          progressRef={progressRef}
          alt="Blender-rendered camera flying through studio window and workspace"
        />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#1d2838]/65 via-transparent to-[#1d2838]/30" />
      </div>

      <div className="pointer-events-none relative z-20 flex h-full flex-col justify-between px-6 py-10 md:px-12 md:py-12">
        <div className="flex items-center justify-between font-mono text-[11px] uppercase tracking-[0.2em] text-[#f0e4d4] drop-shadow-[0_1px_10px_rgba(20,24,34,0.7)]">
          <span>SC 04 · THE STUDIO WINDOW</span>
          <span>BLENDER EEVEE · 72-FRAME FLY-THROUGH</span>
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
