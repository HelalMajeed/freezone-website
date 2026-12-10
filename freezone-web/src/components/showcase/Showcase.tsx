import { useEffect, useState } from "react";
import { domAnimation, LazyMotion, m, useMotionValue, useReducedMotion, useScroll, useSpring } from "framer-motion";
import { useTranslations } from "@/i18n/hooks";
import { useCatalog } from "@/site/catalog";
import { InLayer } from "@/site/layer";
import { placeScroll } from "@/site/smooth";
import { Cinema } from "./Cinema";
import { Reel } from "./Reel";
import { Aswar, Finale, Logos, Projects, Slash, Tapes, Wall } from "./Scenes";
import styles from "./Showcase.module.css";

/**
 * The home page, built like a short film that the scroll plays — or that plays
 * itself ("Play the film", see useTape below). It is dressed as footage from a
 * FreeZone camera: dark throughout, with a viewfinder over two of the scenes.
 *
 *   1. Cinema   — the whole first screen: the six brand films, one at a time, the camera moving over each
 *   2. Reel     — through the Z, into a dark gallery: the store's sections as lit posters moving sideways
 *   3. Tapes    — two bands of lettering crossing
 *   4. Wall     — product pictures in bands that never stop, and how many there are
 *   5. Logos    — every brand as its logo
 *   6. Aswar    — the Aswar scene, played by the scroll
 *   7. Projects — the projects photo opening like a lens, as a camera's view
 *   8. Finale   — red smoke, the Z, the WhatsApp button
 *
 * A red bar and a black bar cross the seam between some scenes (Slash).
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
  const t = useTranslations("Showcase");
  const [tape, toggleTape] = useTape();

  useEffect(() => {
    onReady();
  }, [onReady]);

  return (
    <LazyMotion features={domAnimation} strict>
      <div className={styles.root}>
        <Progress />
        <Cinema play={play} tape={tape} onTape={toggleTape} />
        {catalog ? (
          <>
            <Reel catalog={catalog} />
            <Tapes />
            <Wall catalog={catalog} />
            <Slash />
            <Logos catalog={catalog} />
          </>
        ) : (
          <div className={styles.waiting} />
        )}
        <Slash />
        <Aswar />
        <Projects />
        <Slash />
        <Finale />
      </div>
      <Cursor />
      {tape ? (
        <InLayer>
          <button type="button" className={styles.tapeStop} onClick={toggleTape} data-tape="">
            <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <path d="M6 5h4v14H6zM14 5h4v14h-4z" />
            </svg>
            {t("stop")}
          </button>
        </InLayer>
      ) : null}
    </LazyMotion>
  );
}

/**
 * "Play the film": the page scrolls itself from where it is to its end at a
 * steady pace, so every scene plays in turn like a video. Anything the visitor
 * does — wheel, touch, a key, a click anywhere but the play/stop buttons —
 * hands the page back at once. Returns whether it is playing, and the switch.
 */
function useTape(): [boolean, () => void] {
  const [on, setOn] = useState(false);

  useEffect(() => {
    if (!on) return;
    /* About a third of a screen a second. */
    const speed = Math.max(190, window.innerHeight * 0.32);
    let at = window.scrollY;
    let last = performance.now();
    let raf = 0;
    const step = (now: number) => {
      at += speed * (Math.min(64, now - last) / 1000);
      last = now;
      const end = document.documentElement.scrollHeight - window.innerHeight;
      placeScroll(Math.min(at, end));
      if (at >= end) setOn(false);
      else raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    const stop = () => setOn(false);
    /* The play and stop buttons switch it themselves — a press on them must not also count as "the visitor took over". */
    const stopUnlessSwitch = (e: Event) => {
      if (!(e.target instanceof Element) || !e.target.closest("[data-tape]")) stop();
    };
    window.addEventListener("wheel", stop, { passive: true });
    window.addEventListener("touchmove", stop, { passive: true });
    window.addEventListener("keydown", stopUnlessSwitch);
    window.addEventListener("pointerdown", stopUnlessSwitch);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("wheel", stop);
      window.removeEventListener("touchmove", stop);
      window.removeEventListener("keydown", stopUnlessSwitch);
      window.removeEventListener("pointerdown", stopUnlessSwitch);
    };
  }, [on]);

  return [on, () => setOn((v) => !v)];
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
