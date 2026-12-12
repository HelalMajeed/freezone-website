import { Fragment, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { m, useInView, useMotionValue, useSpring } from "framer-motion";
import styles from "./Showcase.module.css";

import { ZMark } from "./ZMark";

export { ZMark };

/** An upright phone or tablet (the same switch as the stylesheet's "upright video" rules). */
export const PHONE = "(max-width: 880px) and (max-aspect-ratio: 4/5)";

/** True on an upright phone or tablet. */
export function usePhone(): boolean {
  const [phone, setPhone] = useState(() => typeof window !== "undefined" && window.matchMedia(PHONE).matches);
  useEffect(() => {
    const mq = window.matchMedia(PHONE);
    const on = () => setPhone(mq.matches);
    on();
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  return phone;
}

/** True when the page reads right to left (Arabic). Read at call time, in handlers and effects. */
export function isRtl(): boolean {
  return typeof document !== "undefined" && document.documentElement.dir === "rtl";
}

/**
 * An endless band: its children pass by at a steady speed. The children are
 * rendered twice, side by side, and the pair slides by one copy's width, so the
 * loop has no seam (each copy carries its own trailing gap — see .marqueeCopy).
 * The slide is a plain CSS animation, run by the graphics chip without the page's
 * code (it used to be stepped from script every frame, eight bands at once); its
 * length comes from the copy's measured width, so `speed` (px per second,
 * negative runs the other way) holds at any size. It rests under the pointer and,
 * like everything on the home page, off screen. Always laid out left to right — it
 * carries pictures. Still with "reduce motion".
 */
export function Marquee({
  children,
  speed,
  className = "",
  rowClassName = "",
}: {
  children: ReactNode;
  speed: number;
  className?: string;
  rowClassName?: string;
}) {
  const row = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = row.current;
    if (!el) return;
    const measure = () => {
      const half = el.scrollWidth / 2;
      if (half > 0) el.style.setProperty("--loop", `${(half / Math.max(1, Math.abs(speed))).toFixed(2)}s`);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [speed]);

  return (
    <div className={`${styles.marquee} ${className}`} dir="ltr">
      <div ref={row} className={`${styles.marqueeRow} ${speed < 0 ? styles.marqueeBack : ""}`}>
        <div className={`${styles.marqueeCopy} ${rowClassName}`}>{children}</div>
        {/* The second copy only fills the loop: hidden from assistive tech and from the Tab order. */}
        <div className={`${styles.marqueeCopy} ${rowClassName}`} aria-hidden="true" inert>
          {children}
        </div>
      </div>
    </div>
  );
}

/**
 * Text that rises into place piece by piece the first time it is seen: letter by
 * letter in English, word by word in Arabic (Arabic letters join, so a word must
 * stay whole). Screen readers get the plain sentence.
 */
export function SplitText({
  text,
  by,
  className = "",
  delay = 0,
}: {
  text: string;
  by: "chars" | "words";
  className?: string;
  /** Seconds before the first piece moves. */
  delay?: number;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const seen = useInView(ref, { once: true, margin: "0px 0px -8% 0px" });
  const words = text.split(" ");
  let n = 0;

  return (
    <span ref={ref} className={`${styles.split} ${seen ? styles.splitIn : ""} ${className}`} style={{ "--delay": `${delay}s` } as CSSProperties}>
      <span className={styles.srOnly}>{text}</span>
      <span aria-hidden="true">
        {words.map((word, w) => (
          <span key={w}>
            <span className={styles.word}>
              {(by === "chars" ? Array.from(word) : [word]).map((piece, k) => (
                <span key={k} className={styles.unit}>
                  <span className={styles.unitIn} style={{ "--i": n++ } as CSSProperties}>
                    {piece}
                  </span>
                </span>
              ))}
            </span>
            {w < words.length - 1 ? " " : null}
          </span>
        ))}
      </span>
    </span>
  );
}

/** Leans its content toward the mouse while the pointer is over it. */
export function Magnetic({ children, className = "" }: { children: ReactNode; className?: string }) {
  const mx = useMotionValue(0);
  const my = useMotionValue(0);
  const x = useSpring(mx, { stiffness: 180, damping: 14, mass: 0.4 });
  const y = useSpring(my, { stiffness: 180, damping: 14, mass: 0.4 });

  return (
    <m.span
      className={`${styles.magnetic} ${className}`}
      style={{ x, y }}
      onPointerMove={(e) => {
        if (e.pointerType !== "mouse") return;
        const r = e.currentTarget.getBoundingClientRect();
        mx.set((e.clientX - (r.left + r.width / 2)) * 0.28);
        my.set((e.clientY - (r.top + r.height / 2)) * 0.28);
      }}
      onPointerLeave={() => {
        mx.set(0);
        my.set(0);
      }}
    >
      {children}
    </m.span>
  );
}

/** Arrow pointing where reading continues (left in Arabic, right in English). */
export function Arrow({ size = 20 }: { size?: number }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={styles.arrow}
    >
      <path d="M5 12h14" />
      <path d="m13 6 6 6-6 6" />
    </svg>
  );
}

/**
 * Big outlined lettering drifting slowly behind a block's heading — the
 * block's own title, again and again, with the logo's Z between. Decoration
 * only: hidden from assistive tech and from the pointer.
 */
export function Backdrop({ text }: { text: string }) {
  return (
    <div className={styles.backdrop} aria-hidden="true">
      <Marquee speed={-26} rowClassName={styles.backdropRow}>
        {[0, 1, 2].map((k) => (
          <Fragment key={k}>
            <span>{text}</span>
            <ZMark className={styles.backdropZ} />
          </Fragment>
        ))}
      </Marquee>
    </div>
  );
}
