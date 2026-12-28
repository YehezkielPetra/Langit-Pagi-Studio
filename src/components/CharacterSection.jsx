import { useRef } from "react";
import FrameSequenceCanvas from "./FrameSequenceCanvas";
import FoldText from "./FoldText";

export default function CharacterSection({ progressRef }) {
  const localRef = useRef(0);
  const activeProgressRef = progressRef || localRef;

  return (
    <section
      id="character"
      className="relative h-screen w-full overflow-hidden bg-[#4f8bc2]"
    >
      {/* Original Miku surrounded by buildings & stylized trees, rendered in Blender EEVEE */}
      <div className="absolute inset-0">
        <FrameSequenceCanvas
          basePath="/media/character-seq"
          frameCount={72}
          fallbackFrame={64}
          priorityFrames={[1, 18, 36, 54, 72]}
          progressRef={activeProgressRef}
          alt="Blender-rendered 180 degree orbit around Miku gazing at the morning sky"
        />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#1d2838]/35 via-transparent to-[#1d2838]/20" />
      </div>

      <div className="pointer-events-none relative z-20 flex h-full flex-col justify-between px-6 py-10 md:px-12 md:py-12">
        <div className="flex items-center justify-between font-mono text-[11px] uppercase tracking-[0.2em] text-[#f0e4d4]/90">
          <span>SC 03 · CHARACTER ORBIT</span>
          <span>BLENDER EEVEE · 180° SKY GAZE</span>
        </div>

        <div className="pointer-events-auto max-w-md pb-8">
          <div className="mb-2 font-mono text-[11px] uppercase tracking-[0.22em] text-[#e8843c]">
            Gazing at Langit Pagi
          </div>
          <h2 className="font-serif text-[#f0e4d4] drop-shadow-[0_3px_20px_rgba(29,40,56,0.55)]">
            <FoldText
              text={"Hair caught in the\nmorning wind."}
              foldStyle="paper"
              splitBy="char"
              hinge="top"
              trigger="mount"
              foldAngle={92}
              duration={0.65}
              stagger={0.036}
              hoverRefold={true}
              fontSize="clamp(2.4rem, 4.8vw, 4rem)"
              fontWeight={700}
              className="font-serif"
              style={{ lineHeight: 1.02, letterSpacing: "-0.02em" }}
            />
          </h2>
          <div className="mt-4 text-[#f0e4d4]/90">
            <FoldText
              text="Scroll to orbit from behind her to the front as she looks up into the open tropical sky."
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
              className="font-sans drop-shadow-[0_2px_12px_rgba(29,40,56,0.55)]"
              style={{ lineHeight: 1.6, letterSpacing: "-0.01em" }}
            />
          </div>
        </div>
      </div>
    </section>
  );
}
