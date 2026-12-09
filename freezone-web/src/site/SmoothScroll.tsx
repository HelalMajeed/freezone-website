import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import { setLenis, settleAfterJump } from "./smooth";

/**
 * Eased wheel scrolling for the storefront (Lenis), loaded only where it helps:
 * a mouse or trackpad, and no "reduce motion" setting. Touch screens keep the
 * scrolling they already have. Panels over the page (`role="dialog"`) and any
 * box that scrolls by itself keep their own scrolling.
 */
export function SmoothScroll() {
  const { pathname } = useLocation();

  useEffect(() => {
    const fine = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!fine || calm) return;

    let alive = true;
    let frame = 0;
    let stop: (() => void) | undefined;

    void import("lenis").then(({ default: Lenis }) => {
      if (!alive) return;
      const lenis = new Lenis({
        lerp: 0.11,
        allowNestedScroll: true,
        prevent: (node) => node.getAttribute?.("role") === "dialog",
      });
      setLenis(lenis);
      const loop = (time: number) => {
        lenis.raf(time);
        frame = window.requestAnimationFrame(loop);
      };
      frame = window.requestAnimationFrame(loop);
      stop = () => {
        window.cancelAnimationFrame(frame);
        setLenis(null);
        lenis.destroy();
      };
    });

    return () => {
      alive = false;
      stop?.();
    };
  }, []);

  /** A new page starts at the top (ScrollToTop): let that jump land before gliding again. */
  useEffect(() => settleAfterJump(), [pathname]);

  return null;
}
