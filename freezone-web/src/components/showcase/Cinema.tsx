import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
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
 * Full screen, the film is shown larger than most screens are wide, and the
 * camera moves over it once while it plays: [where it starts, where it comes
 * to rest], with 1 = the film's left end in view, 0 = its middle and -1 = its
 * right end. Every film ends where its own lettering is.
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
 * start all its movement over, on every redraw of the scene. The same object
 * every time leaves the film alone.
 */
const FILM_HTML: readonly { __html: string }[] = HERO_SCENES.map((html) => ({ __html: html }));

const panOf = (film: number) => ({ "--from": FILM_PAN[film]?.[0] ?? 0, "--to": FILM_PAN[film]?.[1] ?? 0 }) as CSSProperties;
const two = (n: number) => String(n).padStart(2, "0");

const COUNT = HERO_SCENES.length;
/** A sideways drag longer than this (px) changes the camera instead of opening the film. */
const SWIPE_PX = 44;
/** How long one film plays full screen. */
const FILM_MS = 4600;
/** How long the wall of cameras shows before the camera goes into the next one … */
const WALL_MS = 2400;
/** … the first time (from the moment the screens start switching on) … */
const WALL_FIRST_MS = 2900;
/** … and after the visitor asked for the wall. */
const WALL_ASKED_MS = 6000;
/** When, on the wall, the target moves on to the next screen. */
const RETARGET_MS = 700;
/** The zoom into a screen, and back out. */
const ZOOM_MS = 950;
/** A channel switch: static over the picture; the new film is put in under it at SWAP_AT_MS. */
const SWITCH_MS = 560;
const SWAP_AT_MS = 210;
const ZOOM_EASE = "cubic-bezier(0.76, 0, 0.24, 1)";

/**
 * wall   — the six cameras on one screen, all playing
 * in     — the camera zooms into one of them
 * live   — that one full screen
 * switch — a channel switch straight to another camera, through static
 * out    — the camera zooms back out to the wall
 */
type Phase = "wall" | "in" | "live" | "switch" | "out";

/**
 * The opening scene, dressed as what the showroom sells: the screen of a
 * security-camera recorder. It opens on the multi-camera view — the six brand
 * films (the previous home's banners) playing side by side, each screen
 * switching on like a monitor — then a red target picks one and the camera
 * zooms into it until it fills the screen, where the film plays with the
 * camera moving over it. After that it either jumps straight to the next
 * camera through a burst of static, or zooms back out to the wall and picks
 * the next one. Any screen on the wall can be clicked; the marks at the
 * bottom, the arrows, a swipe or the arrow keys change camera; the grid button
 * goes back to the wall; a click on the full-screen film opens what it shows.
 * The pointer on the controls or on the wall holds it; it rests off screen.
 *
 * With "reduce motion" it is the wall alone, still, each screen a link.
 * `play` turns true when the opening curtain starts to open.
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

  const [phase, setPhase] = useState<Phase>("wall");
  /** The camera full screen (or about to be). */
  const [ch, setCh] = useState(0);
  /** The screen the target is on, on the wall. */
  const [pick, setPick] = useState(0);
  /** Bumped for every new full-screen film, which remounts it so it plays from its start. */
  const [run, setRun] = useState(0);
  /** Bumped by every choice of the visitor, so the timers start counting again. */
  const [timerKey, setTimerKey] = useState(0);
  const [held, setHeld] = useState(false);
  const [focus, setFocus] = useState(false);
  const paused = held || focus || !play || !onScreen;

  /** Films shown full screen so far: every second change goes back out through the wall. */
  const lives = useRef(0);
  const firstWall = useRef(true);
  const askedWall = useRef(false);
  const nextPick = useRef(0);
  const switchTarget = useRef(0);

  const stageRef = useRef<HTMLDivElement>(null);
  const wallRef = useRef<HTMLDivElement>(null);
  const tileRefs = useRef<(HTMLDivElement | null)[]>([]);
  const mainRef = useRef<HTMLDivElement>(null);
  const growRef = useRef<HTMLDivElement>(null);
  const filmRef = useRef<HTMLDivElement>(null);
  /** Where the target sits on the wall, in the stage's own pixels. */
  const [aim, setAim] = useState<{ x: number; y: number; w: number; h: number } | null>(null);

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

  const full = phase !== "wall";

  /* ── Moves ── */

  const zoomIn = (k: number) => {
    firstWall.current = false;
    askedWall.current = false;
    setCh(k);
    setPick(k);
    setRun((r) => r + 1);
    setPhase("in");
    setTimerKey((n) => n + 1);
  };
  const switchTo = (k: number) => {
    if (k === ch) return;
    switchTarget.current = k;
    setPhase("switch");
    setTimerKey((n) => n + 1);
  };
  const zoomOut = (then: number) => {
    nextPick.current = then;
    setPick(ch);
    setPhase("out");
    setTimerKey((n) => n + 1);
  };
  /** Another camera, by number: through static when one is full screen, by zooming in from the wall. */
  const choose = (k: number) => {
    if (phase === "wall") zoomIn(k);
    else if (phase === "live") switchTo(k);
  };
  const step = (by: 1 | -1) => choose(((((phase === "wall" ? pick : ch) + by) % COUNT) + COUNT) % COUNT);
  const toWall = () => {
    if (phase !== "live") return;
    askedWall.current = true;
    zoomOut((ch + 1) % COUNT);
  };

  /* ── Time ── */

  /* On the wall: the target moves on to the next screen, then the camera goes in. */
  useEffect(() => {
    if (calm || paused || phase !== "wall") return;
    const first = firstWall.current;
    const wait = first ? WALL_FIRST_MS : askedWall.current ? WALL_ASKED_MS : WALL_MS;
    const retarget = first ? undefined : window.setTimeout(() => setPick(nextPick.current), RETARGET_MS);
    const go = window.setTimeout(() => zoomIn(nextPick.current), wait);
    return () => {
      window.clearTimeout(go);
      if (retarget) window.clearTimeout(retarget);
    };
  }, [phase, paused, calm, timerKey]);

  /* Full screen: after the film's time, the next camera — straight through static, or out through the wall. */
  useEffect(() => {
    if (calm || paused || phase !== "live") return;
    const id = window.setTimeout(() => {
      const next = (ch + 1) % COUNT;
      lives.current += 1;
      if (lives.current % 2 === 1) switchTo(next);
      else zoomOut(next);
    }, FILM_MS);
    return () => window.clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- switchTo/zoomOut only set state; the timer restarts on timerKey
  }, [phase, paused, calm, ch, timerKey]);

  /* A channel switch plays to its end even if the pointer arrives meanwhile. */
  useEffect(() => {
    if (phase !== "switch") return;
    const swap = window.setTimeout(() => {
      setCh(switchTarget.current);
      setPick(switchTarget.current);
      setRun((r) => r + 1);
    }, SWAP_AT_MS);
    const done = window.setTimeout(() => setPhase("live"), SWITCH_MS);
    return () => {
      window.clearTimeout(swap);
      window.clearTimeout(done);
    };
  }, [phase]);

  /* ── The zoom ──
     The full-screen layer opens out of the screen on the wall: its clip starts
     on that screen's frame, and the film inside starts at that screen's size
     and place, so the two meet; the wall behind pushes in and fades. Out is
     the same, backwards. Measured just before the first frame is drawn. */
  useLayoutEffect(() => {
    if (phase !== "in" && phase !== "out") return;
    const stage = stageRef.current;
    const tile = tileRefs.current[ch];
    const box = tile?.querySelector<HTMLElement>("[data-box]");
    const main = mainRef.current;
    const grow = growRef.current;
    const film = filmRef.current;
    const wall = wallRef.current;
    const done = () => setPhase(phase === "in" ? "live" : "wall");
    if (!stage || !tile || !box || !main || !grow || !film || !wall || typeof main.animate !== "function") {
      done();
      return;
    }
    const S = stage.getBoundingClientRect();
    /* The stage may be scaled by the scroll: work in its own pixels. */
    const k = S.width / (stage.offsetWidth || S.width) || 1;
    const local = (r: DOMRect) => ({ l: (r.left - S.left) / k, t: (r.top - S.top) / k, w: r.width / k, h: r.height / k });
    const T = local(tile.getBoundingClientRect());
    const B = local(box.getBoundingClientRect());
    const F = local(film.getBoundingClientRect());
    const W = S.width / k;
    const H = S.height / k;
    const clipTile = `inset(${T.t}px ${W - T.l - T.w}px ${H - T.t - T.h}px ${T.l}px round 12px)`;
    const clipFull = "inset(0px 0px 0px 0px round 0px)";
    const scale = B.h / F.h;
    const dx = B.l + B.w / 2 - (F.l + F.w / 2);
    const dy = B.t + B.h / 2 - (F.t + F.h / 2);
    grow.style.transformOrigin = `${F.l + F.w / 2}px ${F.t + F.h / 2}px`;
    wall.style.transformOrigin = `${T.l + T.w / 2}px ${T.t + T.h / 2}px`;
    const small = `translate(${dx}px, ${dy}px) scale(${scale})`;
    const opts: KeyframeAnimationOptions = { duration: ZOOM_MS, easing: ZOOM_EASE, fill: "both" };
    const inward = phase === "in";
    const anims = [
      main.animate(inward ? [{ clipPath: clipTile }, { clipPath: clipFull }] : [{ clipPath: clipFull }, { clipPath: clipTile }], opts),
      grow.animate(inward ? [{ transform: small }, { transform: "none" }] : [{ transform: "none" }, { transform: small }], opts),
      wall.animate(
        inward
          ? [
              { transform: "none", opacity: 1 },
              { transform: "scale(1.3)", opacity: 0.12 },
            ]
          : [
              { transform: "scale(1.3)", opacity: 0.12 },
              { transform: "none", opacity: 1 },
            ],
        opts,
      ),
    ];
    anims[0]!.onfinish = done;
    return () => anims.forEach((a) => a.cancel());
  }, [phase, ch]);

  /* The target follows the screen it is on, and the screens when the page changes size. */
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const place = () => {
      const tile = tileRefs.current[pick];
      if (!tile) return;
      const S = stage.getBoundingClientRect();
      const k = S.width / (stage.offsetWidth || S.width) || 1;
      const r = tile.getBoundingClientRect();
      setAim({ x: (r.left - S.left) / k, y: (r.top - S.top) / k, w: r.width / k, h: r.height / k });
    };
    place();
    const ro = new ResizeObserver(place);
    ro.observe(stage);
    return () => ro.disconnect();
  }, [pick]);

  /* ── Pointer and keys ── */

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

  const shownCh = full ? ch : pick;
  const live = phase === "live" || phase === "switch";

  return (
    <m.section
      ref={ref}
      className={`${styles.cine} ${onScreen ? "" : styles.cineIdle} ${full && !calm ? styles.cineFull : ""} ${
        phase === "switch" ? styles.cineSwitch : ""
      }`}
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
      {/* The hall: the chosen film's set, blurred, lights the room behind the screens. */}
      <div className={styles.cineLight} aria-hidden="true">
        {FILM_SETS.map((src, k) => (
          <img key={src} src={src} alt="" decoding="async" className={k === shownCh && play ? styles.lit : ""} />
        ))}
      </div>
      <span className={styles.cineBeam} aria-hidden="true" />
      <span className={`${styles.cineBeam} ${styles.cineBeamB}`} aria-hidden="true" />

      <m.div
        ref={stageRef}
        className={styles.cineStage}
        style={calm ? undefined : { scale: stageScale, opacity: stageFade, rotateX: turnX, rotateY: turnY, transformPerspective: 1800 }}
      >
        {/* The recorder's multi-camera view. */}
        <div
          ref={wallRef}
          className={`${styles.nvr} ${!calm && !play ? styles.nvrArmed : ""} ${!calm && play ? styles.nvrOn : ""} ${live ? styles.nvrAsleep : ""}`}
          {...hold}
        >
          {FILM_HTML.map((html, k) => (
            <div
              key={k}
              ref={(el) => {
                tileRefs.current[k] = el;
              }}
              className={`${styles.cam} ${!calm && k === pick && !full ? styles.camPick : ""}`}
              style={{ "--i": k } as CSSProperties}
            >
              <span className={styles.camBox} data-box="">
                {/* Static, generated markup (home-v2/generated/heroScenes.ts) — never user data. */}
                <span className={`${styles.film} fzh-bn fzh-bn-on`} aria-hidden="true" dangerouslySetInnerHTML={html} />
              </span>
              <span className={styles.camOver} aria-hidden="true" dir="ltr">
                <span className={styles.camCh}>CH{two(k + 1)}</span>
                <span className={styles.camRec}>
                  <i />
                  {!calm && k === pick && !full ? "LIVE" : "REC"}
                </span>
                <span className={styles.camName}>{HERO_NAMES[k]}</span>
              </span>
              {calm ? (
                <Link href={FILM_LINKS[k] ?? "/products"} className={styles.camHit} aria-label={t("heroOpen", { name: HERO_NAMES[k] })} />
              ) : (
                <button
                  type="button"
                  className={styles.camHit}
                  aria-label={t("heroDot", { n: k + 1, name: HERO_NAMES[k] })}
                  tabIndex={full ? -1 : 0}
                  onClick={() => (phase === "wall" ? zoomIn(k) : undefined)}
                />
              )}
            </div>
          ))}
        </div>

        {/* The target: it glides to the screen the camera will go into next. */}
        {!calm && aim ? (
          <span
            className={`${styles.aim} ${phase === "wall" && play ? styles.aimOn : ""}`}
            style={{ left: aim.x, top: aim.y, width: aim.w, height: aim.h }}
            aria-hidden="true"
          >
            <i key={pick} />
          </span>
        ) : null}

        {/* One camera, full screen. */}
        {!calm && full ? (
          <div ref={mainRef} className={styles.main}>
            <div ref={growRef} className={styles.mainGrow}>
              <img key={`light-${ch}`} className={styles.mainLight} src={FILM_SETS[ch]} alt="" decoding="async" aria-hidden="true" />
              <div className={styles.mainBand}>
                <div
                  className={styles.cineBand}
                  onPointerDown={onPointerDown}
                  onPointerUp={onPointerUp}
                  onPointerCancel={() => {
                    drag.current = null;
                  }}
                >
                  <div className={styles.cinePan}>
                    <div key={`pan-${run}`} ref={filmRef} className={`${styles.filmPan} ${styles.filmPanOn}`} style={panOf(ch)}>
                      {/* Remounted for every new film, so it plays from its start. Static, generated markup. */}
                      <div className={`${styles.film} fzh-bn fzh-bn-on`} aria-hidden="true" dangerouslySetInnerHTML={FILM_HTML[ch]} />
                    </div>
                  </div>
                  {/* The whole film is one link (the pictures carry no buttons of their own). */}
                  <Link
                    href={FILM_LINKS[ch] ?? "/products"}
                    className={styles.filmLink}
                    aria-label={t("heroOpen", { name: HERO_NAMES[ch] })}
                    draggable={false}
                    tabIndex={live ? 0 : -1}
                    onClick={(e) => {
                      if (!swiped.current) return;
                      e.preventDefault();
                      swiped.current = false;
                    }}
                  />
                </div>
                {/* The floor under the screen: the set again, upside down and soft. */}
                <div className={styles.cineFloor} aria-hidden="true">
                  <img
                    key={`floor-${run}`}
                    src={FILM_SETS[ch]}
                    alt=""
                    decoding="async"
                    className={`${styles.lit} ${styles.floorOn}`}
                    style={panOf(ch)}
                  />
                </div>
              </div>
              {/* A refresh line running down the picture, and a band of light across it, as each camera comes up. */}
              <span key={`scan-${run}`} className={styles.mainScan} aria-hidden="true" />
              <span key={`sweep-${run}`} className={styles.cineSweep} aria-hidden="true" />
              {/* Static of a channel switch. */}
              <span className={styles.mainStatic} aria-hidden="true" />
            </div>
          </div>
        ) : null}
      </m.div>

      <Dust on={onScreen && play && !calm} />
      <Viewfinder
        cam={full ? `CAM ${two(ch + 1)}` : `MULTI ${COUNT} CH`}
        name={full ? HERO_NAMES[ch] : undefined}
        run={onScreen && play && !calm}
        className={styles.cineFinder}
      />

      {!calm ? (
        <>
          <button type="button" className={`${styles.cineArrow} ${styles.cinePrev}`} aria-label={t("heroPrev")} onClick={() => step(-1)} {...hold}>
            <Chevron />
          </button>
          <button type="button" className={`${styles.cineArrow} ${styles.cineNext}`} aria-label={t("heroNext")} onClick={() => step(1)} {...hold}>
            <Chevron />
          </button>

          <m.div className={styles.chapters} style={{ opacity: railFade }} {...hold}>
            <button type="button" className={styles.tapeGo} onClick={onTape} data-tape="" aria-label={tShow(tape ? "stop" : "play")}>
              <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                {tape ? <path d="M6 5h4v14H6zM14 5h4v14h-4z" /> : <path d="M7 4.5v15l13-7.5z" />}
              </svg>
              <span>{tShow(tape ? "stop" : "play")}</span>
            </button>
            <button
              type="button"
              className={`${styles.gridGo} ${!full ? styles.gridGoOn : ""}`}
              aria-label={tShow("allCams")}
              aria-pressed={!full}
              title={tShow("allCams")}
              onClick={toWall}
            >
              <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <rect x="3" y="4" width="8" height="4.5" rx="1" />
                <rect x="13" y="4" width="8" height="4.5" rx="1" />
                <rect x="3" y="9.75" width="8" height="4.5" rx="1" />
                <rect x="13" y="9.75" width="8" height="4.5" rx="1" />
                <rect x="3" y="15.5" width="8" height="4.5" rx="1" />
                <rect x="13" y="15.5" width="8" height="4.5" rx="1" />
              </svg>
            </button>
            {HERO_NAMES.map((name, k) => {
              const on = k === shownCh;
              return (
                <button
                  key={name}
                  type="button"
                  className={`${styles.chapter} ${on ? styles.chapterOn : ""}`}
                  aria-label={t("heroDot", { n: k + 1, name })}
                  aria-current={on && full ? "true" : undefined}
                  onClick={() => choose(k)}
                >
                  <span className={styles.chapterText} aria-hidden="true">
                    <span className={styles.chapterNo}>{two(k + 1)}</span>
                    <span className={styles.chapterName}>{name}</span>
                  </span>
                  <span className={styles.chapterLine} aria-hidden="true">
                    {on && phase === "live" && play ? (
                      /* Fills while this camera's time runs; re-keyed so it starts again on every change. */
                      <span
                        key={`${run}-${timerKey}`}
                        className={`${styles.chapterFill} ${paused ? styles.chapterHeld : ""}`}
                        style={{ animationDuration: `${FILM_MS}ms` }}
                      />
                    ) : null}
                  </span>
                </button>
              );
            })}
          </m.div>
        </>
      ) : null}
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
