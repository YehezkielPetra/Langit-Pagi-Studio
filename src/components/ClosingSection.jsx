import { useLayoutEffect, useRef, useState } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import FoldText from "./FoldText";
import { useReducedMotion } from "../hooks/useReducedMotion";

gsap.registerPlugin(ScrollTrigger);

const WORDMARK = "Langit Pagi";
const SOCIALS = [
  { label: "Instagram", href: "#closing" },
  { label: "Vimeo", href: "#closing" },
  { label: "YouTube", href: "#closing" },
  { label: "Behance", href: "#closing" },
];

export default function ClosingSection({ curtainRef }) {
  const reducedMotion = useReducedMotion();
  const footerRef = useRef(null);
  const farLayerRef = useRef(null);
  const midLayerRef = useRef(null);
  const nearLayerRef = useRef(null);
  const [submitted, setSubmitted] = useState(false);

  useLayoutEffect(() => {
    const footerEl = footerRef.current;
    if (reducedMotion || !footerEl) return;

    const triggerEl = curtainRef?.current || footerEl;
    const isCurtain = Boolean(curtainRef?.current);

    const ctx = gsap.context(() => {
      const revealTrigger = isCurtain
        ? {
            trigger: triggerEl,
            start: "bottom bottom",
            end: () => `+=${Math.max(140, Math.round(footerEl.offsetHeight * 0.55))}`,
            scrub: true,
            invalidateOnRefresh: true,
          }
        : {
            trigger: footerEl,
            start: "top 85%",
            end: "bottom bottom",
            scrub: true,
            invalidateOnRefresh: true,
          };

      // Portfolio-style scrubbed giant display wordmark: smooth symmetrical wave rise from yPercent 120 -> 0
      gsap.fromTo(
        ".ft-char",
        { yPercent: 120, opacity: 0 },
        {
          yPercent: 0,
          opacity: 1,
          duration: 0.35,
          ease: "power3.out",
          stagger: { each: 0.025, from: "center" },
          scrollTrigger: revealTrigger,
        }
      );

      // Gentle upward settle for the 2-column contact block as the curtain lifts
      gsap.fromTo(
        ".footer-reveal-item",
        { y: 36, opacity: 0.25 },
        {
          y: 0,
          opacity: 1,
          ease: "power2.out",
          stagger: 0.08,
          scrollTrigger: revealTrigger,
        }
      );

      // 3 Parallax Cloud Layers gliding at distinct speeds while the curtain reveals the footer
      const cloudTrigger = isCurtain
        ? {
            trigger: triggerEl,
            start: "bottom bottom",
            end: () => `+=${Math.max(260, footerEl.offsetHeight)}`,
            scrub: true,
            invalidateOnRefresh: true,
          }
        : {
            trigger: footerEl,
            start: "top bottom",
            end: "bottom top",
            scrub: true,
          };

      gsap.fromTo(farLayerRef.current, { y: 32 }, { y: -28, ease: "none", scrollTrigger: cloudTrigger });
      gsap.fromTo(midLayerRef.current, { y: 72 }, { y: -64, ease: "none", scrollTrigger: cloudTrigger });
      gsap.fromTo(nearLayerRef.current, { y: 120 }, { y: -96, ease: "none", scrollTrigger: cloudTrigger });
    }, footerRef);

    return () => ctx.revert();
  }, [curtainRef, reducedMotion]);

  const handleBackToTop = (e) => {
    e.preventDefault();
    window.scrollTo({ top: 0, behavior: reducedMotion ? "auto" : "smooth" });
  };

  return (
    <footer
      id="closing"
      ref={footerRef}
      className="sticky bottom-0 z-10 flex min-h-[min(92svh,760px)] w-full flex-col justify-between overflow-hidden bg-gradient-to-b from-[#132238] via-[#1c3558] to-[#264b78] text-[#f0e4d4]"
    >
      {/* 3 Parallax Cloud Layers moving at different speeds */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div ref={farLayerRef} className="absolute inset-0 will-change-transform">
          <img
            src="/clouds/cloud-2.png"
            alt=""
            className="absolute left-[8%] top-[6%] w-[32vw] opacity-20 mix-blend-screen"
          />
          <img
            src="/clouds/cloud-4.png"
            alt=""
            className="absolute right-[10%] top-[14%] w-[30vw] opacity-20 mix-blend-screen"
          />
        </div>

        <div ref={midLayerRef} className="absolute inset-0 will-change-transform">
          <img
            src="/clouds/cloud-1.png"
            alt=""
            className="absolute -left-[6%] top-[34%] w-[44vw] opacity-25 mix-blend-screen"
          />
          <img
            src="/clouds/cloud-3.png"
            alt=""
            className="absolute -right-[8%] top-[36%] w-[42vw] opacity-25 mix-blend-screen"
          />
        </div>

        <div ref={nearLayerRef} className="absolute inset-0 will-change-transform">
          <img
            src="/clouds/cloud-5.png"
            alt=""
            className="absolute -left-[10%] bottom-[2%] w-[54vw] opacity-22 mix-blend-screen"
          />
          <img
            src="/clouds/cloud-5.png"
            alt=""
            className="absolute -right-[10%] bottom-[-2%] w-[50vw] opacity-20 mix-blend-screen"
          />
        </div>
      </div>

      {/* Main Content Wrapper matching Portfolio 2-column grid + Giant Scrubbed Wordmark + Metadata Bar */}
      <div className="relative z-20 mx-auto flex w-full max-w-6xl flex-1 flex-col justify-between px-6 pb-7 pt-14 md:px-12 md:pt-16">
        {/* Top 2-Column Contact Grid */}
        <div className="grid grid-cols-1 items-start gap-10 md:grid-cols-[1fr_minmax(0,460px)] md:gap-12">
          {/* Left Column: Eyebrow, Headline, Primary CTAs, Social Pills */}
          <div className="footer-reveal-item flex flex-col items-start text-left">
            <span className="mb-3 font-mono text-[11px] uppercase tracking-[0.24em] text-[#93c5fd]">
              SC 06 · CONTACT
            </span>

            <h2 className="font-serif text-[#f0e4d4]">
              <FoldText
                text={"Got an idea? Let’s\nbuild it together."}
                foldStyle="paper"
                splitBy="char"
                hinge="top"
                trigger="scroll"
                foldAngle={92}
                duration={0.65}
                stagger={0.032}
                hoverRefold={true}
                fontSize="clamp(2.2rem, 4.4vw, 3.6rem)"
                fontWeight={700}
                className="font-serif"
                style={{ lineHeight: 1.02, letterSpacing: "-0.02em" }}
              />
            </h2>

            <p className="mt-4 max-w-md text-sm leading-relaxed text-[#f0e4d4]/75">
              Tell us about your film, interactive brand site, or animated story—our morning desk in Jakarta is open.
            </p>

            {/* Primary CTA Buttons */}
            <div className="mt-6 flex flex-wrap items-center gap-3">
              <a
                href="mailto:hello@langitpagi.studio"
                className="inline-flex items-center justify-center rounded-full bg-[#e8843c] px-5 py-2.5 font-mono text-[11px] font-medium uppercase tracking-[0.16em] text-[#f0e4d4] transition-all duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] hover:opacity-92 active:scale-[0.98]"
              >
                Send email
              </a>
              <a
                href="#projects"
                onClick={handleBackToTop}
                className="inline-flex items-center justify-center rounded-full border border-[#93c5fd]/25 bg-[#0f1c30]/75 px-5 py-2.5 font-mono text-[11px] uppercase tracking-[0.16em] text-[#f0e4d4]/90 transition-all duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] hover:border-[#60a5fa] hover:bg-[#1e2f4a] active:scale-[0.98]"
              >
                Watch Reel
              </a>
            </div>

            {/* Social Pill Row */}
            <div className="mt-5 flex flex-wrap items-center gap-2">
              {SOCIALS.map((s) => (
                <a
                  key={s.label}
                  href={s.href}
                  className="rounded-full border border-[#f0e4d4]/15 bg-[#0f1c30]/65 px-3.5 py-1.5 font-mono text-[10px] uppercase tracking-[0.16em] text-[#f0e4d4]/80 transition-all duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] hover:border-[#60a5fa] hover:bg-[#1e2f4a] hover:text-[#f0e4d4]"
                >
                  {s.label}
                </a>
              ))}
            </div>
          </div>

          {/* Right Column: Dark Frosted Contact Form Card */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setSubmitted(true);
              e.currentTarget.reset();
            }}
            className="footer-reveal-item flex w-full flex-col gap-3 rounded-[20px] border border-[#93c5fd]/20 bg-[#0d192b]/82 p-5 shadow-[0_24px_60px_rgba(6,12,24,0.38)] backdrop-blur-md"
          >
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <input
                type="text"
                required
                placeholder="Name"
                className="w-full rounded-xl border border-[#f0e4d4]/15 bg-[#14233a]/85 px-3.5 py-2.5 text-sm text-[#f0e4d4] placeholder:text-[#f0e4d4]/45 transition-colors duration-150 hover:border-[#60a5fa]/45 focus:border-[#e8843c] focus:outline-none"
              />
              <input
                type="email"
                required
                placeholder="Email"
                className="w-full rounded-xl border border-[#f0e4d4]/15 bg-[#14233a]/85 px-3.5 py-2.5 text-sm text-[#f0e4d4] placeholder:text-[#f0e4d4]/45 transition-colors duration-150 hover:border-[#60a5fa]/45 focus:border-[#e8843c] focus:outline-none"
              />
            </div>
            <textarea
              rows={3}
              required
              placeholder="Project details or message"
              className="w-full resize-none rounded-xl border border-[#f0e4d4]/15 bg-[#14233a]/85 px-3.5 py-2.5 text-sm text-[#f0e4d4] placeholder:text-[#f0e4d4]/45 transition-colors duration-150 hover:border-[#60a5fa]/45 focus:border-[#e8843c] focus:outline-none"
            />
            <button
              type="submit"
              className="mt-1 inline-flex items-center justify-center rounded-full bg-[#e8843c] px-6 py-2.5 font-mono text-[11px] font-medium uppercase tracking-[0.18em] text-[#f0e4d4] transition-all duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] hover:opacity-92 active:scale-[0.98]"
            >
              Send message
            </button>
            {submitted && (
              <p role="status" className="font-mono text-[11px] text-[#93c5fd]">
                Message received — Studio Langit Pagi will reply at sunrise.
              </p>
            )}
          </form>
        </div>

        {/* Giant Scrubbed Display Wordmark (Portfolio signature reveal) */}
        <div
          aria-hidden="true"
          className="footer-wordmark mt-6 select-none overflow-hidden pb-5 pt-2 text-center font-serif font-bold leading-[0.96] tracking-[-0.04em] text-[#f0e4d4]/92"
          style={{ fontSize: "clamp(3.2rem, 12.2vw, 10.5rem)" }}
        >
          {Array.from(WORDMARK).map((ch, idx) => (
            <span
              key={idx}
              className="ft-char inline-block will-change-[transform,opacity]"
            >
              {ch === " " ? "\u00A0" : ch}
            </span>
          ))}
        </div>

        {/* Bottom Metadata Bar */}
        <div className="mt-4 flex flex-col items-center justify-between gap-3 border-t border-[#f0e4d4]/15 pt-5 font-mono text-[11px] uppercase tracking-[0.16em] text-[#f0e4d4]/60 md:flex-row">
          <span>© 2026 Studio Langit Pagi · Jakarta · 24 FPS</span>
          <a
            href="#hero"
            onClick={handleBackToTop}
            className="text-[#f0e4d4]/75 transition-colors duration-150 hover:text-[#f0e4d4]"
          >
            Home ↑
          </a>
        </div>
      </div>
    </footer>
  );
}
