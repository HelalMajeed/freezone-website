import { useEffect, type CSSProperties, type RefObject } from "react";

/**
 * Plays the entrances of motion.css: every element inside `root` marked
 * `data-reveal` waits hidden until it scrolls into view, then is marked
 * `data-in` and plays. Elements added later (a page change, a new filter) are
 * picked up too. With "reduce motion" nothing is hidden and nothing plays.
 */
export function useReveal(root: RefObject<HTMLElement | null>): void {
  useEffect(() => {
    const el = root.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const html = document.documentElement;
    html.classList.add("fz-anim");
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (!e.isIntersecting) continue;
          e.target.setAttribute("data-in", "");
          io.unobserve(e.target);
        }
      },
      { rootMargin: "0px 0px -4% 0px", threshold: 0.06 },
    );
    const watch = (node: Element) => {
      if (node.matches("[data-reveal]:not([data-in]), .fz-words:not([data-in])")) io.observe(node);
      for (const n of node.querySelectorAll("[data-reveal]:not([data-in]), .fz-words:not([data-in])")) io.observe(n);
    };
    watch(el);
    const mo = new MutationObserver((changes) => {
      for (const c of changes) for (const n of c.addedNodes) if (n instanceof Element) watch(n);
    });
    mo.observe(el, { childList: true, subtree: true });
    return () => {
      io.disconnect();
      mo.disconnect();
      html.classList.remove("fz-anim");
    };
  }, [root]);
}

/** The props that make an element play its entrance (see motion.css): `variant` picks the move, `i` its place in a stagger. */
export function reveal(i = 0, variant: "" | "pop" | "side" | "zoom" | "flip" | "line" = ""): {
  "data-reveal": string;
  style: CSSProperties;
} {
  return { "data-reveal": variant, style: { "--i": i } as CSSProperties };
}

/**
 * A line of text whose words rise one after another as it comes into view.
 * Screen readers read the plain text.
 */
export function Words({ text }: { text: string }) {
  const words = text.split(/(\s+)/);
  let n = 0;
  return (
    <span className="fz-words">
      <span className="fz-sr">{text}</span>
      {words.map((w, k) =>
        /^\s+$/.test(w) ? (
          <span key={k} aria-hidden="true">
            {w}
          </span>
        ) : (
          <span key={k} className="fz-word" aria-hidden="true" style={{ "--w": n++ } as CSSProperties}>
            {w}
          </span>
        ),
      )}
    </span>
  );
}
