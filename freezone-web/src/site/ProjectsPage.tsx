import { useEffect, useRef, useState, type CSSProperties, type FormEvent, type PointerEvent as ReactPointerEvent } from "react";
import { domAnimation, LazyMotion, useInView, useReducedMotion } from "framer-motion";
import { Seo } from "@/components/seo/Seo";
import { Link } from "@/navigation";
import { useLocale, useTranslations } from "@/i18n/hooks";
import { Arrow, SplitText } from "@/components/showcase/parts";
import { Constellation } from "@/components/works/Constellation";
import { WorkLink, useWorkName } from "@/components/works/WorkLink";
import { WorkScreen } from "@/components/works/WorkScreen";
import { GRAD_FIELDS, WORKS, type GradField, type Work } from "@/components/works/works";
import w from "@/components/works/Works.module.css";
import p from "@/components/works/Projects.module.css";
import { filtersQuery, labelOf, productImage, useCatalog } from "./catalog";
import { WHATSAPP_DISPLAY, whatsappLink } from "./contact";
import { WhatsAppIcon } from "./icons";
import { useOffscreenPause } from "./offscreen";

const ACCENTS = WORKS.map((x) => x.accent);

/** Adds `on` to an element's class list the first time it comes on screen (drives the page's reveals). */
function useReveal<T extends HTMLElement>(amount = 0.25) {
  const ref = useRef<T>(null);
  const seen = useInView(ref, { once: true, amount });
  return [ref, seen ? p.on : ""] as const;
}

const by = (locale: string) => (locale === "ar" ? "words" : "chars");

/**
 * The projects page (/:locale/projects): what FreeZone builds, in three
 * chapters — complete systems for sites (cameras, networks, fire alarm…),
 * the software we built (OORR AI, PayWell, Radiant…, each playing its little
 * film), and graduation projects for university students, with a form that
 * writes the request out on WhatsApp. Static, like the rest of the store.
 */
export default function ProjectsPage() {
  const t = useTranslations("Works");
  const tSite = useTranslations("Site");
  const locale = useLocale();
  const rootRef = useRef<HTMLDivElement>(null);
  /* The software chapter is tall: its parts pause one by one. */
  useOffscreenPause(rootRef, ":scope > section > *");

  return (
    <LazyMotion features={domAnimation} strict>
      <div ref={rootRef} className={`${w.page} ${p.root}`}>
        <Seo title={tSite("seoProjectsTitle")} description={tSite("seoProjectsDesc")} canonicalPath={`/${locale}/projects`} />
        <Hero />
        <Systems />
        <Software />
        <Graduation />
        <section className={p.end}>
          <h2 className={p.endTitle}>
            <SplitText text={t("endTitle")} by={by(locale)} />
          </h2>
          <p className={p.endText}>{t("endText")}</p>
          <div className={p.endGo}>
            <a className={`${w.pill} ${w.pillRed}`} href={whatsappLink(tSite("waQuote"))} target="_blank" rel="noopener noreferrer">
              <WhatsAppIcon size={22} />
              <span dir="ltr">{WHATSAPP_DISPLAY}</span>
            </a>
            <Link href="/contact" className={`${w.pill} ${w.pillGhost}`}>
              {t("endContact")}
              <Arrow />
            </Link>
          </div>
        </section>
      </div>
    </LazyMotion>
  );
}

/* ── Opening ───────────────────────────────────────────────────────────── */

const CHAPTERS = [
  { id: "systems", title: "chSystems", line: "chSystemsLine", icon: <CameraIcon /> },
  { id: "software", title: "chSoftware", line: "chSoftwareLine", icon: <CodeIcon /> },
  { id: "graduation", title: "chGraduation", line: "chGraduationLine", icon: <CapIcon /> },
] as const;

function Hero() {
  const t = useTranslations("Works");
  const locale = useLocale();
  const calm = useReducedMotion();
  const [lit, setLit] = useState(0);

  /* The network lights one work after another, slowly. */
  useEffect(() => {
    if (calm) return;
    const id = window.setInterval(() => setLit((n) => (n + 1) % WORKS.length), 2600);
    return () => window.clearInterval(id);
  }, [calm]);

  return (
    <section className={p.hero}>
      <Constellation accents={ACCENTS} active={lit} className={p.heroNet} />
      <span className={p.heroGlow} aria-hidden="true" />
      <div className={p.heroText}>
        <span className={`${w.kicker} ${p.light}`}>{t("pageKicker")}</span>
        <h1 className={p.heroTitle}>
          <SplitText text={t("pageTitle")} by={by(locale)} />
        </h1>
        <p className={p.heroSub}>{t("pageSub")}</p>
      </div>
      <nav className={p.chapters} aria-label={t("pageTitle")}>
        {CHAPTERS.map((c, i) => (
          <Link key={c.id} href={`/projects#${c.id}`} className={p.chapter} style={{ "--i": i } as CSSProperties}>
            <span className={p.chapterIcon}>{c.icon}</span>
            <span className={p.chapterNo} aria-hidden="true">
              0{i + 1}
            </span>
            <strong>{t(c.title)}</strong>
            <span className={p.chapterLine}>{t(c.line)}</span>
            <span className={p.chapterGo} aria-hidden="true">
              <Arrow />
            </span>
          </Link>
        ))}
      </nav>
    </section>
  );
}

/* ── 1 · Systems for sites ─────────────────────────────────────────────── */

/** The systems a site can need, as catalogue sections, with the picture each tile shows (the owner's picks where there are some). */
const SYSTEMS: readonly { cat: string; pick?: string }[] = [
  { cat: "cctv", pick: "FZ-179" },
  { cat: "net", pick: "FZ-107" },
  { cat: "fire" },
  { cat: "access" },
  { cat: "audio" },
  { cat: "smart" },
  { cat: "pc", pick: "FZ-377" },
];

function Systems() {
  const tHome = useTranslations("HomeV2");
  const t = useTranslations("Works");
  const locale = useLocale();
  const { data: catalog } = useCatalog();
  /* The photo starts clipped to a third of its box, and the browser counts only what shows. */
  const [photoRef, photoOn] = useReveal<HTMLDivElement>(0.1);
  const [gridRef, gridOn] = useReveal<HTMLDivElement>(0.15);

  const tiles = SYSTEMS.flatMap((sys) => {
    const cat = catalog?.catById.get(sys.cat);
    if (catalog && !cat) return [];
    const first = sys.pick && catalog?.byId.get(sys.pick) ? sys.pick : catalog?.products.find((x) => x.cat === sys.cat)?.id;
    return [{ ...sys, label: labelOf(cat, locale), picture: first }];
  });

  return (
    <section id="systems" className={p.systems}>
      <div className={p.head}>
        <div>
          <span className={w.kicker}>{tHome("projectsEyebrow")}</span>
          <h2 className={p.title}>
            <SplitText text={tHome("projectsTitle")} by="words" />
          </h2>
          <p className={p.text}>{tHome("projectsText")}</p>
        </div>
        <Link href="/contact?topic=quote" className={`${w.pill} ${w.pillRed}`}>
          {tHome("projectsCta")}
          <Arrow />
        </Link>
      </div>

      <div ref={photoRef} className={`${p.photo} ${photoOn}`}>
        <img src="/home-v2/projects/sunell-pole.webp" alt={tHome("projectsImageAlt")} width={1843} height={576} loading="lazy" decoding="async" />
        <span className={p.photoScan} aria-hidden="true" />
      </div>

      <div ref={gridRef} className={`${p.sysGrid} ${gridOn}`}>
        {tiles.map((tile, i) => (
          <Link key={tile.cat} href={`/products${filtersQuery({ cat: tile.cat })}`} className={p.sys} style={{ "--i": i } as CSSProperties}>
            <span className={p.sysPic}>
              {tile.picture ? (
                <img src={productImage(tile.picture, "small")} alt="" width={320} height={320} loading="lazy" decoding="async" />
              ) : null}
            </span>
            <strong>{tile.label}</strong>
            <span className={p.sysGo}>
              {t("seeProducts")}
              <Arrow size={16} />
            </span>
          </Link>
        ))}
      </div>
    </section>
  );
}

/* ── 2 · Software we built ─────────────────────────────────────────────── */

function Software() {
  const t = useTranslations("Works");
  const locale = useLocale();
  return (
    <section id="software" className={p.software}>
      <div className={p.softHead}>
        <span className={`${w.kicker} ${p.light}`}>{t("kicker")}</span>
        <h2 className={p.softTitle}>
          <SplitText text={t("chSoftware")} by={by(locale)} />
        </h2>
        <p className={p.softSub}>{t("sub")}</p>
      </div>
      <div className={p.rows}>
        {WORKS.map((work, i) => (
          <WorkRow key={work.id} work={work} index={i} />
        ))}
      </div>
    </section>
  );
}

function lean(e: ReactPointerEvent<HTMLElement>) {
  if (e.pointerType !== "mouse") return;
  const r = e.currentTarget.getBoundingClientRect();
  e.currentTarget.style.setProperty("--px", ((e.clientX - r.left) / r.width - 0.5).toFixed(3));
  e.currentTarget.style.setProperty("--py", ((e.clientY - r.top) / r.height - 0.5).toFixed(3));
}
function rest(e: ReactPointerEvent<HTMLElement>) {
  e.currentTarget.style.setProperty("--px", "0");
  e.currentTarget.style.setProperty("--py", "0");
}

/** One work: its film on one side, what it is on the other; sides alternate. */
function WorkRow({ work, index }: { work: Work; index: number }) {
  const t = useTranslations("Works");
  const nameOf = useWorkName();
  const calm = useReducedMotion();
  const ref = useRef<HTMLElement>(null);
  const seen = useInView(ref, { once: true, amount: 0.25 });
  const playing = useInView(ref, { amount: 0.2 });
  const points = Array.from({ length: work.points }, (_, k) => t(`${work.id}P${k + 1}`));

  return (
    <article
      ref={ref}
      className={`${p.row} ${index % 2 ? p.rowFlip : ""} ${seen ? p.on : ""}`}
      style={{ "--accent": work.accent } as CSSProperties}
      aria-labelledby={`work-${work.id}`}
    >
      <div className={p.rowStage} onPointerMove={lean} onPointerLeave={rest}>
        <span className={p.rowHalo} aria-hidden="true" />
        <div className={p.rowFrame}>
          <WorkScreen id={work.id} play={playing && !calm} />
        </div>
      </div>
      <div className={p.rowText}>
        <span className={w.tag}>
          <i />
          {t(`${work.id}Tag`)}
        </span>
        <h3 id={`work-${work.id}`} className={p.rowName} dir="auto">
          {nameOf(work)}
        </h3>
        <p className={p.rowLine}>{t(`${work.id}Line`)}</p>
        <ul className={p.points}>
          {points.map((line, k) => (
            <li key={k} style={{ "--i": k } as CSSProperties}>
              {line}
            </li>
          ))}
        </ul>
        <WorkLink work={work} />
      </div>
    </article>
  );
}

/* ── 3 · Graduation projects ───────────────────────────────────────────── */

const FIELD_ICONS: Record<GradField, React.ReactElement> = {
  fAi: <SparkIcon />,
  fWeb: <WindowIcon />,
  fMobile: <PhoneIcon />,
  fSecurity: <ShieldIcon />,
  fIot: <ChipIcon />,
  fNet: <NodesIcon />,
  fData: <ChartIcon />,
  fGames: <PadIcon />,
};

function Graduation() {
  const t = useTranslations("Works");
  const locale = useLocale();
  const [picked, setPicked] = useState<GradField[]>([]);
  const [uni, setUni] = useState("");
  const [idea, setIdea] = useState("");
  const [fieldsRef, fieldsOn] = useReveal<HTMLDivElement>(0.15);
  const [stepsRef, stepsOn] = useReveal<HTMLOListElement>(0.3);

  const toggle = (f: GradField) => setPicked((all) => (all.includes(f) ? all.filter((x) => x !== f) : [...all, f]));

  const send = (e: FormEvent) => {
    e.preventDefault();
    const lines = [t("waGrad")];
    if (picked.length) lines.push(`${t("waField")} ${picked.map((f) => t(f)).join(locale === "ar" ? "، " : ", ")}`);
    if (uni.trim()) lines.push(`${t("waUni")} ${uni.trim()}`);
    if (idea.trim()) lines.push(`${t("waIdea")} ${idea.trim()}`);
    window.open(whatsappLink(lines.join("\n")), "_blank", "noopener,noreferrer");
  };

  return (
    <section id="graduation" className={p.grad}>
      <div className={p.gradHead}>
        <span className={w.kicker}>{t("gradKicker")}</span>
        <h2 className={p.gradTitle}>
          <SplitText text={t("gradTitle")} by="words" />
        </h2>
        <p className={p.gradText}>{t("gradText")}</p>
      </div>

      <p className={p.pickLabel} id="grad-fields">
        {t("formField")}
      </p>
      <div ref={fieldsRef} className={`${p.fields} ${fieldsOn}`} role="group" aria-labelledby="grad-fields">
        {GRAD_FIELDS.map((f, i) => {
          const on = picked.includes(f);
          return (
            <button
              key={f}
              type="button"
              className={`${p.field} ${on ? p.fieldOn : ""}`}
              style={{ "--i": i } as CSSProperties}
              aria-pressed={on}
              onClick={() => toggle(f)}
            >
              <span className={p.fieldIcon}>{FIELD_ICONS[f]}</span>
              <strong>{t(f)}</strong>
              <span className={p.fieldEx}>{t(`${f}Ex`)}</span>
              <span className={p.fieldTick} aria-hidden="true">
                <TickIcon />
              </span>
            </button>
          );
        })}
      </div>

      <div className={p.gradGrid}>
        <div className={p.gives}>
          <h3 className={p.boxTitle}>{t("givesTitle")}</h3>
          <ul>
            {[1, 2, 3, 4, 5, 6].map((n) => (
              <li key={n}>
                <TickIcon />
                {t(`give${n}`)}
              </li>
            ))}
          </ul>
        </div>
        <div className={p.how}>
          <h3 className={p.boxTitle}>{t("stepsTitle")}</h3>
          <ol ref={stepsRef} className={`${p.steps} ${stepsOn}`}>
            {[1, 2, 3, 4].map((n) => (
              <li key={n} style={{ "--i": n - 1 } as CSSProperties}>
                <b>{n}</b>
                {t(`step${n}`)}
              </li>
            ))}
          </ol>
        </div>
      </div>

      <form className={p.form} onSubmit={send}>
        <h3 className={p.formTitle}>{t("formTitle")}</h3>
        {picked.length ? (
          <p className={p.chosen}>
            {picked.map((f) => (
              <button key={f} type="button" className={p.chip} onClick={() => toggle(f)}>
                {t(f)}
                <span aria-hidden="true">×</span>
              </button>
            ))}
          </p>
        ) : null}
        <label className={p.input}>
          <span>
            {t("formUni")} <small>({t("formOptional")})</small>
          </span>
          <input value={uni} onChange={(e) => setUni(e.target.value)} placeholder={t("formUniHint")} maxLength={120} autoComplete="organization" />
        </label>
        <label className={p.input}>
          <span>
            {t("formIdea")} <small>({t("formOptional")})</small>
          </span>
          <textarea value={idea} onChange={(e) => setIdea(e.target.value)} placeholder={t("formIdeaHint")} rows={3} maxLength={600} />
        </label>
        <div className={p.formGo}>
          <button type="submit" className={`${w.pill} ${p.send}`}>
            <WhatsAppIcon size={22} />
            {t("formSend")}
          </button>
          <span className={p.formNote}>{t("formNote")}</span>
        </div>
      </form>
    </section>
  );
}

/* ── Icons (24 px grid, 1.8 stroke, like the rest of the store) ────────── */

function Svg({ children }: { children: React.ReactNode }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="28"
      height="28"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}
function CameraIcon() {
  return (
    <Svg>
      <path d="M3 7.5 15.5 4l2 6.5L5 14Z" />
      <path d="m17.5 8.5 3.5-1v4l-3 .5" />
      <path d="M8 13.2 9 20M5 20h8" />
    </Svg>
  );
}
function CodeIcon() {
  return (
    <Svg>
      <path d="m8 7-5 5 5 5M16 7l5 5-5 5M14 4l-4 16" />
    </Svg>
  );
}
function CapIcon() {
  return (
    <Svg>
      <path d="M2 9.5 12 5l10 4.5-10 4.5Z" />
      <path d="M6 11.5V16c3.5 2.5 8.5 2.5 12 0v-4.5M22 9.5V15" />
    </Svg>
  );
}
function SparkIcon() {
  return (
    <Svg>
      <path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M18 6l-2.5 2.5M8.5 15.5 6 18" />
      <circle cx="12" cy="12" r="2.2" />
    </Svg>
  );
}
function WindowIcon() {
  return (
    <Svg>
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <path d="M3 9h18M7 6.5h.01M10 6.5h.01M7 13h6M7 16h10" />
    </Svg>
  );
}
function PhoneIcon() {
  return (
    <Svg>
      <rect x="6.5" y="2.5" width="11" height="19" rx="2.5" />
      <path d="M10.5 18.5h3" />
    </Svg>
  );
}
function ShieldIcon() {
  return (
    <Svg>
      <path d="M12 3 4.5 6v5.5c0 4.6 3.1 8 7.5 9.5 4.4-1.5 7.5-4.9 7.5-9.5V6Z" />
      <path d="m9 12 2.2 2.2L15.5 10" />
    </Svg>
  );
}
function ChipIcon() {
  return (
    <Svg>
      <rect x="7" y="7" width="10" height="10" rx="1.5" />
      <path d="M10 2v5M14 2v5M10 17v5M14 17v5M2 10h5M2 14h5M17 10h5M17 14h5" />
    </Svg>
  );
}
function NodesIcon() {
  return (
    <Svg>
      <circle cx="12" cy="5" r="2.2" />
      <circle cx="5" cy="18" r="2.2" />
      <circle cx="19" cy="18" r="2.2" />
      <path d="M11 7 6 16M13 7l5 9M7.2 18h9.6" />
    </Svg>
  );
}
function ChartIcon() {
  return (
    <Svg>
      <path d="M4 20V4M4 20h16" />
      <path d="m7 15 4-4 3 3 5-6" />
    </Svg>
  );
}
function PadIcon() {
  return (
    <Svg>
      <path d="M7.5 7h9a5 5 0 0 1 4.6 7l-1 2.3a2.4 2.4 0 0 1-3.9.7L14 15h-4l-2.2 2a2.4 2.4 0 0 1-3.9-.7l-1-2.3A5 5 0 0 1 7.5 7Z" />
      <path d="M8 10v3M6.5 11.5h3M15.5 11h.01M17.5 12.5h.01" />
    </Svg>
  );
}
function TickIcon() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="m5 12.5 4.5 4.5L19 7.5" />
    </svg>
  );
}
