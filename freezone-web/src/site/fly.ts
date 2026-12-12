/**
 * "Added": a copy of the product's picture flies from where it was pressed to
 * the cart button in the header, shrinking on a curve, and the cart button
 * gives a jump as it lands. Drawn over the page on its own (appended to <body>,
 * outside the page's size container), as moves and fades only. Nothing with
 * "reduce motion", or when the cart button is not on screen.
 */
export function flyToCart(from: Element | null | undefined): void {
  if (!from || typeof window === "undefined") return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const target = document.querySelector<HTMLElement>("[data-cart-target]");
  const img = from instanceof HTMLImageElement ? from : from.querySelector("img");
  if (!target || !img) return;
  const a = img.getBoundingClientRect();
  const b = target.getBoundingClientRect();
  if (!a.width || !b.width || b.bottom < 0 || b.top > window.innerHeight) return;

  const size = Math.min(a.width, a.height, 220);
  const ghost = document.createElement("img");
  ghost.src = img.currentSrc || img.src;
  ghost.alt = "";
  ghost.setAttribute("aria-hidden", "true");
  Object.assign(ghost.style, {
    position: "fixed",
    zIndex: "2147483000",
    left: `${a.left + a.width / 2 - size / 2}px`,
    top: `${a.top + a.height / 2 - size / 2}px`,
    width: `${size}px`,
    height: `${size}px`,
    objectFit: "contain",
    borderRadius: "18px",
    background: "#ffffff",
    boxShadow: "0 18px 40px -12px rgba(10, 10, 10, 0.45)",
    pointerEvents: "none",
    willChange: "transform, opacity",
  });
  document.body.appendChild(ghost);

  const dx = b.left + b.width / 2 - (a.left + a.width / 2);
  const dy = b.top + b.height / 2 - (a.top + a.height / 2);
  const end = 28 / size;
  /* Up first, then down into the button: a throw, not a slide. */
  const lift = Math.min(160, Math.abs(dy) * 0.5 + 60);
  const run = ghost.animate(
    [
      { transform: "translate(0, 0) scale(1) rotate(0deg)", opacity: 1, offset: 0 },
      { transform: `translate(${dx * 0.35}px, ${dy * 0.35 - lift}px) scale(${0.55 + end / 2}) rotate(-14deg)`, opacity: 1, offset: 0.45 },
      { transform: `translate(${dx}px, ${dy}px) scale(${end}) rotate(8deg)`, opacity: 0.35, offset: 1 },
    ],
    { duration: 720, easing: "cubic-bezier(0.5, 0, 0.3, 1)" },
  );
  const land = () => {
    ghost.remove();
    target.animate(
      [{ transform: "scale(1)" }, { transform: "scale(1.35) rotate(-10deg)" }, { transform: "scale(0.92)" }, { transform: "scale(1)" }],
      { duration: 460, easing: "cubic-bezier(0.34, 1.56, 0.64, 1)" },
    );
  };
  run.onfinish = land;
  run.oncancel = () => ghost.remove();
}
