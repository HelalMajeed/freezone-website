import { useEffect, useState } from "react";
import { domAnimation, LazyMotion, m, useMotionValue, useReducedMotion, useScroll, useSpring } from "framer-motion";
import { useCatalog } from "@/site/catalog";
import { InLayer } from "@/site/layer";
import { Cinema } from "./Cinema";
import { Reel } from "./Reel";
import { Aswar, Finale, Logos, Projects, Tapes, Wall } from "./Scenes";
import styles from "./Showcase.module.css";

/**
 * The home page, built like a short film that the scroll plays:
 *
 *   1. Cinema   — a dark hall with one wide screen showing the six brand films
 *   2. Reel     — through the Z, into the store's sections as posters moving sideways
 *   3. Tapes    — two bands of lettering crossing
 *   4. Wall     — product pictures in bands that never stop, and how many there are
 *   5. Logos    — every brand as its logo
 *   6. Aswar    — the Aswar scene, played by the scroll
 *   7. Projects — the projects photo opening like a lens
 *   8. Finale   — red, the Z drawn in outline, the WhatsApp button
 *
 * Pictures carry it; words are kept to names, numbers and buttons. Every name
 * and figure comes from the catalogue (src/site/data). Motion is framer-motion
 * and CSS; the eased wheel scrolling is Lenis (src/site/SmoothScroll.tsx). With
 * "reduce motion" on, nothing is pinned and everything is simply in place.
 *
 * `play` turns true when the opening curtain (Opening.tsx, drawn by the page
 * around this) starts to open; `onReady` tells it this code has arrived.
 */
export default function Showcase({ play, onReady }: { play: boolean; onReady: () => void }) {
  const { data: catalog } = useCatalog();

  useEffect(() => {
    onReady();
  }, [onReady]);

  return (
    <LazyMotion features={domAnimation} strict>
      <div className={styles.root}>
        <Progress />
        <Cinema play={play} />
        {catalog ? (
          <>
            <Reel catalog={catalog} />
            <Tapes />
            <Wall catalog={catalog} />
            <Logos catalog={catalog} />
          </>
        ) : (
          <div className={styles.waiting} />
        )}
        <Aswar />
        <Projects />
        <Finale />
      </div>
      <Cursor />
    </LazyMotion>
  );
}

/** A red line under the header that fills as the page is read, like the bar of a video. */
function Progress() {
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, { stiffness: 170, damping: 32, restDelta: 0.001 });
  return (
    <div className={styles.progress} aria-hidden="true">
      <m.span className={styles.progressFill} style={{ scaleX }} />
    </div>
  );
}

/**
 * A ring that trails the mouse and opens up over anything that can be clicked.
 * Decoration on top of the normal pointer, which stays as it is; only with a
 * mouse, and not with "reduce motion". Drawn in the shell's layer so it is
 * measured from the screen.
 */
function Cursor() {
  const calm = useReducedMotion();
  const [mouse, setMouse] = useState(false);
  const [on, setOn] = useState(false);
  const [big, setBig] = useState(false);
  const px = useMotionValue(-100);
  const py = useMotionValue(-100);
  const x = useSpring(px, { stiffness: 380, damping: 32, mass: 0.5 });
  const y = useSpring(py, { stiffness: 380, damping: 32, mass: 0.5 });

  useEffect(() => {
    setMouse(window.matchMedia("(hover: hover) and (pointer: fine)").matches);
  }, []);

  useEffect(() => {
    if (!mouse || calm) return;
    const move = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      px.set(e.clientX);
      py.set(e.clientY);
      setOn(true);
      setBig(e.target instanceof Element && e.target.closest("a, button, [role='button']") !== null);
    };
    const leave = () => setOn(false);
    window.addEventListener("pointermove", move, { passive: true });
    document.documentElement.addEventListener("pointerleave", leave);
    return () => {
      window.removeEventListener("pointermove", move);
      document.documentElement.removeEventListener("pointerleave", leave);
    };
  }, [mouse, calm, px, py]);

  if (!mouse || calm) return null;
  return (
    <InLayer>
      <m.span className={`${styles.cursor} ${on ? styles.cursorOn : ""} ${big ? styles.cursorBig : ""}`} style={{ x, y }} aria-hidden="true" />
    </InLayer>
  );
}
