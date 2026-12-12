import { Fragment, useEffect, useMemo, useRef, type CSSProperties } from "react";
import { animate, backOut, circOut, m, useInView, useMotionTemplate, useMotionValue, useReducedMotion, useScroll, useTransform } from "framer-motion";
import { Link } from "@/navigation";
import { useLocale, useTranslations } from "@/i18n/hooks";
import { filtersQuery, formatMoney, productImage, productName, type SiteCatalog, type SiteProduct } from "@/site/catalog";
import { WHATSAPP_DISPLAY, whatsappLink } from "@/site/contact";
import { WhatsAppIcon } from "@/site/icons";
import { Arrow, Backdrop, Magnetic, Marquee, SplitText, usePhone, ZMark } from "./parts";
import { Smoke } from "./Smoke";
import styles from "./Showcase.module.css";

/* ── A cut between two scenes ──────────────────────────────────────────── */

/**
 * The seam between two scenes, crossed by a red bar and a black bar going
 * opposite ways as it passes up the screen — the cut the hero films use
 * between banners, played by the scroll. Takes no room in the page.
 */
export function Slash() {
  const calm = useReducedMotion();
  const ref = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ["start end", "start 0.15"],
  });
  const a = useTransform(scrollYProgress, [0, 1], ["-112%", "112%"]);
  const b = useTransform(scrollYProgress, [0, 1], ["112%", "-112%"]);
  if (calm) return null;
  return (
    <div ref={ref} className={styles.slash} aria-hidden="true">
      <div className={styles.slashClip}>
        <m.span className={styles.slashA} style={{ x: a }} />
        <m.span className={styles.slashB} style={{ x: b }} />
      </div>
    </div>
  );
}

/* ── Two tapes crossing ────────────────────────────────────────────────── */

/** How many times a tape's words repeat in one copy, so a copy is always wider than the screen. */
const TAPE_REPEATS = 5;

/** Two tapes running opposite ways across the page, like the leader of a film reel. Decoration: the words are said elsewhere. */
export function Tapes() {
  const t = useTranslations("Showcase");
  const run = (words: readonly string[]) =>
    Array.from({ length: TAPE_REPEATS }, (_, r) =>
      words.map((w, k) => (
        <Fragment key={`${r}-${k}`}>
          <span className={styles.tapeWord}>{w}</span>
          <ZMark className={styles.tapeZ} />
        </Fragment>
      )),
    );
  return (
    <div className={styles.tapes} aria-hidden="true">
      <Marquee speed={90} className={`${styles.tape} ${styles.tapeRed}`} rowClassName={styles.tapeRow}>
        {run([t("ribbonA"), "FREEZONE"])}
      </Marquee>
      <Marquee speed={-70} className={`${styles.tape} ${styles.tapeInk}`} rowClassName={styles.tapeRow}>
        {run(["FREEZONE", t("ribbonB")])}
      </Marquee>
    </div>
  );
}

/* ── Wall of products ──────────────────────────────────────────────────── */

/** Colours of the smoke behind the closing scene: two reds (red, green, blue from 0 to 1). */
const FINALE_SMOKE = [
  [0.72, 0.0, 0.0],
  [0.98, 0.14, 0.1],
] as const;

const WALL_ROWS = 3;
const WALL_PER_ROW = 14;

/**
 * Products for the wall: the same number from every section in turn, spread
 * evenly through each section's list (so it is not one brand in a row), never
 * one that is out of stock.
 */
function wallProducts(catalog: SiteCatalog, want: number): SiteProduct[] {
  const groups = catalog.cats.map((c) => catalog.products.filter((p) => p.cat === c.id && p.flag !== "out")).filter((g) => g.length > 0);
  if (groups.length === 0) return [];
  const per = Math.ceil(want / groups.length);
  const picked = groups.map((g) => {
    const step = Math.max(1, Math.floor(g.length / per));
    return Array.from({ length: Math.min(per, g.length) }, (_, k) => g[k * step]);
  });
  const out: SiteProduct[] = [];
  for (let k = 0; out.length < want && k < per; k += 1) {
    for (const g of picked) if (g[k] && out.length < want) out.push(g[k]);
  }
  return out;
}

/** A number that counts up from zero the first time it is seen. */
function CountUp({ to }: { to: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const seen = useInView(ref, { once: true, amount: 0.6 });
  const calm = useReducedMotion();

  useEffect(() => {
    const el = ref.current;
    if (!el || !seen || calm) return;
    const run = animate(0, to, {
      duration: 1.8,
      ease: [0.16, 1, 0.3, 1],
      onUpdate: (v) => {
        el.textContent = String(Math.round(v));
      },
    });
    return () => run.stop();
  }, [seen, to, calm]);

  /* The real number is in the page from the start; the count only replays it. */
  return <span ref={ref}>{to}</span>;
}

/**
 * A wall of product pictures in three bands that never stop (faster while the
 * page scrolls, slower under the pointer), seen at an angle that straightens as
 * the page moves. In front of it, how many products the store lists and the way
 * to all of them. Every tile opens its product with a click or tap; the tiles
 * are a moving picture of the catalogue, so they are kept out of the Tab order
 * and away from screen readers — the button in front is the way in for those.
 */
export function Wall({ catalog }: { catalog: SiteCatalog }) {
  const t = useTranslations("Showcase");
  const tSite = useTranslations("Site");
  const locale = useLocale();
  const calm = useReducedMotion();
  const ref = useRef<HTMLElement>(null);
  const rows = useMemo(() => {
    const all = wallProducts(catalog, WALL_ROWS * WALL_PER_ROW);
    return Array.from({ length: WALL_ROWS }, (_, r) => all.filter((_, k) => k % WALL_ROWS === r));
  }, [catalog]);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start end", "end start"] });
  const tilt = useTransform(scrollYProgress, [0, 0.5, 1], [34, 16, 4]);
  const turn = useTransform(scrollYProgress, [0, 1], [-9, -3]);
  const zoom = useTransform(scrollYProgress, [0, 0.5, 1], [1.22, 1.08, 1]);
  /* On a phone the wall turns but does not tilt back: a plane tilted in depth
     made Safari keep each moving band whole at full resolution (ASSUMPTIONS A-37). */
  const phone = usePhone();

  return (
    <section ref={ref} id="offers" className={styles.wall} aria-label={t("wallLabel")}>
      <m.div
        className={styles.wallPlane}
        aria-hidden="true"
        style={calm ? undefined : phone ? { rotateZ: turn, scale: zoom } : { rotateX: tilt, rotateZ: turn, scale: zoom }}
      >
        {rows.map((row, r) => (
          <Marquee key={r} speed={(r % 2 ? -1 : 1) * (46 + r * 12)} className={styles.wallBand} rowClassName={styles.wallRow}>
            {row.map((p) => (
              <Link key={p.id} href={`/product/${p.id}`} className={styles.tile} tabIndex={-1} title={productName(p, locale)}>
                <img src={productImage(p.id, "small")} alt="" width={320} height={320} loading="lazy" decoding="async" />
                <span className={styles.tilePrice} dir="ltr">
                  {formatMoney(p.price)} <small>{tSite("currency")}</small>
                </span>
              </Link>
            ))}
          </Marquee>
        ))}
      </m.div>
      {/* Two red stage lights wandering over the wall. */}
      <span className={styles.wallLight} aria-hidden="true" />
      <div className={styles.wallShade} aria-hidden="true" />
      <div className={styles.wallBadge}>
        <span className={styles.wallRing} aria-hidden="true" />
        <span className={styles.wallCount}>
          <CountUp to={catalog.products.length} />
        </span>
        <span className={styles.wallUnit}>{t("wallUnit")}</span>
        <Magnetic>
          <Link href="/products" className={`${styles.pill} ${styles.pillRed}`}>
            {t("browse")}
            <Arrow />
          </Link>
        </Magnetic>
      </div>
    </section>
  );
}

/* ── Brands, as logos ──────────────────────────────────────────────────── */

type LogoFile = {
  file: string;
  /** Height against the band's base size (wide marks are set lower). */ em: number;
  /** Coloured file shown in one ink. */ ink?: boolean;
};

/** Logo files in the site, by brand name as the catalogue writes it. A brand without one is set in type. */
const LOGO_FILES: Record<string, LogoFile> = {
  Hikvision: { file: "/home-v2/brands/hikvision.webp", em: 1.15 },
  EZVIZ: { file: "/home-v2/brands/ezviz.webp", em: 2 },
  Sunell: { file: "/home-v2/brands/sunell.webp", em: 2.5 },
  Lenovo: { file: "/home-v2/brands/lenovo.svg", em: 2 },
  ASUS: { file: "/home-v2/brands/asus.svg", em: 1.25 },
  MSI: { file: "/home-v2/brands/msi.svg", em: 2.9 },
  HP: { file: "/home-v2/brands/hp.svg", em: 2.4 },
  Apple: { file: "/brands/apple.svg", em: 2.4, ink: true },
  Dell: { file: "/brands/dell.svg", em: 2.5, ink: true },
  Grandstream: { file: "/home-v2/brands/grandstream.webp", em: 2.3 },
  Epson: { file: "/home-v2/brands/epson.svg", em: 1.1 },
  PlayStation: { file: "/home-v2/brands/playstation.svg", em: 2 },
};

/** Brands the showroom supplies on request that the catalogue does not list: their logos open the contact page. */
const ON_REQUEST = ["Grandstream", "Epson", "PlayStation"] as const;

/** How many brands ride the two bands: those with a logo first, then the ones with the most products. */
const BAND_BRANDS = 40;

/**
 * The store's brands as logos, in two bands running opposite ways: those with a
 * logo file, then the brands with the most products (there are over two hundred
 * since A-33 — all of them made two bands some 60,000 px long; the count beside
 * the title still counts every one). A catalogue brand opens its products; a
 * brand supplied on request opens the contact page with the question started.
 */
export function Logos({ catalog }: { catalog: SiteCatalog }) {
  const t = useTranslations("Showcase");
  const tHome = useTranslations("HomeV2");
  const rows = useMemo(() => {
    const many = new Map<string, number>();
    for (const p of catalog.products) if (p.brand) many.set(p.brand, (many.get(p.brand) ?? 0) + 1);
    const listed = catalog.brands
      .filter(Boolean)
      .sort((a, b) => Number(Boolean(LOGO_FILES[b])) - Number(Boolean(LOGO_FILES[a])) || (many.get(b) ?? 0) - (many.get(a) ?? 0))
      .slice(0, BAND_BRANDS)
      .map((name) => ({ name, listed: true }));
    const all = [...listed, ...ON_REQUEST.filter((name) => !catalog.brands.includes(name)).map((name) => ({ name, listed: false }))];
    return [all.filter((_, k) => k % 2 === 0), all.filter((_, k) => k % 2 === 1)];
  }, [catalog]);
  const count = catalog.brands.filter(Boolean).length;

  return (
    <section id="brands" className={styles.logos} aria-label={t("brandsTitle")}>
      <Backdrop text={t("brandsTitle")} />
      <div className={styles.logosHead}>
        <h2 className={styles.logosTitle}>
          <SplitText text={t("brandsTitle")} by="words" />
        </h2>
        <span className={styles.logosCount} aria-hidden="true">
          <CountUp to={count} />
        </span>
      </div>
      {rows.map((row, r) => (
        <Marquee key={r} speed={r ? -58 : 66} className={styles.logoBand} rowClassName={styles.logoRow}>
          {row.map((b) => {
            const logo = LOGO_FILES[b.name];
            return (
              <Link
                key={b.name}
                href={b.listed ? `/products${filtersQuery({ brand: b.name })}` : `/contact?ask=${encodeURIComponent(b.name)}`}
                className={styles.logo}
                aria-label={tHome(b.listed ? "brandView" : "brandAsk", { name: b.name })}
              >
                {logo ? (
                  <img
                    src={logo.file}
                    alt=""
                    loading="lazy"
                    decoding="async"
                    className={logo.ink ? styles.logoInk : undefined}
                    style={{ "--em": logo.em } as CSSProperties}
                  />
                ) : (
                  <span className={styles.wordmark}>{b.name}</span>
                )}
              </Link>
            );
          })}
        </Marquee>
      ))}
    </section>
  );
}

/* ── Aswar ─────────────────────────────────────────────────────────────── */

/** How long the Aswar scene takes to play. */
const ASWAR_PLAY_S = 3.6;

/**
 * The Aswar scene. It plays by itself each time it comes on screen: the blue
 * stage comes into focus, the logo lights up, the two cameras fly in and settle
 * over the recorder, a light crosses, and the one line and its button arrive.
 */
export function Aswar() {
  const t = useTranslations("Showcase");
  const calm = useReducedMotion();
  const ref = useRef<HTMLElement>(null);
  /** 0 → 1 over a few seconds each time the scene comes on screen (it used to follow the scroll). */
  const q = useMotionValue(0);
  const seen = useInView(ref, { amount: 0.45 });
  useEffect(() => {
    if (calm) return;
    if (!seen) {
      q.set(0);
      return;
    }
    const run = animate(q, 1, { duration: ASWAR_PLAY_S, ease: "linear" });
    return () => run.stop();
  }, [seen, calm, q]);
  const setScale = useTransform(q, [0, 0.7], [1.42, 1]);
  const setBlur = useTransform(q, [0, 0.42], [14, 0]);
  const setLight = useTransform(q, [0, 0.42], [0.45, 1]);
  const setFilter = useMotionTemplate`blur(${setBlur}px) brightness(${setLight})`;
  const logoShow = useTransform(q, [0.22, 0.4], [0, 1]);
  const logoRise = useTransform(q, [0.22, 0.44], [46, 0]);
  const aX = useTransform(q, [0.3, 0.62], ["-190%", "0%"], { ease: circOut });
  const aTurn = useTransform(q, [0.3, 0.62], [-26, 0], { ease: circOut });
  const aShow = useTransform(q, [0.3, 0.4], [0, 1]);
  const bY = useTransform(q, [0.42, 0.72], ["-260%", "0%"], { ease: backOut });
  const bTurn = useTransform(q, [0.42, 0.72], [24, 0]);
  const bShow = useTransform(q, [0.42, 0.5], [0, 1]);
  const arc = useTransform(q, [0.6, 0.72, 0.95], [0, 1, 0.4]);
  const textShow = useTransform(q, [0.62, 0.8], [0, 1]);
  const textRise = useTransform(q, [0.62, 0.84], [40, 0]);
  const goShow = useTransform(q, [0.78, 0.92], [0, 1]);
  const goPop = useTransform(q, [0.78, 0.94], [0.7, 1], { ease: backOut });

  return (
    <section ref={ref} className={`${styles.aswar} ${calm ? styles.aswarCalm : ""}`}>
      <div className={styles.aswarStage}>
        <m.div className={styles.aswarSet} style={calm ? undefined : { scale: setScale, filter: setFilter }}>
          <img src="/home-v2/hero/4-aswar_wide.webp" alt="" width={3692} height={724} loading="lazy" decoding="async" />
        </m.div>
        <m.img
          className={styles.aswarArc}
          src="/home-v2/hero/4-aswar_garc.webp"
          alt=""
          width={780}
          height={520}
          loading="lazy"
          decoding="async"
          style={calm ? undefined : { opacity: arc }}
        />
        <m.img
          className={styles.aswarLogo}
          src="/home-v2/hero/4-aswar_tlogo.webp"
          alt="Aswar"
          width={519}
          height={190}
          loading="lazy"
          decoding="async"
          style={calm ? undefined : { opacity: logoShow, y: logoRise }}
        />
        <span className={styles.aswarScan} aria-hidden="true" />
        <div className={styles.aswarCams} role="img" aria-label={t("dealerArt")}>
          <m.div className={`${styles.aswarCam} ${styles.aswarCamA}`} style={calm ? undefined : { x: aX, rotate: aTurn, opacity: aShow }}>
            <img src="/home-v2/hero/4-aswar_ma.webp" alt="" width={609} height={463} loading="lazy" decoding="async" />
          </m.div>
          <m.div className={`${styles.aswarCam} ${styles.aswarCamB}`} style={calm ? undefined : { y: bY, rotate: bTurn, opacity: bShow }}>
            <img src="/home-v2/hero/4-aswar_mb.webp" alt="" width={301} height={350} loading="lazy" decoding="async" />
          </m.div>
        </div>
        <div className={styles.aswarText}>
          <m.div style={calm ? undefined : { opacity: textShow, y: textRise }}>
            <span className={styles.kicker}>{t("dealerKicker")}</span>
            <h2 className={styles.aswarTitle}>{t("dealerTitle")}</h2>
          </m.div>
          <m.div style={calm ? undefined : { opacity: goShow, scale: goPop }}>
            <Magnetic>
              <Link href={`/products${filtersQuery({ cat: "cctv" })}`} className={`${styles.pill} ${styles.pillWhite}`}>
                {t("dealerLink")}
                <Arrow />
              </Link>
            </Magnetic>
          </m.div>
        </div>
      </div>
    </section>
  );
}

/* ── Projects ──────────────────────────────────────────────────────────── */

/**
 * Projects: the photo opens like a lens — a circle widening from its middle —
 * while the camera pulls back. One button opens the contact page on its
 * project-quote form, the other the projects page.
 */
export function Projects() {
  const t = useTranslations("HomeV2");
  const tWorks = useTranslations("Works");
  const calm = useReducedMotion();
  const ref = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start end", "end start"] });
  const iris = useTransform(scrollYProgress, [0.08, 0.5], [9, 78]);
  const clip = useMotionTemplate`circle(${iris}% at 50% 50%)`;
  const zoom = useTransform(scrollYProgress, [0.08, 0.7], [1.45, 1]);
  const drift = useTransform(scrollYProgress, [0, 1], ["-4%", "4%"]);

  return (
    <section ref={ref} id="solutions" className={styles.projects}>
      <m.div className={styles.projectsLens} style={calm ? undefined : { clipPath: clip }}>
        <m.img
          className={styles.projectsImg}
          src="/home-v2/projects/sunell-pole.webp"
          alt={t("projectsImageAlt")}
          width={1843}
          height={576}
          loading="lazy"
          decoding="async"
          style={calm ? undefined : { scale: zoom, x: drift }}
        />
        <div className={styles.projectsShade} aria-hidden="true" />
        <div className={styles.projectsText}>
          <span className={styles.kicker}>{t("projectsEyebrow")}</span>
          <h2 className={styles.projectsTitle}>
            <SplitText text={t("projectsTitle")} by="words" />
          </h2>
          <div className={styles.projectsGo}>
            <Magnetic>
              <Link href="/contact?topic=quote" className={`${styles.pill} ${styles.pillWhite}`}>
                {t("projectsCta")}
                <Arrow />
              </Link>
            </Magnetic>
            <Link href="/projects" className={`${styles.pill} ${styles.pillLine}`}>
              {tWorks("allProjects")}
              <Arrow />
            </Link>
          </div>
        </div>
      </m.div>
    </section>
  );
}

/* ── The end ───────────────────────────────────────────────────────────── */

/** Lettering set on a circle around the WhatsApp button. Latin on purpose: it is laid out along a path. */
const SEAL_TEXT = "WHATSAPP · FREEZONE · WHATSAPP · FREEZONE · ";

/**
 * The closing scene: red, with the Z rising into it as the page arrives, rings
 * going out from a round WhatsApp button, and the number under it.
 */
export function Finale() {
  const t = useTranslations("Showcase");
  const tSite = useTranslations("Site");
  const calm = useReducedMotion();
  const ref = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start end", "end end"] });
  const shown = useTransform(scrollYProgress, [0.1, 0.8], [100, 0]);
  const cut = useMotionTemplate`inset(${shown}% 0% 0% 0%)`;
  const grow = useTransform(scrollYProgress, [0, 1], [1.3, 1]);
  const wa = whatsappLink(tSite("waHello"));

  return (
    <section ref={ref} className={styles.finale}>
      <Smoke from={FINALE_SMOKE[0]} to={FINALE_SMOKE[1]} className={styles.smoke} />
      <m.div className={styles.finaleZ} aria-hidden="true" style={calm ? undefined : { clipPath: cut, scale: grow }}>
        <ZMark />
      </m.div>
      <div className={styles.finaleCore}>
        <div className={styles.seal}>
          <span className={styles.sealRing} aria-hidden="true" />
          <span className={`${styles.sealRing} ${styles.sealRingB}`} aria-hidden="true" />
          <span className={`${styles.sealRing} ${styles.sealRingC}`} aria-hidden="true" />
          <svg className={styles.sealText} viewBox="0 0 200 200" aria-hidden="true" focusable="false">
            <defs>
              <path id="fz-seal" d="M100,100 m-84,0 a84,84 0 1,1 168,0 a84,84 0 1,1 -168,0" />
            </defs>
            <text>
              <textPath href="#fz-seal">{SEAL_TEXT}</textPath>
            </text>
          </svg>
          <Magnetic>
            <a href={wa} target="_blank" rel="noopener noreferrer" className={styles.sealGo} aria-label={t("ctaWhatsApp")}>
              <WhatsAppIcon size={54} />
            </a>
          </Magnetic>
        </div>
        <h2 className={styles.finaleTitle}>
          <SplitText text={t("ctaTitle")} by="words" />
        </h2>
        <a href={wa} target="_blank" rel="noopener noreferrer" className={styles.finalePhone} dir="ltr">
          {WHATSAPP_DISPLAY}
        </a>
        <Link href="/contact" className={styles.finaleLink}>
          {t("ctaContact")}
          <Arrow />
        </Link>
      </div>
    </section>
  );
}
