import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { m, useInView, useMotionValueEvent, useReducedMotion, useScroll, useSpring, useTransform, useVelocity } from "framer-motion";
import { Link } from "@/navigation";
import { useLocale, useTranslations } from "@/i18n/hooks";
import { filtersQuery, labelOf, productImage, type SiteCatalog } from "@/site/catalog";
import { scrollToTarget } from "@/site/smooth";
import { Arrow } from "./parts";
import { Z_BOX, Z_PATH } from "./ZMark";
import styles from "./Showcase.module.css";

/**
 * One picture on a section's poster. Positions are the picture's centre, in % of
 * the poster, measured from the side reading starts on; sizes are the picture's
 * width in % of the poster's width. `wide` is for a poster wider than tall
 * (desktop), `tall` for the upright poster of a phone.
 */
type Art = {
  src: string;
  /** Natural size, so the box is reserved before the picture arrives. */
  w: number;
  h: number;
  wide: [x: number, y: number, size: number];
  tall: [x: number, y: number, size: number];
  /** How far it shifts against the poster as the reel moves (nearer things move more). */
  depth: number;
  /** A catalogue photo on white: "blend" lets a light poster show through its white, "tile" sets it in a white card. */
  as?: "blend" | "tile";
  /** Tilt of a tile, degrees. */
  tilt?: number;
};

type Poster = {
  /** dark / light: a set or a plain ground with cut-outs · photo: one picture fills it · red, ink: catalogue photos as white cards. */
  tone: "dark" | "light" | "photo" | "red" | "ink";
  /** Picture filling the poster. */
  bg?: string;
  /** Which part of that picture stays in view when it is cropped. */
  focus?: string;
  art: Art[];
};

const HERO = "/home-v2/hero/";
const CUT = "/home-v2/sections/";

/** The poster of each catalogue section, by section id. A section without one gets a plain light poster. */
const POSTERS: Record<string, Poster> = {
  cctv: {
    tone: "dark",
    bg: `${HERO}1-sunell_wide.webp`,
    focus: "50% 60%",
    art: [
      { src: `${HERO}1-sunell_ma.webp`, w: 579, h: 450, wide: [32, 45, 33], tall: [48, 27, 66], depth: 5 },
      { src: `${HERO}1-sunell_mc.webp`, w: 210, h: 333, wide: [58, 40, 14], tall: [22, 56, 28], depth: 9 },
      { src: `${HERO}1-sunell_md.webp`, w: 620, h: 305, wide: [80, 58, 33], tall: [64, 58, 62], depth: 13 },
    ],
  },
  net: { tone: "photo", bg: "/home-v2/promos/networking.webp", focus: "50% 70%", art: [] },
  smart: {
    tone: "light",
    art: [
      { src: `${CUT}smart_0.webp`, w: 379, h: 374, wide: [40, 44, 27], tall: [36, 30, 58], depth: 5 },
      { src: `${CUT}smart_2.webp`, w: 211, h: 214, wide: [64, 60, 19], tall: [70, 56, 40], depth: 12 },
      { src: `${CUT}smart_1.webp`, w: 224, h: 264, wide: [84, 38, 17], tall: [74, 22, 34], depth: 8 },
    ],
  },
  audio: {
    tone: "light",
    art: [
      { src: productImage("FZ-151"), w: 640, h: 640, wide: [42, 44, 31], tall: [36, 28, 62], depth: 5, as: "blend" },
      { src: productImage("FZ-323"), w: 640, h: 640, wide: [67, 52, 27], tall: [70, 50, 52], depth: 12, as: "blend" },
      { src: productImage("FZ-161"), w: 640, h: 640, wide: [87, 36, 21], tall: [28, 60, 44], depth: 8, as: "blend" },
    ],
  },
  pc: {
    tone: "dark",
    bg: `${HERO}3-rog_wide.webp`,
    focus: "64% 50%",
    art: [
      { src: `${HERO}3-rog_ma.webp`, w: 407, h: 314, wide: [38, 42, 31], tall: [50, 26, 72], depth: 6 },
      { src: `${HERO}3-rog_mb.webp`, w: 341, h: 277, wide: [64, 57, 26], tall: [30, 56, 54], depth: 13 },
      { src: `${HERO}3-rog_mc.webp`, w: 299, h: 229, wide: [85, 36, 22], tall: [72, 60, 48], depth: 9 },
    ],
  },
  fire: { tone: "photo", bg: "/home-v2/promos/alarm.webp", focus: "70% 60%", art: [] },
  access: {
    tone: "red",
    art: [
      { src: productImage("FZ-127"), w: 640, h: 640, wide: [42, 46, 25], tall: [34, 30, 52], depth: 5, as: "tile", tilt: -7 },
      { src: productImage("FZ-129"), w: 640, h: 640, wide: [64, 50, 25], tall: [66, 44, 52], depth: 12, as: "tile", tilt: 4 },
      { src: productImage("FZ-128"), w: 640, h: 640, wide: [85, 42, 20], tall: [34, 62, 40], depth: 8, as: "tile", tilt: 10 },
    ],
  },
  dash: {
    tone: "ink",
    art: [
      { src: productImage("FZ-171"), w: 640, h: 640, wide: [42, 46, 27], tall: [36, 30, 56], depth: 5, as: "tile", tilt: -6 },
      { src: productImage("FZ-172"), w: 640, h: 640, wide: [66, 52, 24], tall: [68, 46, 50], depth: 12, as: "tile", tilt: 5 },
      { src: productImage("FZ-170"), w: 640, h: 640, wide: [86, 36, 19], tall: [32, 62, 40], depth: 8, as: "tile", tilt: -10 },
    ],
  },
};

/** The order the posters pass in: dark, picture, light… so no two alike follow each other. */
const ORDER = ["cctv", "net", "smart", "audio", "pc", "fire", "access", "dash"];

/** In the Z gate's drawing (1600 × 1000), the letter starts this many times its outline's size… */
const Z_SCALE = 2.7;
/** …and grows by this factor, by which point the whole screen is inside it. */
const Z_GROW = 110;
/** Page scrolled per pixel the reel travels sideways. */
const PACE = 0.62;

/**
 * The store's sections as a reel of posters that travels sideways while the
 * page scrolls down. It opens with the Z gate: a red screen with the logo's Z
 * cut out of it; scrolling, the Z comes toward the viewer until the screen is
 * through it and the reel is in front.
 *
 * Every poster is a picture and one small label (the section's name, how many
 * products, an arrow) — the whole poster is the link. Names and counts come from
 * the catalogue.
 *
 * With "reduce motion" there is no gate and nothing is pinned: the posters sit
 * in a row that is scrolled sideways by hand.
 */
export function Reel({ catalog }: { catalog: SiteCatalog }) {
  const t = useTranslations("Showcase");
  const tSite = useTranslations("Site");
  const locale = useLocale();
  const calm = useReducedMotion();
  const wrap = useRef<HTMLElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const hole = useRef<SVGGElement>(null);
  const curtain = useRef<SVGSVGElement>(null);
  /** How far the reel has to travel, and how much scrolling the gate takes, both in px. */
  const [travel, setTravel] = useState(0);
  const [gateLen, setGateLen] = useState(600);
  /** True once the gate is (nearly) open: the first posters play their entrance. */
  const [open, setOpen] = useState(false);

  const posters = useMemo(() => {
    const count = new Map<string, number>();
    for (const p of catalog.products) count.set(p.cat, (count.get(p.cat) ?? 0) + 1);
    const ids = [...ORDER.filter((id) => catalog.catById.has(id)), ...catalog.cats.map((c) => c.id).filter((id) => !ORDER.includes(id))];
    return ids.map((id) => ({
      id,
      name: labelOf(catalog.catById.get(id), locale),
      count: count.get(id) ?? 0,
      spec: POSTERS[id] ?? ({ tone: "light", art: [] } satisfies Poster),
    }));
  }, [catalog, locale]);

  useEffect(() => {
    const s = stage.current;
    const tr = track.current;
    if (!s || !tr) return;
    const measure = () => {
      setTravel(Math.max(0, tr.scrollWidth - s.clientWidth));
      setGateLen(Math.round(s.clientHeight * 0.85));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(s);
    ro.observe(tr);
    return () => ro.disconnect();
  }, [posters.length]);

  const total = gateLen + travel * PACE;
  const gateEnd = total > 0 ? gateLen / total : 0.2;
  const { scrollYProgress } = useScroll({ target: wrap, offset: ["start 63px", "end end"] });
  const gate = useTransform(scrollYProgress, [0, gateEnd], [0, 1]);
  const run = useTransform(scrollYProgress, [gateEnd, 1], [0, 1]);
  /** Reading direction decides which way the reel travels. */
  const side = locale === "ar" ? 1 : -1;
  const x = useTransform(run, (v) => v * travel * side);
  const veil = useTransform(gate, [0.45, 1], [1, 0]);
  const rings = useTransform(gate, [0, 0.22], [1, 0]);
  /** The reel leans into its movement. */
  const lean = useSpring(useTransform(useVelocity(run), [-1.2, 1.2], [5 * side, -5 * side], { clamp: true }), { stiffness: 140, damping: 26 });

  const setGate = (v: number) => {
    const g = hole.current;
    if (!g) return;
    const s = Z_SCALE * Math.exp(Math.log(Z_GROW) * Math.pow(v, 1.25));
    g.setAttribute("transform", `translate(800 500) scale(${s.toFixed(4)}) translate(${-Z_BOX.cx} ${-Z_BOX.cy})`);
    if (curtain.current) curtain.current.style.visibility = v >= 0.995 ? "hidden" : "visible";
  };
  useMotionValueEvent(gate, "change", (v) => {
    setGate(v);
    setOpen((was) => (was ? v > 0.5 : v > 0.72));
  });
  useEffect(() => {
    setGate(gate.get());
    /* Runs once the drawing is in the page; later changes come through the event above. */
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /**
   * The reel is moved by the page's scroll, so a poster reached with the Tab key
   * may be off to the side: scroll the page to where that poster is in front.
   */
  const bringIntoView = (e: React.FocusEvent<HTMLDivElement>) => {
    const el = e.target as HTMLElement;
    const w = wrap.current;
    const s = stage.current;
    const tr = track.current;
    if (calm || !w || !s || !tr || !el.matches(":focus-visible")) return;
    const card = el.closest<HTMLElement>("[data-card]") ?? el;
    const fromStart = side < 0 ? card.offsetLeft : tr.scrollWidth - (card.offsetLeft + card.offsetWidth);
    const want = Math.min(travel, Math.max(0, fromStart + card.offsetWidth / 2 - s.clientWidth / 2));
    scrollToTarget(Math.round(w.getBoundingClientRect().top + window.scrollY - 63 + gateLen + want * PACE));
  };

  const n = posters.length;
  const total8 = String(n).padStart(2, "0");

  return (
    <section
      ref={wrap}
      className={`${styles.reel} ${calm ? styles.reelCalm : ""} ${open || calm ? styles.reelOpen : ""}`}
      aria-label={t("sectionsTitle")}
      style={calm ? undefined : ({ "--reel-run": `${Math.round(total)}px` } as CSSProperties)}
    >
      {/* The header's "sections" link comes here: past the gate, the first posters in view. */}
      <span id="categories" className={styles.reelAnchor} style={{ top: calm ? 0 : gateLen + 24 }} />
      <div ref={stage} className={styles.reelStage}>
        <m.div
          ref={track}
          className={styles.reelTrack}
          style={calm ? undefined : ({ x, skewX: lean, "--p": run, "--n1": n - 1 } as unknown as CSSProperties)}
          onFocus={bringIntoView}
        >
          <div className={styles.lead}>
            <span className={styles.leadNo}>{total8}</span>
            <h2 className={styles.leadTitle}>{t("sectionsTitle")}</h2>
            <span className={styles.leadArrow} aria-hidden="true">
              <Arrow size={30} />
            </span>
          </div>
          {posters.map((p, i) => (
            <PosterCard key={p.id} index={i} id={p.id} name={p.name} count={tSite("itemsCount", { count: p.count })} spec={p.spec} eager={i === 0} />
          ))}
          <Link href="/products" className={styles.tail} data-card="">
            <span className={styles.tailNo}>{catalog.products.length}</span>
            <span className={styles.tailText}>{tSite("allProducts")}</span>
            <span className={styles.tailGo} aria-hidden="true">
              <Arrow size={26} />
            </span>
          </Link>
        </m.div>

        {calm ? null : (
          <>
            <span className={styles.reelBar} aria-hidden="true">
              <m.span className={styles.reelBarFill} style={{ scaleX: run }} />
            </span>
            <m.span className={styles.gateVeil} style={{ opacity: veil }} aria-hidden="true" />
            <m.div className={styles.gateRings} style={{ opacity: rings }} aria-hidden="true">
              <span />
              <span />
              <span />
            </m.div>
            <svg
              ref={curtain}
              className={styles.gate}
              viewBox="0 0 1600 1000"
              preserveAspectRatio="xMidYMid slice"
              aria-hidden="true"
              focusable="false"
            >
              <defs>
                <mask id="fz-gate" maskUnits="userSpaceOnUse" x="0" y="0" width="1600" height="1000">
                  <rect width="1600" height="1000" fill="#fff" />
                  <g ref={hole}>
                    <path d={Z_PATH} fill="#000" />
                  </g>
                </mask>
              </defs>
              <rect width="1600" height="1000" fill="#c90000" mask="url(#fz-gate)" />
            </svg>
          </>
        )}
      </div>
    </section>
  );
}

function PosterCard({
  index,
  id,
  name,
  count,
  spec,
  eager,
}: {
  index: number;
  id: string;
  name: string;
  count: string;
  spec: Poster;
  eager: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const seen = useInView(ref, { amount: 0.3 });
  /** The poster leans toward the mouse and a soft light follows it (set as CSS variables — no re-render). */
  const lean = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== "mouse") return;
    const r = e.currentTarget.getBoundingClientRect();
    const px = (e.clientX - r.left) / r.width;
    const py = (e.clientY - r.top) / r.height;
    e.currentTarget.style.setProperty("--ry", `${((px - 0.5) * 7).toFixed(2)}deg`);
    e.currentTarget.style.setProperty("--rx", `${((0.5 - py) * 6).toFixed(2)}deg`);
    e.currentTarget.style.setProperty("--mx", `${(px * 100).toFixed(1)}%`);
    e.currentTarget.style.setProperty("--my", `${(py * 100).toFixed(1)}%`);
  };
  const rest = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.style.setProperty("--ry", "0deg");
    e.currentTarget.style.setProperty("--rx", "0deg");
  };

  return (
    <div
      ref={ref}
      data-card=""
      className={`${styles.poster} ${styles[`tone_${spec.tone}`]} ${seen ? styles.posterOn : ""}`}
      style={{ "--i": index } as CSSProperties}
      onPointerMove={lean}
      onPointerLeave={rest}
    >
      <Link href={`/products${filtersQuery({ cat: id })}`} className={styles.posterLink}>
        {spec.bg ? (
          <span className={styles.posterBg}>
            <img src={spec.bg} alt="" decoding="async" loading={eager ? "eager" : "lazy"} style={{ objectPosition: spec.focus }} />
          </span>
        ) : (
          <span className={styles.posterGround} aria-hidden="true" />
        )}
        {spec.art.map((a, k) => (
          <span
            key={a.src}
            className={`${styles.art} ${a.as === "tile" ? styles.artTile : ""} ${a.as === "blend" ? styles.artBlend : ""}`}
            style={
              {
                "--x": `${a.wide[0]}%`,
                "--y": `${a.wide[1]}%`,
                "--s": a.wide[2],
                "--tx": `${a.tall[0]}%`,
                "--ty": `${a.tall[1]}%`,
                "--ts": a.tall[2],
                "--depth": a.depth,
                "--k": k,
                "--tilt": `${a.tilt ?? 0}deg`,
              } as CSSProperties
            }
          >
            <span className={styles.artIn}>
              <img src={a.src} alt="" width={a.w} height={a.h} decoding="async" loading={eager ? "eager" : "lazy"} />
            </span>
          </span>
        ))}
        <span className={styles.posterShine} aria-hidden="true" />
        <span className={styles.posterLabel}>
          <span className={styles.posterText}>
            <span className={styles.posterName}>{name}</span>
            <span className={styles.posterCount}>{count}</span>
          </span>
          <span className={styles.posterGo} aria-hidden="true">
            <Arrow size={22} />
          </span>
        </span>
      </Link>
    </div>
  );
}
