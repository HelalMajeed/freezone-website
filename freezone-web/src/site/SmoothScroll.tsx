import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import { settleAfterJump } from "./smooth";

/**
 * Wheel scrolling is the browser's own. The storefront used to ease it with
 * Lenis; that moved every scroll step through the page's script, which made a
 * busy page feel heavy and late under the mouse, so it is off (2026-12, the
 * owner asked for a lighter, faster site). smooth.ts still routes every scroll
 * move through one place, and falls back to the browser when Lenis is absent —
 * to bring the easing back, call setLenis() with a Lenis instance here again.
 */
export function SmoothScroll() {
  const { pathname } = useLocation();

  /** A new page starts at the top (ScrollToTop): let that jump land first. */
  useEffect(() => settleAfterJump(), [pathname]);

  return null;
}
