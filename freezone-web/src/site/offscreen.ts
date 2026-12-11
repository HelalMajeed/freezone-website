import { useEffect, type RefObject } from "react";

/**
 * The browser keeps every CSS animation of a page running, on screen or not —
 * on the home page that was some 300 at once, and each scroll paid for all of
 * them. This marks every block of `root` that is well off screen with
 * `data-off`, and offscreen.css pauses all motion inside a marked block. A
 * block coming back resumes where it stopped.
 *
 * `selector` picks the blocks (default: the direct children of `root`); blocks
 * added later (the catalogue arriving) are picked up too.
 */
export function useOffscreenPause(root: RefObject<HTMLElement | null>, selector = ":scope > *"): void {
  useEffect(() => {
    const el = root.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const seen = new WeakSet<Element>();
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) e.target.toggleAttribute("data-off", !e.isIntersecting);
      },
      /* A block wakes a little before it scrolls in, so it is already moving when seen. */
      { rootMargin: "35% 0px" },
    );
    const watch = () => {
      for (const block of el.querySelectorAll(selector)) {
        if (seen.has(block)) continue;
        seen.add(block);
        io.observe(block);
      }
    };
    watch();
    const mo = new MutationObserver(watch);
    mo.observe(el, { childList: true, subtree: selector !== ":scope > *" });
    return () => {
      io.disconnect();
      mo.disconnect();
      for (const block of el.querySelectorAll("[data-off]")) block.removeAttribute("data-off");
    };
  }, [root, selector]);
}

type ScrollListener = (y: number) => void;
const listeners = new Set<ScrollListener>();
let frame = 0;
let lastY = 0;

function read() {
  frame = 0;
  lastY = window.scrollY;
  for (const fn of listeners) fn(lastY);
}

function onScroll() {
  if (!frame) frame = requestAnimationFrame(read);
}

/**
 * The page's scroll position, read once a frame for everyone who needs it.
 * Reading it straight in a scroll event makes the browser work out the whole
 * page's styles there and then, once per event and per listener; this reads it
 * at most once a frame, where that work is done anyway.
 */
export function onPageScroll(fn: ScrollListener): () => void {
  if (listeners.size === 0) window.addEventListener("scroll", onScroll, { passive: true });
  listeners.add(fn);
  fn(window.scrollY);
  return () => {
    listeners.delete(fn);
    if (listeners.size === 0) {
      window.removeEventListener("scroll", onScroll);
      cancelAnimationFrame(frame);
      frame = 0;
    }
  };
}
