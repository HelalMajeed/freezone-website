import { createContext, Fragment, useContext, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import {
  domAnimation,
  LazyMotion,
  m,
  useInView,
  useMotionTemplate,
  useMotionValue,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
  type MotionValue,
} from "framer-motion";
import { Link } from "@/navigation";
import { useLocale, useTranslations } from "@/i18n/hooks";
import {
  filtersQuery,
  formatMoney,
  labelOf,
  plainText,
  productImage,
  productKind,
  useCatalog,
  type SiteCatalog,
  type SiteLocale,
  type SiteProduct,
} from "@/site/catalog";
import { whatsappLink } from "@/site/contact";
import { WhatsAppIcon } from "@/site/icons";
import { Arrow, Magnetic, RollText, SplitText, ZMark } from "./parts";
import styles from "./Showcase.module.css";

/**
 * The home page: one long, scroll-led page that introduces the showroom and
 * leads into the store. Every figure and name on it comes from the catalogue
 * (src/site/data) — sections, brands, counts, the latest products. Motion is
 * framer-motion; the eased wheel scrolling is Lenis (src/site/SmoothScroll.tsx).
 * With "reduce motion" on, everything is simply in place.
 */

const EASE = [0.19, 1, 0.22, 1] as const;

/* ── Hero ──────────────────────────────────────────────────────────────── */

/**
 * Product cut-outs circling the Z. `ring` 0 is the inner circle, 1 the outer;
 * `a` is where on the circle it starts (degrees), `size` its width against the
 * whole orbit. Pictures: public/home-v2/sections (transparent cut-outs).
 */
const ORBIT: readonly { src: string; ring: 0 | 1; a: number; size: number; w: number; h: number }[] = [
  { src: "cctv_1", ring: 0, a: -42, size: 0.2, w: 313, h: 268 },
  { src: "net_1", ring: 0, a: 78, size: 0.14, w: 195, h: 184 },
  { src: "smart_0", ring: 0, a: 198, size: 0.19, w: 379, h: 374 },
  { src: "gaming_2", ring: 1, a: -78, size: 0.25, w: 322, h: 248 },
  { src: "cctv_2", ring: 1, a: -10, size: 0.14, w: 257, h: 402 },
  { src: "net_0", ring: 1, a: 60, size: 0.24, w: 368, h: 260 },
  { src: "smart_2", ring: 1, a: 130, size: 0.16, w: 211, h: 214 },
  { src: "pc_1", ring: 1, a: 204, size: 0.25, w: 328, h: 200 },
];

function Hero() {
  const t = useTranslations("Showcase");
  const locale = useLocale();
  const calm = useReducedMotion();
  const ref = useRef<HTMLElement>(null);
  const onScreen = useInView(ref);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end start"] });
  /** Scrolling away: the orbit grows and fades while the headline lifts faster than the page. */
  const artScale = useTransform(scrollYProgress, [0, 1], [1, 1.28]);
  const artY = useTransform(scrollYProgress, [0, 1], ["0%", "12%"]);
  const artFade = useTransform(scrollYProgress, [0.45, 1], [1, 0]);
  const textY = useTransform(scrollYProgress, [0, 1], ["0%", "-38%"]);
  /** The orbit leans a little away from the mouse. */
  const mx = useMotionValue(0);
  const my = useMotionValue(0);
  const px = useSpring(mx, { stiffness: 50, damping: 16 });
  const py = useSpring(my, { stiffness: 50, damping: 16 });
  const by = locale === "ar" ? "words" : "chars";

  return (
    <section
      ref={ref}
      className={`${styles.hero} ${onScreen ? "" : styles.heroIdle}`}
      onPointerMove={(e) => {
        if (e.pointerType !== "mouse" || calm) return;
        const r = e.currentTarget.getBoundingClientRect();
        mx.set(((e.clientX - r.left) / r.width - 0.5) * -30);
        my.set(((e.clientY - r.top) / r.height - 0.5) * -22);
      }}
    >
      <p className={styles.status}>
        <span className={styles.statusDot} aria-hidden="true" />
        {t("status")}
      </p>

      <m.div
        className={styles.art}
        style={calm ? undefined : { scale: artScale, y: artY, opacity: artFade }}
        role="img"
        aria-label={t("heroArt")}
      >
        <m.div className={styles.artMove} style={calm ? undefined : { x: px, y: py }}>
          <div className={styles.orbit}>
            <span className={`${styles.ringLine} ${styles.ringLineA}`} />
            <span className={`${styles.ringLine} ${styles.ringLineB}`} />
            <span className={`${styles.ringLine} ${styles.ringLineC}`} />
            <span className={styles.glow} />
            <ZMark className={styles.z} />
            {([0, 1] as const).map((ring) => (
              <div key={ring} className={`${styles.ring} ${ring ? styles.ringB : styles.ringA}`}>
                {ORBIT.filter((o) => o.ring === ring).map((o, k) => (
                  <div
                    key={o.src}
                    className={styles.sat}
                    style={{ "--a": `${o.a}deg`, "--w": o.size, "--k": k + ring * 3 } as CSSProperties}
                  >
                    <div className={styles.satIn}>
                      <img src={`/home-v2/sections/${o.src}.webp`} alt="" width={o.w} height={o.h} decoding="async" />
                    </div>
                  </div>
                ))}
              </div>
            ))}
          </div>
        </m.div>
      </m.div>

      <m.div className={styles.heroText} style={calm ? undefined : { y: textY }}>
        <p className={styles.heroTitle}>
          <SplitText text={t("heroA")} by={by} delay={0.15} />
          <SplitText text={t("heroB")} by={by} delay={0.45} className={styles.red} />
        </p>
      </m.div>

      <div className={styles.heroFoot}>
        <span className={styles.cue}>
          <span className={styles.cueLine} aria-hidden="true" />
          {t("scroll")}
        </span>
        <div className={styles.heroSide}>
          <p className={styles.heroNote}>{t("heroNote")}</p>
          <Magnetic>
            <Link href="/products" className={`${styles.pill} ${styles.pillDark}`}>
              <RollText>{t("browse")}</RollText>
              <Arrow />
            </Link>
          </Magnetic>
        </div>
      </div>
    </section>
  );
}

/* ── Who we are ────────────────────────────────────────────────────────── */

/** One word of the introduction: it darkens as the page reaches it. */
function Word({ children, progress, range }: { children: string; progress: MotionValue<number>; range: [number, number] }) {
  const opacity = useTransform(progress, range, [0.14, 1]);
  return <m.span style={{ opacity }}>{children}</m.span>;
}

function Intro() {
  const t = useTranslations("Showcase");
  const calm = useReducedMotion();
  const ref = useRef<HTMLParagraphElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start 0.86", "end 0.52"] });
  const text = t("introText");
  const words = text.split(" ");

  return (
    <section className={styles.intro}>
      <div className={styles.introLabel}>
        <ZMark className={styles.introZ} />
        <span className={styles.kickerPlain}>{t("introKicker")}</span>
        <span className={styles.introTag}>{t("introTag")}</span>
      </div>
      <div className={styles.introBody}>
        {calm ? (
          <p className={styles.introText}>{text}</p>
        ) : (
          <p ref={ref} className={styles.introText}>
            <span className={styles.srOnly}>{text}</span>
            <span aria-hidden="true">
              {words.map((w, i) => (
                <Fragment key={i}>
                  <Word progress={scrollYProgress} range={[i / words.length, Math.min(1, (i + 2) / words.length)]}>
                    {w}
                  </Word>{" "}
                </Fragment>
              ))}
            </span>
          </p>
        )}
        <div className={styles.quoteBox}>
          <blockquote className={styles.quote}>
            <SplitText text={t("quote")} by="words" />
          </blockquote>
          <Link href="/contact" className={styles.textLink}>
            <RollText>{t("quoteLink")}</RollText>
            <Arrow />
          </Link>
        </div>
      </div>
    </section>
  );
}

/* ── Lists with a picture that follows the mouse ───────────────────────── */

const PreviewContext = createContext<{ show: (src: string) => void; hide: () => void }>({
  show: () => undefined,
  hide: () => undefined,
});

/** A section whose rows show their picture beside the mouse while hovered. */
function PreviewArea({ id, className = "", children }: { id?: string; className?: string; children: ReactNode }) {
  const [src, setSrc] = useState<string | null>(null);
  const [on, setOn] = useState(false);
  const mx = useMotionValue(0);
  const my = useMotionValue(0);
  const x = useSpring(mx, { stiffness: 240, damping: 26, mass: 0.5 });
  const y = useSpring(my, { stiffness: 240, damping: 26, mass: 0.5 });
  const api = useMemo(
    () => ({
      show: (next: string) => {
        setSrc(next);
        setOn(true);
      },
      hide: () => setOn(false),
    }),
    [],
  );

  return (
    <section
      id={id}
      className={`${styles.previewArea} ${className}`}
      onPointerMove={(e) => {
        if (e.pointerType !== "mouse") return;
        const r = e.currentTarget.getBoundingClientRect();
        mx.set(e.clientX - r.left);
        my.set(e.clientY - r.top);
      }}
      onPointerLeave={api.hide}
    >
      <PreviewContext.Provider value={api}>{children}</PreviewContext.Provider>
      <m.div className={`${styles.preview} ${on ? styles.previewOn : ""}`} style={{ x, y }} aria-hidden="true">
        {src ? <img src={src} alt="" width={320} height={320} decoding="async" /> : null}
      </m.div>
    </section>
  );
}

function ListRow({
  href,
  index,
  title,
  note,
  count,
  image,
  small,
}: {
  href: string;
  index: number;
  title: string;
  note: string;
  count: string;
  image: string;
  small?: boolean;
}) {
  const preview = useContext(PreviewContext);
  return (
    <m.div
      initial={{ opacity: 0, y: 28 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "0px 0px -6% 0px" }}
      transition={{ duration: 0.7, ease: EASE }}
    >
      <Link
        href={href}
        className={`${styles.row} ${small ? styles.rowSmall : ""}`}
        onPointerEnter={(e: React.PointerEvent) => {
          if (e.pointerType === "mouse") preview.show(image);
        }}
      >
        <span className={styles.rowNum} dir="ltr">
          {String(index).padStart(2, "0")}
        </span>
        <span className={styles.rowTitle}>{title}</span>
        <span className={styles.rowNote}>{note}</span>
        <span className={styles.rowCount}>{count}</span>
        <span className={styles.rowArrow}>
          <Arrow />
        </span>
      </Link>
    </m.div>
  );
}

function SectionHead({ title, count, note }: { title: string; count?: number; note?: string }) {
  const locale = useLocale();
  return (
    <div className={styles.head}>
      <h2 className={styles.h2}>
        <SplitText text={title} by={locale === "ar" ? "words" : "chars"} />
      </h2>
      <span className={styles.headSide}>
        {note ? <span className={styles.headNote}>{note}</span> : null}
        {count !== undefined ? (
          <span className={styles.headCount} dir="ltr">
            ({String(count).padStart(2, "0")})
          </span>
        ) : null}
      </span>
    </div>
  );
}

/** Product sections, largest first, each with its three biggest types and a picture. */
function sectionRows(catalog: SiteCatalog, locale: SiteLocale) {
  return catalog.cats
    .map((c) => {
      const items = catalog.products.filter((p) => p.cat === c.id);
      const types = catalog.subs
        .filter((s) => s.cat === c.id)
        .map((s) => ({ s, n: items.filter((p) => p.sub === s.id).length }))
        .filter((x) => x.n > 0)
        .sort((a, b) => b.n - a.n)
        .slice(0, 3)
        .map((x) => labelOf(x.s, locale));
      const shown = items.find((p) => p.flag !== "out") ?? items[0];
      const title = labelOf(c, locale);
      /** A section with one type named like the section needs no second line. */
      const note = types.length === 1 && types[0] === title ? "" : types.join(" · ");
      return { id: c.id, title, note, count: items.length, image: shown?.id };
    })
    .filter((r) => r.count > 0)
    .sort((a, b) => b.count - a.count);
}

/** Brands, largest first ("other brands" last), each with the sections it covers. */
function brandRows(catalog: SiteCatalog, locale: SiteLocale) {
  return catalog.brands
    .map((b) => {
      const items = catalog.products.filter((p) => p.brand === b);
      const covers = new Map<string, number>();
      for (const p of items) covers.set(p.cat, (covers.get(p.cat) ?? 0) + 1);
      const note = [...covers.entries()]
        .sort((x, y) => y[1] - x[1])
        .slice(0, 2)
        .map(([id]) => labelOf(catalog.catById.get(id), locale))
        .join(" · ");
      return { brand: b, note, count: items.length, image: (items.find((p) => p.flag !== "out") ?? items[0])?.id };
    })
    .filter((r) => r.count > 0)
    .sort((a, b) => Number(a.brand === "") - Number(b.brand === "") || b.count - a.count);
}

function Sections({ catalog }: { catalog: SiteCatalog }) {
  const t = useTranslations("Showcase");
  const tSite = useTranslations("Site");
  const locale = useLocale();
  const rows = useMemo(() => sectionRows(catalog, locale), [catalog, locale]);

  return (
    <PreviewArea id="categories" className={styles.block}>
      <SectionHead title={t("sectionsTitle")} count={rows.length} note={t("sectionsNote")} />
      <div className={styles.list}>
        {rows.map((r, i) => (
          <ListRow
            key={r.id}
            href={`/products${filtersQuery({ cat: r.id })}`}
            index={i + 1}
            title={r.title}
            note={r.note}
            count={tSite("itemsCount", { count: r.count })}
            image={productImage(r.image ?? "", "small")}
          />
        ))}
      </div>
    </PreviewArea>
  );
}

function Brands({ catalog }: { catalog: SiteCatalog }) {
  const t = useTranslations("Showcase");
  const tSite = useTranslations("Site");
  const locale = useLocale();
  const rows = useMemo(() => brandRows(catalog, locale), [catalog, locale]);
  const half = Math.ceil(rows.length / 2);

  return (
    <PreviewArea id="brands" className={styles.block}>
      <SectionHead title={t("brandsTitle")} count={rows.filter((r) => r.brand).length} note={t("brandsNote")} />
      <div className={styles.cols}>
        {[rows.slice(0, half), rows.slice(half)].map((col, c) => (
          <div key={c} className={styles.list}>
            {col.map((r, i) => (
              <ListRow
                key={r.brand || "other"}
                small
                href={`/products${filtersQuery({ brand: r.brand })}`}
                index={c * half + i + 1}
                title={r.brand || tSite("otherBrands")}
                note={r.note}
                count={tSite("itemsCount", { count: r.count })}
                image={productImage(r.image ?? "", "small")}
              />
            ))}
          </div>
        ))}
      </div>
    </PreviewArea>
  );
}

/* ── Latest products ───────────────────────────────────────────────────── */

/** Four products marked new, from different sections where possible. */
function latestProducts(catalog: SiteCatalog): SiteProduct[] {
  const fresh = catalog.products.filter((p) => p.flag === "new");
  const picked: SiteProduct[] = [];
  const seen = new Set<string>();
  for (const p of fresh) {
    if (picked.length === 4) break;
    if (seen.has(p.cat)) continue;
    seen.add(p.cat);
    picked.push(p);
  }
  for (const p of [...fresh, ...catalog.products]) {
    if (picked.length === 4) break;
    if (!picked.includes(p) && p.flag !== "out") picked.push(p);
  }
  return picked;
}

function Latest({ catalog }: { catalog: SiteCatalog }) {
  const t = useTranslations("Showcase");
  const tSite = useTranslations("Site");
  const locale = useLocale();
  const products = useMemo(() => latestProducts(catalog), [catalog]);

  return (
    <section id="offers" className={styles.latest}>
      <SectionHead title={t("latestTitle")} />
      <div className={styles.cards}>
        {products.map((p, i) => (
          <m.div
            key={p.id}
            className={styles.cardWrap}
            initial={{ opacity: 0, y: 48 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: "0px 0px -8% 0px" }}
            transition={{ duration: 0.8, delay: i * 0.08, ease: EASE }}
          >
            <Link href={`/product/${p.id}`} className={styles.card}>
              <span className={styles.cardMedia}>
                <img src={productImage(p.id)} alt="" width={640} height={640} loading="lazy" decoding="async" />
              </span>
              <span className={styles.cardTags}>
                {p.flag === "new" ? <span className={`${styles.tag} ${styles.tagRed}`}>{t("new")}</span> : null}
                {p.brand ? <span className={styles.tag}>{p.brand}</span> : null}
              </span>
              <span className={styles.cardName}>{plainText(productKind(p, locale))}</span>
              {p.model ? (
                <span className={styles.cardModel} dir="ltr">
                  {p.model}
                </span>
              ) : null}
              <span className={styles.cardFoot}>
                <span className={styles.cardPrice}>
                  <span dir="ltr">{formatMoney(p.price)}</span>
                  <span className={styles.cardCur}>{tSite("currency")}</span>
                </span>
                <span className={styles.cardGo}>
                  <Arrow size={18} />
                </span>
              </span>
            </Link>
          </m.div>
        ))}
      </div>
      <div className={styles.more}>
        <Link href="/products" className={styles.moreLink}>
          <RollText>{t("latestMore")}</RollText>
          <span className={styles.headCount} dir="ltr">
            ({catalog.products.length})
          </span>
          <Arrow size={28} />
        </Link>
      </div>
    </section>
  );
}

/* ── Two lines that cross as the page moves ────────────────────────────── */

function Taglines() {
  const t = useTranslations("Showcase");
  const calm = useReducedMotion();
  const ref = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start end", "end start"] });
  const xa = useTransform(scrollYProgress, [0, 1], ["9%", "-9%"]);
  const xb = useTransform(scrollYProgress, [0, 1], ["-9%", "9%"]);

  return (
    <section ref={ref} className={styles.tags}>
      <m.p className={styles.tagLine} style={calm ? undefined : { x: xa }}>
        {t("tagA")}
      </m.p>
      <m.p className={`${styles.tagLine} ${styles.red}`} style={calm ? undefined : { x: xb }}>
        {t("tagB")}
      </m.p>
    </section>
  );
}

/* ── Aswar ─────────────────────────────────────────────────────────────── */

function Dealer() {
  const t = useTranslations("Showcase");
  const calm = useReducedMotion();
  const ref = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start end", "end start"] });
  const camA = useTransform(scrollYProgress, [0, 1], ["18%", "-18%"]);
  const camB = useTransform(scrollYProgress, [0, 1], ["-22%", "22%"]);

  return (
    <section ref={ref} className={styles.dealer}>
      <div className={styles.dealerText}>
        <span className={styles.kicker}>{t("dealerKicker")}</span>
        <h2 className={styles.dealerTitle}>
          <SplitText text={t("dealerTitle")} by="words" />
        </h2>
        <Link href={`/products${filtersQuery({ cat: "cctv" })}`} className={`${styles.pill} ${styles.pillLight}`}>
          <RollText>{t("dealerLink")}</RollText>
          <Arrow />
        </Link>
      </div>
      <div className={styles.dealerArt} role="img" aria-label={t("dealerArt")}>
        {/* Decorative ring of lettering; the words are in the heading beside it. */}
        <svg className={styles.badge} viewBox="0 0 200 200" aria-hidden="true">
          <defs>
            <path id="fz-showcase-ring" d="M100,100 m-84,0 a84,84 0 1,1 168,0 a84,84 0 1,1 -168,0" />
          </defs>
          <text>
            <textPath href="#fz-showcase-ring">ASWAR · FREEZONE · ASWAR · FREEZONE · ASWAR · FREEZONE ·</textPath>
          </text>
        </svg>
        <img className={styles.dealerLogo} src="/home-v2/hero/4-aswar_tlogo.webp" alt="" width={519} height={190} loading="lazy" decoding="async" />
        <m.img
          className={styles.dealerCamA}
          src="/home-v2/hero/4-aswar_ma.webp"
          alt=""
          width={609}
          height={463}
          loading="lazy"
          decoding="async"
          style={calm ? undefined : { y: camA }}
        />
        <m.img
          className={styles.dealerCamB}
          src="/home-v2/hero/4-aswar_mb.webp"
          alt=""
          width={301}
          height={350}
          loading="lazy"
          decoding="async"
          style={calm ? undefined : { y: camB }}
        />
      </div>
    </section>
  );
}

/* ── Projects ──────────────────────────────────────────────────────────── */

function Projects() {
  const t = useTranslations("HomeV2");
  const calm = useReducedMotion();
  const ref = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start end", "start 0.12"] });
  /** The picture opens from a rounded card to the full width as it arrives. */
  const inset = useTransform(scrollYProgress, [0, 1], [8, 0]);
  const radius = useTransform(scrollYProgress, [0, 1], [40, 0]);
  const clipPath = useMotionTemplate`inset(${inset}% round ${radius}px)`;
  const scale = useTransform(scrollYProgress, [0, 1], [1.22, 1]);

  return (
    <section id="solutions" ref={ref} className={styles.projects}>
      <m.div className={styles.projectsMedia} style={calm ? undefined : { clipPath }}>
        <m.img
          className={styles.projectsImg}
          src="/home-v2/projects/sunell-pole.webp"
          alt={t("projectsImageAlt")}
          width={1843}
          height={576}
          loading="lazy"
          decoding="async"
          style={calm ? undefined : { scale }}
        />
        <span className={styles.projectsShade} aria-hidden="true" />
        <div className={styles.projectsText}>
          <span className={styles.kicker}>{t("projectsEyebrow")}</span>
          <h2 className={styles.projectsTitle}>
            <SplitText text={t("projectsTitle")} by="words" />
          </h2>
          <p className={styles.projectsNote}>{t("projectsText")}</p>
          <Link href="/contact?topic=quote" className={`${styles.pill} ${styles.pillLight}`}>
            <RollText>{t("projectsCta")}</RollText>
            <Arrow />
          </Link>
        </div>
      </m.div>
    </section>
  );
}

/* ── Closing call ──────────────────────────────────────────────────────── */

function Cta() {
  const t = useTranslations("Showcase");
  const tSite = useTranslations("Site");
  const locale = useLocale();

  return (
    <section className={styles.cta}>
      <ZMark className={styles.ctaZ} />
      <h2 className={styles.ctaTitle}>
        <SplitText text={t("ctaTitle")} by={locale === "ar" ? "words" : "chars"} />
      </h2>
      <p className={styles.ctaText}>{t("ctaText")}</p>
      <div className={styles.ctaBtns}>
        <Magnetic>
          <a
            className={`${styles.pill} ${styles.pillWhite}`}
            href={whatsappLink(tSite("waHello"))}
            target="_blank"
            rel="noopener noreferrer"
          >
            <WhatsAppIcon size={22} />
            <RollText>{t("ctaWhatsApp")}</RollText>
          </a>
        </Magnetic>
        <Link href="/contact" className={`${styles.pill} ${styles.pillGhost}`}>
          <RollText>{t("ctaContact")}</RollText>
          <Arrow />
        </Link>
      </div>
    </section>
  );
}

export default function Showcase() {
  const { data: catalog } = useCatalog();

  return (
    <LazyMotion features={domAnimation} strict>
      <div className={styles.root}>
        <Hero />
        <Intro />
        {catalog ? (
          <>
            <Sections catalog={catalog} />
            <Latest catalog={catalog} />
            <Taglines />
            <Brands catalog={catalog} />
          </>
        ) : (
          /* The catalogue is its own small download; hold the page's length while it arrives. */
          <div className={styles.waiting} aria-hidden="true" />
        )}
        <Dealer />
        <Projects />
        <Cta />
      </div>
    </LazyMotion>
  );
}
