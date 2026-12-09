import { useRef, type CSSProperties, type ReactNode } from "react";
import { m, useInView, useMotionValue, useSpring } from "framer-motion";
import styles from "./Showcase.module.css";

/** The red Z of the FreeZone logo on its own (same outline as public/site/logo.svg). */
export function ZMark({ className }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="158.8 1.9 90.7 104.6" className={className} aria-hidden="true" focusable="false">
      <path fill="currentColor" d="M160.9,2.2 L160.4,3.0 L160.2,6.4 L160.5,12.1 L160.5,39.5 L160.2,43.6 L161.0,44.5 L163.4,44.6 L164.1,44.4 L172.9,44.4 L175.9,43.6 L177.5,43.5 L179.6,42.8 L180.2,42.8 L186.9,39.4 L188.8,37.0 L191.2,34.5 L191.8,33.4 L192.5,32.4 L194.2,26.5 L194.4,21.4 L194.1,19.6 L193.5,18.0 L193.2,16.4 L192.6,15.2 L192.2,13.6 L191.9,13.2 L191.6,12.5 L190.4,11.2 L188.5,8.6 L186.9,7.1 L187.0,6.6 L188.5,5.5 L193.0,5.4 L194.4,5.6 L200.5,5.6 L206.0,7.5 L207.5,8.4 L210.1,11.4 L211.2,13.6 L211.5,15.0 L212.5,17.4 L212.6,22.5 L212.2,23.9 L211.5,25.1 L211.2,26.9 L210.4,29.2 L209.2,30.2 L208.5,31.9 L207.5,33.2 L204.2,36.5 L201.8,38.6 L200.2,40.4 L198.0,41.2 L197.0,42.4 L191.8,45.5 L189.0,47.6 L187.1,48.4 L186.4,49.4 L185.8,49.6 L184.9,50.4 L184.0,50.6 L181.5,52.0 L180.9,52.5 L180.6,53.1 L180.1,53.6 L179.4,53.9 L176.6,55.6 L173.8,58.2 L171.6,59.8 L170.6,61.1 L165.4,66.0 L163.5,69.0 L162.2,71.6 L161.4,72.8 L161.2,74.2 L160.6,75.6 L160.6,76.9 L159.4,80.0 L158.8,86.4 L158.8,99.4 L159.0,103.4 L159.8,105.6 L160.4,106.1 L161.5,106.4 L242.8,106.2 L245.0,106.5 L246.5,106.4 L247.8,105.8 L248.1,105.2 L248.6,103.4 L248.5,73.5 L248.8,70.5 L248.5,63.9 L248.0,62.6 L247.0,61.9 L246.0,61.6 L236.5,61.6 L233.5,62.2 L231.8,62.2 L229.6,62.6 L228.4,63.5 L227.4,63.6 L226.5,64.1 L225.2,64.4 L224.0,65.4 L223.0,65.6 L221.6,66.4 L220.5,67.5 L218.6,68.6 L217.5,70.4 L215.5,72.5 L214.6,75.4 L213.6,76.8 L213.2,79.1 L212.8,80.2 L212.8,88.5 L213.6,92.1 L217.4,98.0 L218.1,98.5 L220.5,101.1 L220.2,102.4 L219.8,103.0 L219.2,103.2 L217.4,103.4 L214.6,102.8 L213.0,102.1 L210.2,102.0 L203.5,99.4 L199.6,95.8 L199.2,94.8 L197.5,91.9 L196.8,88.4 L196.8,84.9 L197.4,80.5 L198.5,78.4 L198.6,77.4 L200.4,74.5 L201.6,71.8 L205.2,68.4 L211.6,63.1 L213.2,62.4 L213.9,61.8 L214.9,61.4 L215.6,60.8 L218.5,59.6 L220.5,58.2 L220.9,57.8 L222.4,57.4 L225.0,55.8 L226.1,55.4 L227.0,54.8 L228.1,54.5 L230.6,52.6 L233.0,51.5 L234.1,50.5 L236.5,49.2 L239.0,47.5 L242.2,44.4 L242.9,43.5 L243.8,43.0 L244.5,42.1 L245.2,40.2 L246.4,39.0 L247.2,36.4 L248.2,34.9 L248.6,32.8 L249.1,31.4 L249.2,12.9 L249.5,8.0 L249.2,2.5 L248.2,2.0 L213.0,2.1 L208.4,1.9 L164.6,2.2 L161.8,2.0Z" />
    </svg>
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
    <span
      ref={ref}
      className={`${styles.split} ${seen ? styles.splitIn : ""} ${className}`}
      style={{ "--delay": `${delay}s` } as CSSProperties}
    >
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

/** A label that rolls over to a copy of itself when its link or button is hovered. */
export function RollText({ children }: { children: string }) {
  return (
    <span className={styles.roll}>
      <span className={styles.rollIn} data-text={children}>
        {children}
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
