import { Fragment, useEffect, useRef, type CSSProperties, type ReactNode } from "react";
import { m, useAnimationFrame, useInView, useMotionValue, useReducedMotion, useScroll, useSpring, useVelocity } from "framer-motion";
import styles from "./Showcase.module.css";

import { ZMark } from "./ZMark";

export { ZMark };

/** True when the page reads right to left (Arabic). Read at call time, in handlers and effects. */
export function isRtl(): boolean {
  return typeof document !== "undefined" && document.documentElement.dir === "rtl";
}

/**
 * An endless band: its children pass by at a steady speed and speed up with the
 * page's scrolling. The children are rendered twice, side by side, and the pair
 * is moved by one copy's width, so the loop has no seam (each copy carries its
 * own trailing gap — see .marqueeCopy). It rests while off screen
 * and slows under the pointer. Always laid out left to right — it carries
 * pictures, and the wrap-around arithmetic is simpler in one direction.
 *
 * `speed` is in pixels per second; negative runs the other way.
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
  const calm = useReducedMotion();
  const wrap = useRef<HTMLDivElement>(null);
  const row = useRef<HTMLDivElement>(null);
  const onScreen = useInView(wrap, { margin: "200px 0px" });
  const x = useMotionValue(0);
  const half = useRef(0);
  const slow = useRef(1);
  const hovered = useRef(false);
  const { scrollY } = useScroll();
  const velocity = useSpring(useVelocity(scrollY), { stiffness: 120, damping: 30 });

  useEffect(() => {
    const el = row.current;
    if (!el) return;
    const measure = () => {
      half.current = el.scrollWidth / 2;
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useAnimationFrame((_, delta) => {
    if (calm || !onScreen || half.current === 0) return;
    /* Ease toward a crawl under the pointer and back to full speed after. */
    slow.current += ((hovered.current ? 0.12 : 1) - slow.current) * Math.min(1, delta / 180);
    const push = Math.max(-1400, Math.min(1400, velocity.get())) * 0.35;
    const dir = speed < 0 ? -1 : 1;
    let next = x.get() - (speed + dir * Math.abs(push)) * slow.current * (Math.min(delta, 64) / 1000);
    if (next <= -half.current) next += half.current;
    else if (next > 0) next -= half.current;
    x.set(next);
  });

  return (
    <div
      ref={wrap}
      className={`${styles.marquee} ${className}`}
      dir="ltr"
      onPointerEnter={(e) => {
        if (e.pointerType === "mouse") hovered.current = true;
      }}
      onPointerLeave={() => {
        hovered.current = false;
      }}
    >
      <m.div ref={row} className={styles.marqueeRow} style={{ x }}>
        <div className={`${styles.marqueeCopy} ${rowClassName}`}>{children}</div>
        {/* The second copy only fills the loop: hidden from assistive tech and from the Tab order. */}
        <div className={`${styles.marqueeCopy} ${rowClassName}`} aria-hidden="true" inert>
          {children}
        </div>
      </m.div>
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

/** A running camera clock, hours:minutes:seconds:frames at 25 frames a second, counted from when it appeared. */
export function Timecode({ run }: { run: boolean }) {
  const ref = useRef<HTMLSpanElement>(null);
  const shown = useRef(-1);
  useAnimationFrame((t) => {
    const el = ref.current;
    if (!run || !el) return;
    const frames = Math.floor((t / 1000) * 25);
    if (frames === shown.current) return;
    shown.current = frames;
    const two = (v: number) => String(v).padStart(2, "0");
    const secs = Math.floor(frames / 25);
    el.textContent = `${two(Math.floor(secs / 3600) % 100)}:${two(Math.floor(secs / 60) % 60)}:${two(secs % 60)}:${two(frames % 25)}`;
  });
  return <span ref={ref}>00:00:00:00</span>;
}

/**
 * A camera's viewfinder drawn over a scene: four corner marks, the recording
 * light with a running clock, and which camera this is. The showroom sells
 * cameras — the home page is shown as their footage. Decoration, in Latin
 * letters like a real viewfinder, hidden from assistive tech.
 */
export function Viewfinder({ cam, name, run, className = "" }: { cam: string; name?: string; run: boolean; className?: string }) {
  return (
    <div className={`${styles.finder} ${className}`} aria-hidden="true" dir="ltr">
      <span className={`${styles.finderCorner} ${styles.finderTL}`} />
      <span className={`${styles.finderCorner} ${styles.finderTR}`} />
      <span className={`${styles.finderCorner} ${styles.finderBL}`} />
      <span className={`${styles.finderCorner} ${styles.finderBR}`} />
      <span className={styles.finderRec}>
        <i />
        REC
        <Timecode run={run} />
      </span>
      <span className={styles.finderCam}>
        {cam}
        {name ? <b>{name}</b> : null}
      </span>
    </div>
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
