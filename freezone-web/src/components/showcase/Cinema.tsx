import { useCallback, useEffect, useRef, useState } from "react";
import { m, useInView, useMotionValue, useReducedMotion, useScroll, useSpring, useTransform } from "framer-motion";
import { Link } from "@/navigation";
import { useTranslations } from "@/i18n/hooks";
import { HERO_NAMES, HERO_SCENES } from "@/components/home-v2/generated/heroScenes";
import "@/components/home-v2/generated/homeMotion.css";
import { isRtl, Viewfinder } from "./parts";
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

/** The wide set behind each film — also used, blurred, as the light that fills the screen around it. */
const FILM_SETS: readonly string[] = ["1-sunell", "2-servers", "3-rog", "4-aswar", "5-epson", "6-ezviz"].map(
  (name) => `/home-v2/hero/${name}_wide.webp`,
);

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
const FILM_HTML: readonly { __html: string }[] = HERO_SCENES.map((html) => ({ __html: html }));

const panOf = (film: number) => ({ "--from": FILM_PAN[film]?.[0] ?? 0, "--to": FILM_PAN[film]?.[1] ?? 0 }) as React.CSSProperties;

/** A sideways drag longer than this (px) changes the film instead of opening it. */
const SWIPE_PX = 44;
/** Each film stays this long before the next one cuts in. */
const FILM_MS = 4600;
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
 * view travels slowly from side to side across it.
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
  const ref = useRef<HTMLElement>(null);
  const onScreen = useInView(ref, { amount: 0.25 });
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

  /** The screen turns a little toward the mouse, like a thing with depth (-1…1 across and down the scene). */
  const mouseX = useMotionValue(0);
  const mouseY = useMotionValue(0);
  const turnY = useSpring(useTransform(mouseX, [-1, 1], [-2.6, 2.6]), { stiffness: 60, damping: 18 });
  const turnX = useSpring(useTransform(mouseY, [-1, 1], [1.8, -1.8]), { stiffness: 60, damping: 18 });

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
    }, FILM_MS);
    return () => window.clearInterval(id);
  }, [timerKey, paused, calm]);

  /** Keep the film on screen and the one after it in the page. */
  useEffect(() => {
    setMounted((set) => {
      const next = (state.slide + 1) % COUNT;
      if (set.has(state.slide) && set.has(next)) return set;
      const out = new Set(set);
      out.add(state.slide);
      out.add(next);
      return out;
    });
  }, [state.slide]);

  /** Once the page is idle, bring in the rest so a picked film is ready at once. */
  useEffect(() => {
    const all = () => setMounted(new Set(HERO_SCENES.map((_, k) => k)));
    const w = window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number };
    const id = window.setTimeout(() => (w.requestIdleCallback ? w.requestIdleCallback(all, { timeout: 4000 }) : all()), 3000);
    return () => window.clearTimeout(id);
  }, []);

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
      style={calm ? undefined : { y: exitY }}
      onPointerMove={(e) => {
        if (e.pointerType !== "mouse") return;
        const r = e.currentTarget.getBoundingClientRect();
        mouseX.set(((e.clientX - r.left) / r.width) * 2 - 1);
        mouseY.set(((e.clientY - r.top) / r.height) * 2 - 1);
      }}
      onPointerLeave={() => {
        mouseX.set(0);
        mouseY.set(0);
      }}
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
        {FILM_SETS.map((src, k) =>
          mounted.has(k) ? <img key={src} src={src} alt="" decoding="async" className={k === slide && play ? styles.lit : ""} /> : null,
        )}
      </div>
      <span className={styles.cineBeam} aria-hidden="true" />
      <span className={`${styles.cineBeam} ${styles.cineBeamB}`} aria-hidden="true" />
      <Dust on={onScreen && play && !calm} />
      <Viewfinder
        cam={`CAM ${String(slide + 1).padStart(2, "0")}`}
        name={HERO_NAMES[slide]}
        run={onScreen && play && !calm}
        className={styles.cineFinder}
      />
      {cut ? <span key={cut} className={styles.cineSweep} aria-hidden="true" /> : null}

      <m.div
        className={styles.cineStage}
        style={calm ? undefined : { scale: stageScale, opacity: stageFade, rotateX: turnX, rotateY: turnY, transformPerspective: 1800 }}
      >
        <div
          className={styles.cineBand}
          onPointerDown={onPointerDown}
          onPointerUp={onPointerUp}
          onPointerCancel={() => {
            drag.current = null;
          }}
        >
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
                  style={{ ...panOf(k), zIndex: !play ? 1 : k === slide ? 4 : k === prev ? (cut === 6 ? 5 : 2) : 1 }}
                >
                  <div
                    className={`${styles.film} fzh-bn ${phase}`}
                    aria-hidden={k !== slide}
                    /* Static, generated markup (home-v2/generated/heroScenes.ts) — never user data. */
                    dangerouslySetInnerHTML={mounted.has(k) ? FILM_HTML[k] : undefined}
                  />
                </div>
              );
            })}
            {/* The bars and sheen of a cut travel with the film coming in, so their edges meet its edge. */}
            <div key={cut} className={`${styles.filmPan} ${styles.fxPan} ${play ? styles.filmPanOn : ""}`} style={panOf(slide)} aria-hidden="true">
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
          {FILM_SETS.map((src, k) =>
            mounted.has(k) ? (
              <img
                key={src}
                src={src}
                alt=""
                decoding="async"
                className={`${k === slide && play ? styles.lit : ""} ${play && (k === slide || k === prev) ? styles.floorOn : ""}`}
                style={panOf(k)}
              />
            ) : null,
          )}
        </div>
      </m.div>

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
                  key={`${slide}-${timerKey}`}
                  className={`${styles.chapterFill} ${paused ? styles.chapterHeld : ""}`}
                  style={{ animationDuration: `${FILM_MS}ms` }}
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

/** Dust in the light: a few dozen soft specks rising slowly. Drawn only while the scene is on screen. */
function Dust({ on }: { on: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx || !on) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    let w = 0;
    let h = 0;
    let motes: Mote[] = [];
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

    let raf = 0;
    let last = performance.now();
    const draw = (now: number) => {
      const dt = Math.min(64, now - last) / 1000;
      last = now;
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
