import { useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from "react";
import { animate, useInView, useReducedMotion } from "framer-motion";
import { Link } from "@/navigation";
import { useLocale, useTranslations } from "@/i18n/hooks";
import { SECTION_SCENES, type SectionSceneKey } from "@/components/home-v2/generated/sectionScenes";
import "@/components/home-v2/generated/homeMotion.css";
import {
  filtersQuery,
  formatMoney,
  labelOf,
  productImage,
  productKind,
  productName,
  type SiteCatalog,
  type SiteLocale,
  type SiteProduct,
} from "@/site/catalog";
import { Arrow, Backdrop, isRtl, SplitText } from "./parts";
import styles from "./Showcase.module.css";

/* ── A card that turns toward the mouse ─────────────────────────────────── */

/**
 * The card leans toward the mouse, and a soft light follows it across. Set at
 * most once a frame, as properties that only the card (the tilt) and the light
 * (where it is) read — registered in Showcase.module.css so they do not pass
 * down to everything inside the card, which would have the browser restyle
 * the whole card on every move. No re-render.
 */
const leaning = new WeakMap<HTMLElement, { x: number; y: number; raf: number }>();

function lean(e: ReactPointerEvent<HTMLElement>) {
  if (e.pointerType !== "mouse") return;
  const el = e.currentTarget;
  const r = el.getBoundingClientRect();
  const at = leaning.get(el) ?? { x: 0, y: 0, raf: 0 };
  at.x = (e.clientX - r.left) / r.width;
  at.y = (e.clientY - r.top) / r.height;
  leaning.set(el, at);
  if (at.raf) return;
  at.raf = requestAnimationFrame(() => {
    at.raf = 0;
    el.style.setProperty("--tilt-y", `${((at.x - 0.5) * 7).toFixed(2)}deg`);
    el.style.setProperty("--tilt-x", `${((0.5 - at.y) * 6).toFixed(2)}deg`);
    const shine = el.querySelector<HTMLElement>("[data-shine]");
    shine?.style.setProperty("--shine-x", `${(at.x * r.width).toFixed(0)}px`);
    shine?.style.setProperty("--shine-y", `${(at.y * r.height).toFixed(0)}px`);
  });
}

function rest(e: ReactPointerEvent<HTMLElement>) {
  const el = e.currentTarget;
  const at = leaning.get(el);
  if (at?.raf) cancelAnimationFrame(at.raf);
  leaning.delete(el);
  el.style.setProperty("--tilt-y", "0deg");
  el.style.setProperty("--tilt-x", "0deg");
}

/* ── How a block of cards opens, and the highlight that walks through it ─── */

/**
 * The classes that play a card block's opening: until the block is first on
 * screen its cards wait under a red and a black panel (`blockArmed`); then the
 * panels wipe off card after card (`blockOn`), each card settles into place,
 * and from then on a highlight walks from card to card, lifting each in turn
 * with a red outline and a glint of light — like a playhead running through
 * the clips. Nothing of this with "reduce motion".
 */
function useOpening(ref: React.RefObject<HTMLElement | null>): string {
  const calm = useReducedMotion();
  const seen = useInView(ref, { once: true, amount: 0.12 });
  if (calm) return "";
  return `${styles.blockArmed} ${seen ? styles.blockOn : ""}`;
}

/** How long the walking highlight stays on each card. */
const TOUR_MS = 2400;

/**
 * The highlight that walks from card to card: one card at a time is marked
 * `data-tour` and plays the highlight once (Showcase.module.css › .cardTour).
 * It used to be an endless animation on every card at once, offset in time —
 * the same look, but every card kept busy all the time. Walks only while the
 * block is on screen, from a moment after it opened.
 */
function useTour(grid: React.RefObject<HTMLElement | null>, block: React.RefObject<HTMLElement | null>): void {
  const calm = useReducedMotion();
  const onScreen = useInView(block, { amount: 0.1 });
  useEffect(() => {
    const el = grid.current;
    if (!el || !onScreen || calm) return;
    let k = 0;
    let every = 0;
    const step = () => {
      const cards = Array.from(el.children);
      for (const c of cards) c.removeAttribute("data-tour");
      cards[k % Math.max(1, cards.length)]?.setAttribute("data-tour", "");
      k += 1;
    };
    const first = window.setTimeout(() => {
      step();
      every = window.setInterval(step, TOUR_MS);
    }, 1800);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(every);
      for (const c of Array.from(el.children)) c.removeAttribute("data-tour");
    };
  }, [grid, onScreen, calm]);
}

/** The panels a card waits under, and the highlight that passes over it (see useOpening, useTour). */
function CardFx() {
  return (
    <>
      <span className={styles.cardTour} aria-hidden="true" />
      <span className={styles.cardWipe} aria-hidden="true" />
    </>
  );
}

/* ── 2 · The sections, each card a looping clip ─────────────────────────── */

/**
 * The six "shop by section" cards of the previous home, with their looping
 * product scenes (home-v2/generated/sectionScenes.ts + homeMotion.css) — the
 * motion the owner pointed at. `loop` and `wait` are each scene's own length
 * and start delay in seconds (from homeMotion.css), used for the progress line
 * along the card's bottom edge. The catalogue has no power/solar products yet,
 * so that card opens the whole list.
 */
const SECTION_CARDS: readonly { key: SectionSceneKey; title: string; href: string; wide?: boolean; loop: number; wait: number }[] = [
  { key: "cctv", title: "secCctv", href: "/products?cat=cctv", wide: true, loop: 7.1, wait: 0 },
  { key: "pc", title: "secPc", href: "/products?cat=pc", loop: 5.32, wait: 0.6 },
  { key: "gaming", title: "secGaming", href: "/products?cat=pc&sub=lap-gaming", loop: 5.32, wait: 1.2 },
  { key: "net", title: "secNet", href: "/products?cat=net", loop: 6.21, wait: 1.8 },
  { key: "smart", title: "secSmart", href: "/products?cat=smart", loop: 5.32, wait: 2.4 },
  { key: "power", title: "secPower", href: "/products", wide: true, loop: 6.21, wait: 3.0 },
];

/** Each scene's markup wrapped once, so a redraw never rebuilds a scene and restarts its clip (see FILM_HTML in Cinema.tsx). */
const SCENE_HTML = Object.fromEntries(Object.entries(SECTION_SCENES).map(([key, html]) => [key, { __html: html }])) as Record<
  SectionSceneKey,
  { __html: string }
>;

export function Sections() {
  const t = useTranslations("HomeV2");
  const ref = useRef<HTMLElement>(null);
  const grid = useRef<HTMLDivElement>(null);
  const opening = useOpening(ref);
  useTour(grid, ref);
  return (
    <section ref={ref} id="categories" className={`${styles.block} ${opening}`}>
      <Backdrop text={t("shopBySection")} />
      <div className={styles.blockHead}>
        <h2 className={styles.blockTitle}>
          <SplitText text={t("shopBySection")} by="words" />
        </h2>
        <Link href="/products" className={`${styles.pill} ${styles.pillInk}`}>
          {t("allSections")}
          <Arrow />
        </Link>
      </div>
      <div ref={grid} className={styles.secGrid} style={{ "--n": SECTION_CARDS.length } as CSSProperties}>
        {SECTION_CARDS.map((c, i) => (
          <Link
            key={c.key}
            href={c.href}
            className={`${styles.vcard} ${c.wide ? styles.vcardWide : ""} fzh-card fzh-c-${c.key}`}
            style={{ "--loop": `${c.loop}s`, "--wait": `${c.wait}s`, "--i": i } as CSSProperties}
            onPointerMove={lean}
            onPointerLeave={rest}
          >
            <span className={styles.vcardHead}>
              <span>
                <span className={`${styles.vcardTitle} fzh-title`}>{t(c.title)}</span>
                <span className={`${styles.vcardMark} fzh-mark`} aria-hidden="true" />
              </span>
              <span className={`${styles.vcardArrow} fzh-arrow`}>
                <Arrow />
              </span>
            </span>
            {/* Decoration only — static, generated markup (generated/sectionScenes.ts), never user data. */}
            <span className={styles.vcardScene} aria-hidden="true" dangerouslySetInnerHTML={SCENE_HTML[c.key]} />
            <span className={styles.cardShine} data-shine="" aria-hidden="true" />
            {/* How far through its loop the clip is. */}
            <span className={styles.vcardBar} aria-hidden="true">
              <i />
            </span>
            <CardFx />
          </Link>
        ))}
      </div>
    </section>
  );
}

/* ── 3 · Now showing: every section plays its own products ───────────────── */

/**
 * Products a reel plays where the owner already chose them (the product rows
 * of the previous home); every other section plays products spread evenly
 * across it.
 */
const PICKS: Readonly<Record<string, readonly string[]>> = {
  pc: ["FZ-377", "FZ-374", "FZ-433", "FZ-385", "FZ-380"],
  net: ["FZ-107", "FZ-108", "FZ-110", "FZ-114", "FZ-106"],
  cctv: ["FZ-179", "FZ-182", "FZ-021", "FZ-004", "FZ-199"],
};
/**
 * The sections that get a reel, in order (three rows of four); a section missing from the
 * catalogue is skipped. The store has twenty sections since A-33, too many for one block.
 */
const REEL_ORDER: readonly string[] = ["cctv", "pc", "net", "audio", "smart", "fire", "access", "dash", "parts", "screens", "peri", "storage"];
const REEL_SIZE = 5;
/** How long one product stays. */
const REEL_MS = 3200;
/** Each reel starts a little after the one before it, so they do not all change at once. */
const REEL_STAGGER_MS = 420;
const SWIPE_PX = 36;

function reelProducts(catalog: SiteCatalog, cat: string): SiteProduct[] {
  const picked = (PICKS[cat] ?? []).flatMap((id) => catalog.byId.get(id) ?? []);
  if (picked.length >= 3) return picked;
  const all = catalog.products.filter((p) => p.cat === cat);
  const step = Math.max(1, Math.floor(all.length / REEL_SIZE));
  return Array.from({ length: Math.min(REEL_SIZE, all.length) }, (_, i) => all[i * step]!);
}

export function Reels({ catalog }: { catalog: SiteCatalog }) {
  const t = useTranslations("Showcase");
  const tSite = useTranslations("Site");
  const cats = useMemo(() => {
    const rank = (id: string) => REEL_ORDER.indexOf(id);
    return [...catalog.cats]
      .filter((c) => rank(c.id) >= 0 && catalog.products.some((p) => p.cat === c.id))
      .sort((a, b) => rank(a.id) - rank(b.id));
  }, [catalog]);

  const ref = useRef<HTMLElement>(null);
  const grid = useRef<HTMLDivElement>(null);
  const opening = useOpening(ref);
  useTour(grid, ref);

  return (
    <section ref={ref} className={`${styles.block} ${styles.blockReels} ${opening}`} aria-label={t("nowShowing")}>
      <Backdrop text={t("nowShowing")} />
      <div className={styles.blockHead}>
        <h2 className={styles.blockTitle}>
          <SplitText text={t("nowShowing")} by="words" />
        </h2>
        <Link href="/products" className={`${styles.pill} ${styles.pillRed}`}>
          {tSite("allProducts")}
          <Arrow />
        </Link>
      </div>
      <div ref={grid} className={styles.reelGrid} style={{ "--n": cats.length } as CSSProperties}>
        {cats.map((c, i) => (
          <ReelCard key={c.id} catalog={catalog} cat={c.id} index={i} />
        ))}
      </div>
    </section>
  );
}

/**
 * One section as a clip of its products: each stays a few seconds, arrives
 * with a pop, and can be opened. The clip waits while the pointer is on the
 * card or the keyboard focus is inside it; the marks under it jump to a
 * product, the arrows and a sideways swipe step through them.
 */
function ReelCard({ catalog, cat, index }: { catalog: SiteCatalog; cat: string; index: number }) {
  const locale = useLocale() as SiteLocale;
  const t = useTranslations("Showcase");
  const tSite = useTranslations("Site");
  const calm = useReducedMotion();
  const ref = useRef<HTMLDivElement>(null);
  const onScreen = useInView(ref, { amount: 0.3 });
  const products = useMemo(() => reelProducts(catalog, cat), [catalog, cat]);
  const count = useMemo(() => catalog.products.filter((p) => p.cat === cat).length, [catalog, cat]);
  /** The product on screen, and the one it replaced (-1 before the first change). */
  const [view, setView] = useState({ at: 0, from: -1 });
  const at = view.at;
  const [held, setHeld] = useState(false);
  const started = useRef(false);
  const drag = useRef<{ id: number; x: number; y: number } | null>(null);
  /** Set by a swipe so the click that ends it does not also open the product. */
  const swiped = useRef(false);
  const playing = onScreen && !held && !calm && products.length > 1;

  useEffect(() => {
    if (!playing) return;
    const wait = REEL_MS + (started.current ? 0 : index * REEL_STAGGER_MS);
    started.current = true;
    const id = window.setTimeout(() => setView((v) => ({ at: (v.at + 1) % products.length, from: v.at })), wait);
    return () => window.clearTimeout(id);
  }, [playing, at, index, products.length]);

  const step = (by: 1 | -1) => setView((v) => ({ at: (v.at + by + products.length) % products.length, from: v.at }));
  const jump = (k: number) => setView((v) => (k === v.at ? v : { at: k, from: v.at }));
  const product = products[at];
  if (!product) return null;
  const section = catalog.cats.find((c) => c.id === cat);
  const name = productName(product, locale);
  const before = view.from >= 0 ? products[view.from] : undefined;
  /** Each change is a different cut, like the films at the top; the cards are offset so neighbours differ. */
  const cut = CUTS[(index + at) % CUTS.length];

  return (
    <div
      ref={ref}
      className={`${styles.pcard} ${playing ? styles.pcardPlaying : ""}`}
      /* Its place in the line: when its panels wipe off and when the highlight reaches it. */
      style={{ "--i": index } as CSSProperties}
      onPointerEnter={(e) => {
        if (e.pointerType === "mouse") setHeld(true);
      }}
      onPointerMove={lean}
      onPointerLeave={(e) => {
        rest(e);
        setHeld(false);
      }}
      onFocus={(e) => {
        if ((e.target as HTMLElement).matches(":focus-visible")) setHeld(true);
      }}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setHeld(false);
      }}
    >
      <Link href={`/products${filtersQuery({ cat })}`} className={styles.pcardHead}>
        <span>
          <span className={styles.vcardTitle}>{labelOf(section, locale)}</span>
          <span className={styles.pcardCount}>
            {count} {t("wallUnit")}
          </span>
        </span>
        <span className={styles.vcardArrow}>
          <Arrow />
        </span>
      </Link>

      <div
        className={styles.pcardStage}
        onPointerDown={(e) => {
          drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
          swiped.current = false;
        }}
        onPointerUp={(e) => {
          const d = drag.current;
          drag.current = null;
          if (!d || d.id !== e.pointerId) return;
          const dx = e.clientX - d.x;
          if (Math.abs(dx) < SWIPE_PX || Math.abs(dx) < Math.abs(e.clientY - d.y) * 1.5) return;
          swiped.current = true;
          step(dx < 0 !== isRtl() ? 1 : -1);
        }}
        onPointerCancel={() => {
          drag.current = null;
        }}
      >
        <span className={styles.pcardZ} aria-hidden="true" />
        {/* Re-keyed with the product, so its arrival plays again each time. */}
        <span key={`ring-${product.id}`} className={styles.pcardRing} aria-hidden="true" />
        {/* Re-keyed too: a glint runs along the line once for each product. */}
        <span key={`line-${product.id}`} className={styles.pcardLine} aria-hidden="true" />
        {/* The cut: a black and a red bar crossing the stage as the product changes. */}
        {before ? <span key={`cut-${product.id}-${view.from}`} className={styles.pcardCut} aria-hidden="true" /> : null}
        <Link
          key={product.id}
          href={`/product/${product.id}`}
          className={`${styles.pcardSlide} ${cut}`}
          aria-label={tSite("viewProduct", { name })}
          draggable={false}
          onClick={(e) => {
            if (!swiped.current) return;
            e.preventDefault();
            swiped.current = false;
          }}
        >
          <span className={styles.pcardPic}>
            <img src={productImage(product.id)} alt="" width={640} height={640} decoding="async" draggable={false} />
          </span>
          <span className={styles.pcardText}>
            <span className={styles.pcardBrand}>{product.brand}</span>
            {/* dir="auto": a name in Latin letters (a laptop's specs) is cut at its own end, also on the Arabic page. */}
            <span className={styles.pcardName} dir="auto">
              {productKind(product, locale)}
            </span>
            <span className={styles.pcardPrice} dir="ltr">
              <RollPrice from={before?.price ?? product.price} to={product.price} /> <small>{tSite("currency")}</small>
            </span>
          </span>
        </Link>
        {products.length > 1 ? (
          <>
            <button type="button" className={`${styles.pcardStep} ${styles.pcardPrev}`} aria-label={t("showPrev")} onClick={() => step(-1)}>
              <Arrow />
            </button>
            <button type="button" className={`${styles.pcardStep} ${styles.pcardNext}`} aria-label={t("showNext")} onClick={() => step(1)}>
              <Arrow />
            </button>
          </>
        ) : null}
      </div>

      {/* One mark per product: the current one fills while its product is on. */}
      <div className={styles.pcardMarks}>
        {products.map((p, k) => (
          <button
            key={p.id}
            type="button"
            className={`${styles.pcardMarkBtn} ${k === at ? styles.pcardMarkOn : ""} ${k < at ? styles.pcardMarkDone : ""}`}
            aria-label={t("showItem", { n: k + 1, total: products.length })}
            aria-current={k === at ? "true" : undefined}
            onClick={() => jump(k)}
          >
            <i key={k === at ? `on-${at}-${playing}` : "off"} />
          </button>
        ))}
      </div>
      <span className={styles.cardShine} data-shine="" aria-hidden="true" />
      <CardFx />
    </div>
  );
}

/** The four ways a new product arrives (Showcase.module.css: .pcutSlide … .pcutFlip). */
const CUTS: readonly string[] = [styles.pcutSlide ?? "", styles.pcutZoom ?? "", styles.pcutPop ?? "", styles.pcutFlip ?? ""];

/**
 * A price that rolls from the last product's price to this one's, like a
 * counter. The exact price is in the page from the start; the roll only plays
 * over it. It changes the text node React made, so React's own updates still
 * find it.
 */
function RollPrice({ from, to }: { from: number; to: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const calm = useReducedMotion();
  useEffect(() => {
    const node = ref.current?.firstChild;
    if (!node || calm || from === to) return;
    const run = animate(from, to, {
      duration: 0.9,
      ease: [0.16, 1, 0.3, 1],
      onUpdate: (v) => {
        node.nodeValue = formatMoney(Math.round(v / 250) * 250);
      },
      onComplete: () => {
        node.nodeValue = formatMoney(to);
      },
    });
    return () => {
      run.stop();
      node.nodeValue = formatMoney(to);
    };
  }, [from, to, calm]);
  return <span ref={ref}>{formatMoney(to)}</span>;
}
