import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { m, useInView, useReducedMotion, useScroll, useTransform } from "framer-motion";
import { Link } from "@/navigation";
import { useTranslations } from "@/i18n/hooks";
import { HERO_NAMES, HERO_SCENES } from "@/components/home-v2/generated/heroScenes";
import "@/components/home-v2/generated/homeMotion.css";
import "./motionFast.css";
import { isRtl, usePhone } from "./parts";
import styles from "./Showcase.module.css";

/**
 * Where a click on each film goes, in the order of HERO_NAMES. Films for things
 * the catalogue does not list (custom servers, Epson) open the contact page with
 * the subject already filled in.
 */
const FILM_LINKS: readonly string[] = [
  "/products?brand=Sunell",
  "/contact?topic=quote",
  "/products?brand=ASUS&cat=pc&sub=lap-gaming",
  "/products?cat=cctv",
  "/contact?ask=Epson",
  "/products?brand=EZVIZ",
];

const SET_NAMES = ["1-sunell", "2-servers", "3-rog", "4-aswar", "5-epson", "6-ezviz"] as const;
/**
 * The wide set behind each film, already out of focus, as the light that fills
 * the hall around the screen (`_glow`, 360 px wide) and its reflection on the
 * floor (`_floor`, half size). The blur is in the pictures: blurring a whole
 * screen in the browser, frame after frame, was the heaviest thing on the page.
 */
const FILM_GLOW: readonly string[] = SET_NAMES.map((name) => `/home-v2/hero/${name}_glow.webp`);
const FILM_FLOOR: readonly string[] = SET_NAMES.map((name) => `/home-v2/hero/${name}_floor.webp`);

/**
 * The film is shown larger than most screens are wide, and the camera moves
 * over it once while it plays: [where it starts, where it comes to rest], with
 * 1 = the film's left end in view, 0 = its middle and -1 = its right end. Every
 * film ends where its own lettering is.
 */
const FILM_PAN: readonly (readonly [number, number])[] = [
  [1, 0],
  [1, -1],
  [-1, 1],
  [-1, 1],
  [-1, 1],
  [-1, 1],
];

/**
 * Each film's markup, wrapped once. React puts the markup into the page again
 * whenever it is handed a new wrapper object — which would rebuild a film, and
 * start all its movement over, on every redraw of the scene (a cut, the mouse
 * entering the chapter bar). The same object every time leaves the film alone.
 */
const FILM_HTML: readonly { __html: string }[] = HERO_SCENES.map((html) => ({ __html: slideTheLight(html) }));

/**
 * The same films for an upright phone, flat. Each product of a film sits on a
 * plane of its own at a depth (translateZ) inside a 3D scene; Safari keeps every
 * such plane as a full picture as wide as the film — four to six per film, twice
 * that during a cut — which was more memory than an iPhone gives a page, and it
 * closed the tab (ASSUMPTIONS A-37). Flat, each plane keeps its scale, so the
 * products stay where they are, and is drawn with the rest of the film.
 */
const FILM_HTML_PHONE: readonly { __html: string }[] = HERO_SCENES.map((html) => ({ __html: flatten(slideTheLight(html)) }));

function flatten(html: string): string {
  return html
    .replace(/transform-style: preserve-3d/g, "transform-style: flat")
    .replace(/transform: translateZ\([^)]*\) scale\(/g, "transform: scale(");
}

/**
 * The light that runs across a film (fzh-rl1…6) is a bright copy of the film
 * behind a moving slot. Drawn as generated, the slot (a mask) moves and the
 * picture is repainted every frame; wrapped like this, the slot is an element
 * that slides and the copy inside slides back, which costs nothing to draw
 * (motionFast.css). The copy fills the slot exactly where it stood before.
 */
function slideTheLight(html: string): string {
  return html.replace(
    /<img ([^>]*?)class="(fzh-rl\d)"([^>]*?) style="([^"]*)"([^>]*)>/g,
    (_all, before: string, cls: string, mid: string, style: string, after: string) =>
      `<span class="${cls} fzh-rlb" aria-hidden="true" style="${style}">` +
      `<img ${before}class="fzh-rli"${mid} style="position: absolute; inset: 0; width: 100%; height: 100%; max-width: none; display: block"${after}>` +
      `</span>`,
  );
}

/**
 * Where each film's lettering is, as fractions of the film's width: its middle
 * and how wide it is (measured from generated/heroScenes.ts). On a phone the
 * film is far wider than the screen, so the camera ends each film by pulling
 * back until this lettering fits, centred — like the end card of an advert.
 */
const FILM_TEXT: readonly (readonly [number, number])[] = [
  [0.5, 0.337],
  [0.845, 0.245],
  [0.15, 0.256],
  [0.182, 0.239],
  [0.14, 0.209],
  [0.144, 0.206],
];

/** Width of the screen and height of the film, for the phone's closing pull-back. */
type Frame = { w: number; bh: number };

const panOf = (film: number, frame: Frame | null) => {
  const vars: Record<string, string | number> = { "--from": FILM_PAN[film]?.[0] ?? 0, "--to": FILM_PAN[film]?.[1] ?? 0 };
  const text = FILM_TEXT[film];
  if (frame && text) {
    const box = frame.bh * 3;
    const fit = Math.min(1, (frame.w - 56) / (text[1] * box));
    vars["--endS"] = fit.toFixed(3);
    vars["--endX"] = `${(-(text[0] - 0.5) * box * fit).toFixed(1)}px`;
  }
  return vars as React.CSSProperties;
};

/** A sideways drag longer than this (px) changes the film instead of opening it. */
const SWIPE_PX = 44;
/** Each film stays this long before the next one cuts in. */
const FILM_MS = 3800;
/**
 * On a phone the film fills the screen and the camera travels much further
 * across it, so each film plays longer (and the caption under it can be read).
 */
const FILM_MS_PHONE = 5600;

/** What the caption's button says for each film (in the order of HERO_NAMES): its products, or a question. */
const FILM_ASK: readonly ("heroShop" | "heroQuote" | "heroAsk")[] = ["heroShop", "heroQuote", "heroShop", "heroShop", "heroAsk", "heroShop"];

/**
 * Each film's own colour of light (in the order of HERO_NAMES): the lens flare,
 * the glow of its name as it flies through, and the light leaking in at the
 * edges are tinted with it.
 */
const TINTS: readonly string[] = ["#38d6ff", "#dfe7ef", "#ff3df0", "#3f8bff", "#4aa8ff", "#5fd4ff"];

/** Glitch slices of a cut on a phone: where down the film (%), how thick (px), and how far they jump. */
const SLICES: readonly (readonly [number, number, number])[] = [
  [14, 10, 9],
  [31, 3, -14],
  [46, 16, 6],
  [63, 4, -10],
  [78, 8, 12],
];

/** The light streaks of a cut: where across the film each one runs (%), and how thick it is. */
const STREAKS: readonly (readonly [number, number])[] = [
  [8, 1],
  [17, 2],
  [26, 1],
  [38, 3],
  [47, 1],
  [55, 2],
  [63, 1],
  [72, 3],
  [83, 1],
  [91, 2],
];
const COUNT = HERO_SCENES.length;
/** Six different cuts, used in turn (generated/homeMotion.css: fzh-t1…6 / fzh-o1…6). */
const CUTS = 6;

type FilmState = {
  /** Film on screen. */
  slide: number;
  /** Film that is leaving (-1 before the first cut). */
  prev: number;
  /** Which cut is playing: 0 = none yet, then 1…6 in turn. */
  cut: number;
};

/**
 * The opening scene of the home page: a dark hall with one wide screen across
 * it. The screen plays the six brand films in turn (the layered banners of
 * generated/heroScenes.ts, with all their own motion); each film's set, blurred,
 * lights the hall around the screen and is mirrored on the floor under it, and
 * dust drifts through the light. Scrolling away, the screen comes toward the
 * viewer and dims.
 *
 * On a narrow screen the film is shown larger than the page is wide and the
 * view travels slowly from side to side across it. On a phone it fills the
 * screen like an upright video: the film nearly as tall as the screen, the
 * camera drifting, and a caption with the brand, its line and a button over
 * the bottom of the picture (no player bar: the films run by themselves).
 *
 * Step through with the arrows, the chapter marks, the keyboard arrows or a
 * swipe; a click or tap opens what the film shows. `play` is false while the
 * opening curtain still covers the page, so the first film starts as it is
 * revealed.
 */
export function Cinema({
  play,
  tape,
  onTape,
}: {
  play: boolean;
  /** The page is playing itself (see Showcase › useTape). */ tape: boolean;
  onTape: () => void;
}) {
  const tShow = useTranslations("Showcase");
  const t = useTranslations("HomeV2");
  const calm = useReducedMotion();
  const phone = usePhone();
  const filmMs = phone ? FILM_MS_PHONE : FILM_MS;
  const ref = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const onScreen = useInView(ref, { amount: 0.25 });
  /** Measured so the phone's last shot of each film can frame its lettering exactly. */
  const [frame, setFrame] = useState<Frame | null>(null);
  useEffect(() => {
    const stage = stageRef.current;
    const scene = ref.current;
    if (!stage || !scene) return;
    const measure = () =>
      setFrame((f) => {
        const next = { w: scene.clientWidth, bh: stage.offsetHeight };
        return f && f.w === next.w && f.bh === next.bh ? f : next;
      });
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(stage);
    ro.observe(scene);
    return () => ro.disconnect();
  }, []);
  const [state, setState] = useState<FilmState>({ slide: 0, prev: -1, cut: 0 });
  const [mounted, setMounted] = useState<ReadonlySet<number>>(() => new Set([0, 1]));
  /** Bumped when the visitor picks a film, so the timer starts counting again. */
  const [timerKey, setTimerKey] = useState(0);
  /** Waiting: the pointer is on the controls, or the keyboard focus is inside the scene. */
  const [held, setHeld] = useState(false);
  const [focus, setFocus] = useState(false);
  const paused = held || focus || !play || !onScreen;
  const drag = useRef<{ id: number; x: number; y: number } | null>(null);
  /** Set by a swipe so the click that ends it does not also open the film. */
  const swiped = useRef(false);

  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end start"] });
  const stageScale = useTransform(scrollYProgress, [0, 1], [1, 1.16]);
  const stageFade = useTransform(scrollYProgress, [0.35, 1], [1, 0.25]);
  const railFade = useTransform(scrollYProgress, [0, 0.3], [1, 0]);
  /** Leaving, the hall moves at half the page's speed, so the next scene slides over it. */
  const exitY = useTransform(scrollYProgress, [0, 1], ["0%", "46%"]);

  /**
   * The mouse, -1…1 across and down the scene, handed to the stylesheet as --mx
   * and --my (once a frame at most). Each film is built of layers at different
   * depths; the stylesheet turns them with it, so the nearer things move more.
   */
  const pointer = useRef({ x: 0, y: 0, raf: 0 });
  const aimAt = (el: HTMLElement, x: number, y: number) => {
    const p = pointer.current;
    p.x = x;
    p.y = y;
    if (p.raf) return;
    p.raf = requestAnimationFrame(() => {
      p.raf = 0;
      el.style.setProperty("--mx", p.x.toFixed(3));
      el.style.setProperty("--my", p.y.toFixed(3));
    });
  };
  useEffect(() => () => cancelAnimationFrame(pointer.current.raf), []);

  const go = useCallback((k: number) => {
    setState((s) => (k === s.slide ? s : { slide: k, prev: s.slide, cut: (s.cut % CUTS) + 1 }));
    setTimerKey((n) => n + 1);
  }, []);

  const step = useCallback((by: 1 | -1) => {
    setState((s) => ({ slide: (s.slide + by + COUNT) % COUNT, prev: s.slide, cut: (s.cut % CUTS) + 1 }));
    setTimerKey((n) => n + 1);
  }, []);

  useEffect(() => {
    if (paused || calm) return;
    const id = window.setInterval(() => {
      if (document.hidden) return;
      setState((s) => ({ slide: (s.slide + 1) % COUNT, prev: s.slide, cut: (s.cut % CUTS) + 1 }));
    }, filmMs);
    return () => window.clearInterval(id);
  }, [timerKey, paused, calm, filmMs]);

  /**
   * Once a cut has played (the longest takes 1.2 s), the film that left is let go:
   * on a phone the new film pulls back at its end and would show the old one
   * around it, and everywhere it stops a hidden film from playing on.
   */
  useEffect(() => {
    if (state.prev < 0) return;
    const at = state.cut;
    const id = window.setTimeout(() => setState((s) => (s.cut === at ? { ...s, prev: -1 } : s)), 1400);
    return () => window.clearTimeout(id);
  }, [state.cut, state.prev]);

  /**
   * Only three films are in the page at a time: the one leaving, the one on
   * screen and the one after it (whose pictures load while this one plays).
   * Loading all six at once was some 1.7 MB of pictures and hundreds of layers.
   */
  useEffect(() => {
    setMounted((set) => {
      const keep = [state.prev, state.slide, (state.slide + 1) % COUNT].filter((k) => k >= 0);
      if (set.size === new Set(keep).size && keep.every((k) => set.has(k))) return set;
      return new Set(keep);
    });
  }, [state.slide, state.prev]);

  const { slide, prev, cut } = state;

  const onPointerDown = (e: React.PointerEvent) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
    swiped.current = false;
  };
  const onPointerUp = (e: React.PointerEvent) => {
    const d = drag.current;
    drag.current = null;
    if (!d || d.id !== e.pointerId) return;
    const dx = e.clientX - d.x;
    const dy = e.clientY - d.y;
    if (Math.abs(dx) < SWIPE_PX || Math.abs(dx) < Math.abs(dy) * 1.5) return;
    swiped.current = true;
    /** Pulling the film toward the start of the line brings the next one, in either direction of writing. */
    step(dx < 0 !== isRtl() ? 1 : -1);
  };
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault();
    step((e.key === "ArrowRight") !== isRtl() ? 1 : -1);
  };
  const hold = {
    onPointerEnter: (e: React.PointerEvent) => {
      if (e.pointerType === "mouse") setHeld(true);
    },
    onPointerLeave: () => setHeld(false),
  };

  return (
    <m.section
      ref={ref}
      className={`${styles.cine} ${onScreen ? "" : styles.cineIdle}`}
      style={{ ...(calm ? {} : { y: exitY }), "--film": `${filmMs}ms` } as React.CSSProperties}
      /* A swipe anywhere on the scene changes the film (on a phone the caption covers part of it). */
      onPointerDown={onPointerDown}
      onPointerUp={onPointerUp}
      onPointerCancel={() => {
        drag.current = null;
      }}
      onPointerMove={(e) => {
        if (e.pointerType !== "mouse" || calm) return;
        const r = e.currentTarget.getBoundingClientRect();
        aimAt(e.currentTarget, ((e.clientX - r.left) / r.width) * 2 - 1, ((e.clientY - r.top) / r.height) * 2 - 1);
      }}
      onPointerLeave={(e) => aimAt(e.currentTarget, 0, 0)}
      aria-roledescription="carousel"
      aria-label={t("heroLabel")}
      onFocus={(e) => {
        /* Keyboard focus only: a tapped mark keeps focus on phones and would hold the films for good. */
        if ((e.target as HTMLElement).matches(":focus-visible")) setFocus(true);
      }}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setFocus(false);
      }}
      onKeyDown={onKeyDown}
    >
      {/* The hall: each film's set, blurred, fills the screen behind the film itself. */}
      <div className={styles.cineLight} aria-hidden="true">
        {FILM_GLOW.map((src, k) =>
          mounted.has(k) ? <img key={src} src={src} alt="" decoding="async" className={k === slide && play ? styles.lit : ""} /> : null,
        )}
      </div>
      <span className={styles.cineBeam} aria-hidden="true" />
      <span className={`${styles.cineBeam} ${styles.cineBeamB}`} aria-hidden="true" />
      <Dust on={onScreen && play && !calm} burst={cut} />
      {/* Darker at the top, so the header's white lettering reads over any film. */}
      <span className={styles.cineScrim} aria-hidden="true" />
      {cut ? <span key={cut} className={styles.cineSweep} aria-hidden="true" /> : null}
      {/* Coloured light leaking in at the edges, in this film's colour. */}
      {play && !calm ? (
        <span key={`leak-${cut}`} className={styles.cineLeak} style={{ "--tint": TINTS[slide] } as CSSProperties} aria-hidden="true" />
      ) : null}

      <m.div ref={stageRef} className={styles.cineStage} style={calm ? undefined : { scale: stageScale, opacity: stageFade }}>
        <div className={styles.cineBand}>
          <div className={styles.cinePan}>
            {FILM_HTML.map((_, k) => {
              const phase = !play
                ? "fzh-bn-off"
                : k === slide
                  ? `fzh-bn-on${cut ? ` fzh-bn-t${cut}` : ""}`
                  : k === prev
                    ? `fzh-bn-out fzh-bn-o${cut}`
                    : "fzh-bn-off";
              const shown = play && (k === slide || k === prev);
              return (
                /* The camera's own move over this film (see FILM_PAN); it keeps the order the films are stacked in. */
                <div
                  key={k}
                  className={`${styles.filmPan} ${shown ? styles.filmPanOn : ""}`}
                  style={{ ...panOf(k, frame), zIndex: !play ? 1 : k === slide ? 4 : k === prev ? (cut === 6 ? 5 : 2) : 1 }}
                >
                  <div
                    className={`${styles.film} fzh-bn ${phase}`}
                    aria-hidden={k !== slide}
                    /* Static, generated markup (home-v2/generated/heroScenes.ts) — never user data. */
                    dangerouslySetInnerHTML={mounted.has(k) ? (phone ? FILM_HTML_PHONE : FILM_HTML)[k] : undefined}
                  />
                </div>
              );
            })}
            {/* The bars and sheen of a cut travel with the film coming in, so their edges meet its edge. */}
            <div key={cut} className={`${styles.filmPan} ${styles.fxPan} ${play ? styles.filmPanOn : ""}`} style={panOf(slide, frame)} aria-hidden="true">
              <div className={`${styles.fx} fzh-fx ${cut ? `fzh-fx-t${cut}` : ""}`}>
                <span className={`${styles.fxFill} fzh-fx-z`} style={{ background: "#C90000" }} />
              </div>
              <div className={`${styles.fx} fzh-fx ${cut ? `fzh-fx-t${cut}` : ""}`}>
                <span className={`${styles.fxFill} fzh-fx-b1`} style={{ background: "#0a0a0a" }} />
                <span className={`${styles.fxFill} fzh-fx-b2`} style={{ background: "#C90000" }} />
                <span className={`${styles.fxFill} fzh-fx-b3`} style={{ background: "#ffffff" }} />
                <span className={`${styles.fxFill} fzh-fx-line`} style={{ background: "#C90000" }} />
                <span className={`${styles.fxSheen} ${cut % 2 ? "fzh-sh-a" : "fzh-sh-b"}`} />
              </div>
            </div>
          </div>
          {/* What plays over each film: on a cut a flash, light streaks and the name flying through; then a lens
              flare and a glint across the picture. Re-keyed with every cut, so it all plays again. */}
          {play && !calm ? (
            <div
              key={`fx-${cut}`}
              className={`${styles.cutFx} ${cut ? styles.cutFxCut : ""}`}
              style={{ "--tint": TINTS[slide] } as CSSProperties}
              aria-hidden="true"
            >
              <span className={styles.cutFlash} />
              {/* Phones only (the stylesheet): light rays, a blink and glitch slices on every cut. */}
              <span className={styles.cutRays} />
              <span className={styles.cutBlink}>
                <i />
                <i />
              </span>
              {cut ? (
                <span className={styles.cutGlitch}>
                  {SLICES.map(([top, size, jump], k) => (
                    <i key={k} style={{ "--k": k, "--jump": `${jump}%`, top: `${top}%`, height: size } as CSSProperties} />
                  ))}
                </span>
              ) : null}
              <span className={styles.cutStreaks}>
                {STREAKS.map(([top, size], k) => (
                  <i key={k} style={{ "--k": k, top: `${top}%`, height: size } as CSSProperties} />
                ))}
              </span>
              <span className={styles.cutTitle} dir="ltr" style={{ "--len": HERO_NAMES[slide]?.length ?? 8 } as CSSProperties}>
                {HERO_NAMES[slide]}
              </span>
              <span className={styles.cutFlare}>
                <i />
              </span>
              <span className={styles.cutGlint} />
            </div>
          ) : null}
          {/* The whole film is one link (the pictures carry no buttons of their own). */}
          <Link
            href={FILM_LINKS[slide] ?? "/products"}
            className={styles.filmLink}
            aria-label={t("heroOpen", { name: HERO_NAMES[slide] })}
            draggable={false}
            onClick={(e) => {
              if (!swiped.current) return;
              e.preventDefault();
              swiped.current = false;
            }}
          />
        </div>
        {/* The floor under the screen: the set again, upside down and soft. */}
        <div className={styles.cineFloor} aria-hidden="true">
          {FILM_FLOOR.map((src, k) =>
            mounted.has(k) ? (
              <img
                key={src}
                src={src}
                alt=""
                decoding="async"
                className={`${k === slide && play ? styles.lit : ""} ${play && (k === slide || k === prev) ? styles.floorOn : ""}`}
                style={panOf(k, frame)}
              />
            ) : null,
          )}
        </div>
      </m.div>

      {/* Over the bottom of the picture on a phone: the brand, its line and a button, arriving with each film. */}
      <span className={styles.cineShade} aria-hidden="true" />
      {play ? (
        <div key={`cap-${slide}`} className={styles.cineCaption} style={{ "--tint": TINTS[slide] } as CSSProperties}>
          <span className={styles.capKicker} aria-hidden="true">
            <span>{String(slide + 1).padStart(2, "0")}</span>
            <i />
            <span>{String(COUNT).padStart(2, "0")}</span>
          </span>
          <span className={styles.capTitle} dir="ltr" aria-hidden="true">
            {[...(HERO_NAMES[slide] ?? "")].map((ch, i) => (
              <span key={i} style={{ "--i": i } as CSSProperties}>
                {ch === " " ? "\u00a0" : ch}
              </span>
            ))}
          </span>
          <span className={styles.capTag}>{t(`heroTag${slide + 1}`)}</span>
          <Link
            href={FILM_LINKS[slide] ?? "/products"}
            className={styles.capCta}
            onClick={(e) => {
              if (!swiped.current) return;
              e.preventDefault();
              swiped.current = false;
            }}
          >
            <span>{t(FILM_ASK[slide] ?? "heroShop")}</span>
            <Chevron />
          </Link>
        </div>
      ) : null}

      <button type="button" className={`${styles.cineArrow} ${styles.cinePrev}`} aria-label={t("heroPrev")} onClick={() => step(-1)} {...hold}>
        <Chevron />
      </button>
      <button type="button" className={`${styles.cineArrow} ${styles.cineNext}`} aria-label={t("heroNext")} onClick={() => step(1)} {...hold}>
        <Chevron />
      </button>

      <m.div className={styles.chapters} style={calm ? undefined : { opacity: railFade }} {...hold}>
        {calm ? null : (
          <button type="button" className={styles.tapeGo} onClick={onTape} data-tape="" aria-label={tShow(tape ? "stop" : "play")}>
            <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              {tape ? <path d="M6 5h4v14H6zM14 5h4v14h-4z" /> : <path d="M7 4.5v15l13-7.5z" />}
            </svg>
            <span>{tShow(tape ? "stop" : "play")}</span>
          </button>
        )}
        {HERO_NAMES.map((name, k) => (
          <button
            key={name}
            type="button"
            className={`${styles.chapter} ${k === slide ? styles.chapterOn : ""}`}
            aria-label={t("heroDot", { n: k + 1, name })}
            aria-current={k === slide ? "true" : undefined}
            onClick={() => go(k)}
          >
            <span className={styles.chapterText} aria-hidden="true">
              <span className={styles.chapterNo}>{String(k + 1).padStart(2, "0")}</span>
              <span className={styles.chapterName}>{name}</span>
            </span>
            <span className={styles.chapterLine} aria-hidden="true">
              {k === slide && play ? (
                /* Fills while this film's time runs; re-keyed so it starts again on every change. */
                <span
                  key={`${slide}-${timerKey}-${filmMs}`}
                  className={`${styles.chapterFill} ${paused ? styles.chapterHeld : ""}`}
                  style={{ animationDuration: `${filmMs}ms` }}
                />
              ) : null}
            </span>
          </button>
        ))}
      </m.div>
    </m.section>
  );
}

/** Drawn pointing to the end of the line; the "previous" arrow turns it round in the stylesheet. */
function Chevron() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="22"
      height="22"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.25"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="m9 6 6 6-6 6" />
    </svg>
  );
}

type Mote = { x: number; y: number; r: number; v: number; a: number; o: number };
type Spark = { x: number; y: number; vx: number; vy: number; life: number; age: number; w: number; red: boolean };

/** How many sparks fly on a cut, and how fast (px a second). */
const SPARKS = 70;

/**
 * Dust in the light: a few dozen soft specks rising slowly. On every cut
 * (`burst` changes) a shower of sparks flies out from the middle of the film,
 * white and red, each drawn as a short streak. Drawn only while the scene is on
 * screen.
 */
function Dust({ on, burst }: { on: boolean; burst: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const due = useRef(0);

  useEffect(() => {
    if (burst) due.current += 1;
  }, [burst]);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx || !on) return;
    /* Specks of light are soft anyway: drawn at one pixel per screen point, a quarter of the work on a phone. */
    const dpr = 1;
    let w = 0;
    let h = 0;
    let motes: Mote[] = [];
    let sparks: Spark[] = [];
    const size = () => {
      w = canvas.clientWidth;
      h = canvas.clientHeight;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const count = Math.round(Math.min(90, Math.max(28, (w * h) / 16000)));
      motes = Array.from({ length: count }, () => ({
        x: Math.random() * w,
        y: Math.random() * h,
        r: 0.6 + Math.random() * 1.9,
        v: 4 + Math.random() * 14,
        a: 0.12 + Math.random() * 0.5,
        o: Math.random() * Math.PI * 2,
      }));
    };
    size();
    const ro = new ResizeObserver(size);
    ro.observe(canvas);
    /* A cut that came while the scene was off screen is not played late. */
    due.current = 0;

    let raf = 0;
    let last = performance.now();
    const draw = (now: number) => {
      const dt = Math.min(64, now - last) / 1000;
      last = now;
      if (due.current > 0) {
        due.current = 0;
        const reach = Math.max(w, h);
        sparks = sparks.concat(
          Array.from({ length: SPARKS }, () => {
            const a = Math.random() * Math.PI * 2;
            const v = reach * (0.35 + Math.random() * 0.9);
            return {
              x: w / 2 + (Math.random() - 0.5) * w * 0.08,
              y: h * 0.47 + (Math.random() - 0.5) * h * 0.06,
              vx: Math.cos(a) * v,
              vy: Math.sin(a) * v * 0.62,
              life: 0.45 + Math.random() * 0.6,
              age: 0,
              w: 0.8 + Math.random() * 1.8,
              red: Math.random() < 0.3,
            };
          }),
        );
      }
      ctx.clearRect(0, 0, w, h);
      for (const p of motes) {
        p.y -= p.v * dt;
        p.x += Math.sin(now * 0.0005 + p.o) * 6 * dt;
        if (p.y < -4) {
          p.y = h + 4;
          p.x = Math.random() * w;
        }
        const glow = p.a * (0.55 + 0.45 * Math.sin(now * 0.0017 + p.o));
        ctx.beginPath();
        ctx.fillStyle = `rgba(255, 255, 255, ${glow.toFixed(3)})`;
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
      }
      if (sparks.length) {
        ctx.lineCap = "round";
        sparks = sparks.filter((p) => {
          p.age += dt;
          if (p.age >= p.life) return false;
          const slow = Math.exp(-2.6 * p.age);
          const x = p.x + (p.vx * (1 - slow)) / 2.6;
          const y = p.y + (p.vy * (1 - slow)) / 2.6 + 140 * p.age * p.age;
          const tail = 0.045 * slow;
          const fade = 1 - p.age / p.life;
          ctx.strokeStyle = p.red ? `rgba(255, 40, 40, ${fade.toFixed(3)})` : `rgba(255, 255, 255, ${(fade * 0.95).toFixed(3)})`;
          ctx.lineWidth = p.w;
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(x - p.vx * tail, y - p.vy * tail);
          ctx.stroke();
          return true;
        });
      }
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      ctx.clearRect(0, 0, w, h);
    };
  }, [on]);

  return <canvas ref={ref} className={styles.dust} aria-hidden="true" />;
}
