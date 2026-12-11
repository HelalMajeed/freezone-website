import { useEffect, useRef, useState } from "react";
import { domAnimation, LazyMotion, m, useMotionValue, useReducedMotion, useScroll, useSpring } from "framer-motion";
import { useTranslations } from "@/i18n/hooks";
import { useCatalog } from "@/site/catalog";
import { InLayer } from "@/site/layer";
import { useOffscreenPause } from "@/site/offscreen";
import { placeScroll } from "@/site/smooth";
import { Reels, Sections } from "./Cards";
import { Cinema } from "./Cinema";
import { Aswar, Finale, Logos, Projects, Slash, Tapes, Wall } from "./Scenes";
import { WorksDeck } from "@/components/works/WorksDeck";
import styles from "./Showcase.module.css";

/**
 * The home page: every block is a card that plays like a short clip, by
 * itself — the motion of the previous home's banners and section cards, taken
 * to the whole page. Nothing waits for the scroll to move it, and every card
 * answers the mouse or the finger.
 *
 *   1. Cinema   — the whole first screen: the six brand films, one at a time, with cuts, light and sparks
 *   2. Sections — the six "shop by section" cards with their looping product scenes
 *   3. Reels    — "now showing": every section of the catalogue plays its own products
 *   4. Tapes    — two bands of lettering crossing
 *   5. Logos    — every brand as its logo, in bands that never stop
 *   6. Wall     — product pictures in bands that never stop, and how many there are
 *   7. Aswar    — the Aswar scene, which plays each time it comes on screen
 *   8. Projects — the projects photo opening like a lens; links to /projects
 *   9. Works    — our software as a turning deck of playing screens, then
 *                 the red graduation-projects band (components/works)
 *  10. Finale   — red smoke, the Z, the WhatsApp button
 *
 * A red bar and a black bar cross the seam before the dark scenes (Slash), and
 * "Play the film" (useTape below) scrolls the whole page by itself.
 *
 * Pictures carry it; words are kept to names, numbers and buttons. Every name
 * and figure comes from the catalogue (src/site/data). Motion is framer-motion
 * and CSS; the eased wheel scrolling is Lenis (src/site/SmoothScroll.tsx). With
 * "reduce motion" on, nothing plays and everything is simply in place.
 *
 * `play` turns true when the opening curtain (Opening.tsx, drawn by the page
 * around this) starts to open; `onReady` tells it this code has arrived.
 */
export default function Showcase({ play, onReady }: { play: boolean; onReady: () => void }) {
  const { data: catalog } = useCatalog();
  const t = useTranslations("Showcase");
  const [tape, toggleTape] = useTape();
  const rootRef = useRef<HTMLDivElement>(null);
  useOffscreenPause(rootRef);
  /*
   * Once the whole page has been laid out at least once (so every block knows its
   * size), blocks far off screen are skipped by the browser altogether (.cvOn in the
   * stylesheet): no styles, no layers, no painting until they come near.
   */
  const [cvOn, setCvOn] = useState(false);
  useEffect(() => {
    if (!catalog) return;
    const id = window.setTimeout(() => setCvOn(true), 1200);
    return () => window.clearTimeout(id);
  }, [catalog]);

  useEffect(() => {
    onReady();
  }, [onReady]);

  return (
    <LazyMotion features={domAnimation} strict>
      <div ref={rootRef} className={`${styles.root} ${cvOn ? styles.cvOn : ""}`}>
        <Progress />
        <Cinema play={play} tape={tape} onTape={toggleTape} />
        <Sections />
        {catalog ? (
          <>
            <Reels catalog={catalog} />
            <Tapes />
            <Logos catalog={catalog} />
            <Slash />
            <Wall catalog={catalog} />
          </>
        ) : (
          <div className={styles.waiting} />
        )}
        <Aswar />
        <Projects />
        <WorksDeck />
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
 * does — wheel, touch, a key, a press anywhere but the play/stop buttons —
 * hands the page back at once (that press does nothing else: it does not open
 * the card under it). Returns whether it is playing, and the switch.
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
      if (e.target instanceof Element && e.target.closest("[data-tape]")) return;
      stop();
      /* A press that stops the film only stops it: the click it ends in does not also open whatever passed under the finger. */
      if (e.type !== "pointerdown") return;
      const swallow = (click: Event) => {
        click.preventDefault();
        click.stopPropagation();
      };
      window.addEventListener("click", swallow, { capture: true, once: true });
      window.setTimeout(() => window.removeEventListener("click", swallow, { capture: true }), 700);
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
