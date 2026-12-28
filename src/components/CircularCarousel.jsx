import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
} from "react";

/**
 * 3D Cylinder CircularCarousel (React Bits style) modified with
 * forwardRef + useImperativeHandle exposing setAngle(deg) for GSAP ScrollTrigger.
 */
const CircularCarousel = forwardRef(function CircularCarousel(
  {
    items = [],
    preset = "cylinder",
    intro = "none",
    autoplay = "off",
    draggable = false,
    snap = false,
    focusOnClick = false,
    aspectRatio = 0.75,
    fadeColor = "#f0e4d4",
    className = "",
    style = {},
  },
  ref
) {
  const containerRef = useRef(null);
  const ringRef = useRef(null);
  const stateRef = useRef({
    angle: 0,
    target: null,
    velocity: 0,
  });
  const wakeRef = useRef(() => {});

  // Expose setAngle(deg) exactly as specified
  useImperativeHandle(
    ref,
    () => ({
      setAngle(deg) {
        stateRef.current.angle = deg;
        stateRef.current.target = null;
        stateRef.current.velocity = 0;
        wakeRef.current();
      },
    }),
    []
  );

  useEffect(() => {
    let rafId = 0;
    let awake = false;
    let cachedRadius = 420;
    let cachedCount = Math.max(3, items.length);

    // Measure card dimensions & cylinder radius ONLY on mount/resize (zero layout thrashing per frame!)
    const measureLayout = () => {
      const ring = ringRef.current;
      const box = containerRef.current;
      if (!ring || !box) return;
      const cardH = Math.max(116, box.clientHeight * 0.78);
      const cardW = cardH * aspectRatio;
      cachedCount = Math.max(3, items.length);
      cachedRadius = Math.max(
        cardW * 2.35,
        (cardW * 2.15) / (2 * Math.tan(Math.PI / cachedCount))
      );

      const children = ring.children;
      const stepDeg = 360 / cachedCount;
      for (let i = 0; i < children.length; i++) {
        const el = children[i];
        const itemDeg = i * stepDeg;
        el.style.width = `${cardW.toFixed(1)}px`;
        el.style.height = `${cardH.toFixed(1)}px`;
        el.style.marginLeft = `${(-cardW * 0.5).toFixed(1)}px`;
        el.style.marginTop = `${(-cardH * 0.5).toFixed(1)}px`;
        el.style.transform = `rotateY(${itemDeg}deg) translateZ(${cachedRadius.toFixed(1)}px)`;
      }
      applyAngle();
    };

    // Per-frame update: pure GPU transform on ring + opacity on cards (zero layout reads/writes!)
    const applyAngle = () => {
      const ring = ringRef.current;
      if (!ring) return;
      const curAngle = stateRef.current.angle;
      ring.style.transform = `translateZ(${(-cachedRadius * 0.82).toFixed(1)}px) rotateY(${curAngle.toFixed(2)}deg)`;

      const children = ring.children;
      const stepDeg = 360 / cachedCount;
      for (let i = 0; i < children.length; i++) {
        const itemDeg = i * stepDeg;
        const rad = ((itemDeg + curAngle) * Math.PI) / 180;
        const depthT = (Math.cos(rad) + 1) * 0.5;
        children[i].style.opacity = (0.34 + depthT * 0.66).toFixed(3);
      }
    };

    const tick = () => {
      awake = false;
      const st = stateRef.current;
      if (st.target !== null) {
        st.angle += (st.target - st.angle) * 0.12;
        if (Math.abs(st.target - st.angle) < 0.01) {
          st.angle = st.target;
          st.target = null;
        } else {
          awake = true;
        }
      } else if (Math.abs(st.velocity) > 0.001) {
        st.angle += st.velocity;
        st.velocity *= 0.92;
        awake = true;
      }

      applyAngle();
      if (awake) {
        rafId = requestAnimationFrame(tick);
      }
    };

    wakeRef.current = () => {
      if (!awake) {
        awake = true;
        rafId = requestAnimationFrame(tick);
      }
    };

    measureLayout();
    window.addEventListener("resize", measureLayout, { passive: true });
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener("resize", measureLayout);
    };
  }, [items.length, aspectRatio]);

  return (
    <div
      ref={containerRef}
      data-preset={preset}
      className={`relative w-full overflow-hidden select-none ${className}`}
      style={{
        perspective: "1300px",
        ...style,
      }}
    >
      {/* 3D Cylinder Ring */}
      <div
        ref={ringRef}
        className="absolute left-1/2 top-1/2 h-0 w-0 will-change-transform"
        style={{ transformStyle: "preserve-3d" }}
      >
        {items.map((item, idx) => (
          <div
            key={item.id ?? idx}
            className="absolute left-1/2 top-1/2 overflow-hidden rounded-[3px] border border-[#1d2838]/10 bg-[#f7efe4] shadow-[0_12px_28px_rgba(29,40,56,0.14)]"
            style={{ backfaceVisibility: "visible" }}
          >
            {item.render ? (
              item.render()
            ) : (
              <img
                src={item.image}
                alt={item.title || ""}
                className="h-full w-full object-cover"
              />
            )}
          </div>
        ))}
      </div>

      {/* Soft side fades blending into #f0e4d4 cream background */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 left-0 w-24 md:w-44"
        style={{
          background: `linear-gradient(90deg, ${fadeColor} 0%, transparent 100%)`,
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 right-0 w-24 md:w-44"
        style={{
          background: `linear-gradient(270deg, ${fadeColor} 0%, transparent 100%)`,
        }}
      />
    </div>
  );
});

export default CircularCarousel;
