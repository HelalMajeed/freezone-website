import { useEffect, useRef, useState } from "react";
import { ZMark } from "./ZMark";
import styles from "./Opening.module.css";

/** Set once the opening has played, so it shows once per visit, not on every return to the home page. */
const SEEN_KEY = "fz-opening";
/** The mark's entrance is allowed to finish before the curtain opens. */
const MIN_MS = 1050;
/** The curtain never holds the page longer than this, whatever the network does. */
const MAX_MS = 3200;
/** Length of the curtain's exit (the slowest slab, with its delay) — see Opening.module.css. */
const EXIT_MS = 950;

function shouldPlay(): boolean {
  if (typeof window === "undefined") return false;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return false;
  /* A link to a section of the page goes straight there. */
  if (window.location.hash) return false;
  try {
    if (window.sessionStorage.getItem(SEEN_KEY)) return false;
  } catch {
    /* Storage refused (private mode): play it. */
  }
  return true;
}

/**
 * The home page's opening: a black screen with the red Z, which splits along a
 * diagonal (black first, red behind it) once the page under it is ready — the
 * same cut the hero films use between banners. It covers the moment the home
 * page's own code is still arriving. Decoration only: hidden from assistive
 * tech, never takes clicks, and skipped with "reduce motion".
 *
 * `onOpen` is called when the curtain starts to open (at once when it does not
 * play), so the first film starts as it is revealed.
 */
export function Opening({ ready, onOpen }: { ready: boolean; onOpen: () => void }) {
  const [phase, setPhase] = useState<"on" | "out" | "off">(() => (shouldPlay() ? "on" : "off"));
  const [minDone, setMinDone] = useState(false);
  const opened = useRef(false);

  useEffect(() => {
    if (phase !== "on") return;
    try {
      window.sessionStorage.setItem(SEEN_KEY, "1");
    } catch {
      /* Not stored: it plays again next time, nothing else changes. */
    }
    const min = window.setTimeout(() => setMinDone(true), MIN_MS);
    const max = window.setTimeout(() => setPhase("out"), MAX_MS);
    return () => {
      window.clearTimeout(min);
      window.clearTimeout(max);
    };
  }, [phase]);

  useEffect(() => {
    if (phase === "on" && ready && minDone) setPhase("out");
  }, [phase, ready, minDone]);

  useEffect(() => {
    if (phase === "on" || opened.current) return;
    opened.current = true;
    onOpen();
  }, [phase, onOpen]);

  useEffect(() => {
    if (phase !== "out") return;
    const id = window.setTimeout(() => setPhase("off"), EXIT_MS);
    return () => window.clearTimeout(id);
  }, [phase]);

  if (phase === "off") return null;
  return (
    <div className={`${styles.opening} ${phase === "out" ? styles.out : ""}`} aria-hidden="true">
      <span className={`${styles.slab} ${styles.red} ${styles.upper}`} />
      <span className={`${styles.slab} ${styles.red} ${styles.lower}`} />
      <span className={`${styles.slab} ${styles.black} ${styles.upper}`} />
      <span className={`${styles.slab} ${styles.black} ${styles.lower}`} />
      <span className={styles.ring} />
      <span className={styles.mark}>
        <ZMark />
      </span>
      <span className={styles.bar} />
    </div>
  );
}
