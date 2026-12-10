import type Lenis from "lenis";

/**
 * One place for everything that moves the page's scroll position. With a mouse
 * or trackpad the storefront scrolls through Lenis (eased wheel scrolling, see
 * SmoothScroll.tsx); on touch screens and with reduced motion there is no Lenis
 * and these helpers fall back to the browser.
 */

let lenis: Lenis | null = null;
/** How many panels over the page are open (menu, search, cart, picture viewer). */
let locks = 0;

export function setLenis(next: Lenis | null): void {
  lenis = next;
  if (lenis && locks > 0) lenis.stop();
}

/** A panel opened: the page behind must not move (the panel itself still scrolls — it is a `role="dialog"`). */
export function lockScroll(): void {
  locks += 1;
  lenis?.stop();
}

export function unlockScroll(): void {
  locks = Math.max(0, locks - 1);
  if (locks === 0) lenis?.start();
}

/**
 * The page is about to jump (a new page starts at the top). Lenis drops whatever
 * glide it was in, so it cannot drag the new page back down, and takes over
 * again once the jump has settled.
 */
export function settleAfterJump(ms = 260): () => void {
  if (!lenis) return () => undefined;
  const current = lenis;
  current.stop();
  const timer = window.setTimeout(() => {
    if (lenis === current && locks === 0) current.start();
  }, ms);
  return () => window.clearTimeout(timer);
}

/** Put the page at a position at once, with no glide (the home page's "play the film" moves it a step every frame). */
export function placeScroll(top: number): void {
  if (lenis) lenis.scrollTo(top, { immediate: true, force: true });
  else window.scrollTo(0, top);
}

/**
 * Glide to a position, or to an element. An element lands below the fixed header
 * by its own `scroll-margin-top` (set for every section in site.module.css) —
 * Lenis and the browser both honour it.
 */
export function scrollToTarget(target: number | HTMLElement): void {
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (lenis && !calm) {
    /* Lenis measures the page a moment after it changes; a page that has just grown
       (a lazy chunk arrived) would otherwise cap the glide at its old length. */
    lenis.resize();
    lenis.scrollTo(target, { duration: 1.1 });
    return;
  }
  const behavior = calm ? "auto" : "smooth";
  if (typeof target === "number") window.scrollTo({ top: target, behavior });
  else target.scrollIntoView({ behavior, block: "start" });
}
