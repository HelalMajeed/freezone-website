import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from "react";
import { useInView, useReducedMotion } from "framer-motion";
import { Link } from "@/navigation";
import { useLocale, useTranslations } from "@/i18n/hooks";
import { Arrow, Marquee, SplitText, ZMark, isRtl } from "@/components/showcase/parts";
import { Constellation } from "./Constellation";
import { WorkLink, useWorkName } from "./WorkLink";
import { WorkScreen } from "./WorkScreen";
import { GRAD_FIELDS, WORKS } from "./works";
import s from "./Works.module.css";

/** How long a work stays at the front before the next one comes. */
const AUTO_MS = 6200;
const SWIPE_PX = 40;
const ACCENTS = WORKS.map((w) => w.accent);

/** Where card `i` stands when `active` is at the front: its distance in the deck and the numbers that place it. */
function place(i: number, active: number, n: number) {
  let d = i - active;
  if (d > n / 2) d -= n;
  if (d < -n / 2) d += n;
  const a = Math.abs(d);
  const side = Math.sign(d);
  return {
    d,
    style: {
      "--x": side * (a === 0 ? 0 : 0.6 + (a - 1) * 0.32),
      "--z": `${-a * 170}px`,
      "--ry": `${-side * Math.min(a, 1) * 32}deg`,
      "--sc": 1 - Math.min(a, 3) * 0.06,
      "--op": a > 2 ? 0 : 1 - a * 0.18,
      zIndex: 10 - a,
    } as CSSProperties,
  };
}

/** The front card leans toward the pointer. */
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

/**
 * "Our work" on the home page: the software we built, as a deck of screens
 * turning in depth over a living network. Each screen plays its own little
 * film while it is at the front; the deck moves on by itself, waits while the
 * pointer is on it, and follows arrows, names, swipes and the arrow keys.
 * Under it, a red band offers graduation projects to university students.
 */
export function WorksDeck() {
  const t = useTranslations("Works");
  const locale = useLocale();
  const nameOf = useWorkName();
  const calm = useReducedMotion();
  const ref = useRef<HTMLElement>(null);
  const seen = useInView(ref, { amount: 0.3 });
  const [active, setActive] = useState(0);
  const [hold, setHold] = useState(false);
  const [round, setRound] = useState(0);
  const down = useRef<number | null>(null);
  const n = WORKS.length;
  const running = seen && !calm && !hold;

  const go = (i: number) => {
    setActive(((i % n) + n) % n);
    setRound((r) => r + 1);
  };
  const step = (by: number) => go(active + by);

  /* Time the front card has left: full for each new card, kept while the deck waits. */
  const left = useRef(AUTO_MS);
  useEffect(() => {
    left.current = AUTO_MS;
  }, [active, round]);
  useEffect(() => {
    if (!running) return;
    const started = performance.now();
    const id = window.setTimeout(() => go(active + 1), left.current);
    return () => {
      window.clearTimeout(id);
      left.current = Math.max(0, left.current - (performance.now() - started));
    };
    // `go` only reads `active` and `n`, both listed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, running, round]);

  const onKey = (e: KeyboardEvent<HTMLElement>) => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault();
    const forward = (e.key === "ArrowRight") !== isRtl();
    step(forward ? 1 : -1);
  };

  return (
    <section
      ref={ref}
      id="works"
      className={s.works}
      style={{ "--accent": WORKS[active].accent } as CSSProperties}
      onKeyDown={onKey}
      aria-roledescription="carousel"
      aria-label={t("title")}
    >
      <Constellation accents={ACCENTS} active={active} className={s.net} />
      <div className={s.worksHead}>
        <span className={s.kicker}>{t("kicker")}</span>
        <h2 className={s.worksTitle}>
          <SplitText text={t("title")} by={locale === "ar" ? "words" : "chars"} />
        </h2>
        <p className={s.worksSub}>{t("sub")}</p>
      </div>

      <div
        className={s.deck}
        onPointerEnter={(e) => e.pointerType === "mouse" && setHold(true)}
        onPointerLeave={() => setHold(false)}
        onPointerDown={(e) => {
          down.current = e.clientX;
        }}
        onPointerUp={(e) => {
          if (down.current === null) return;
          const dx = e.clientX - down.current;
          down.current = null;
          if (Math.abs(dx) < SWIPE_PX) return;
          step(dx * (isRtl() ? -1 : 1) < 0 ? 1 : -1);
        }}
      >
        {WORKS.map((w, i) => {
          const { d, style } = place(i, active, n);
          const front = d === 0;
          return (
            <div
              key={w.id}
              className={`${s.card} ${front ? s.cardFront : ""}`}
              style={{ ...style, "--accent": w.accent } as CSSProperties}
              aria-hidden={front ? undefined : true}
              onClick={front ? undefined : () => go(i)}
            >
              <div className={s.cardIn} onPointerMove={front ? lean : undefined} onPointerLeave={rest}>
                <WorkScreen id={w.id} play={front && seen && !calm} />
                <div className={s.cap}>
                  <div className={s.capText}>
                    <span className={s.tag}>
                      <i />
                      {t(`${w.id}Tag`)}
                    </span>
                    <strong className={s.name} dir="auto">
                      {nameOf(w)}
                    </strong>
                    <p className={s.line}>{t(`${w.id}Line`)}</p>
                  </div>
                  <WorkLink work={w} tabIndex={front ? 0 : -1} />
                </div>
                {front ? <span key={round} className={s.flash} /> : null}
              </div>
            </div>
          );
        })}
      </div>

      <div className={s.controls}>
        <button type="button" className={`${s.arrow} ${s.arrowBack}`} onClick={() => step(-1)} aria-label={t("prev")}>
          <Arrow />
        </button>
        <div className={s.chapters}>
          {WORKS.map((w, i) => (
            <button
              key={w.id}
              type="button"
              className={`${s.chapter} ${i === active ? s.chapterOn : ""}`}
              style={{ "--accent": w.accent } as CSSProperties}
              onClick={() => go(i)}
              aria-label={t("show", { name: nameOf(w) })}
              aria-pressed={i === active}
            >
              <span dir="auto">{nameOf(w)}</span>
              <i>
                {i === active ? (
                  <b
                    key={round}
                    style={{ "--ms": `${AUTO_MS}ms` } as CSSProperties}
                    data-run={running ? "" : undefined}
                    data-calm={calm ? "" : undefined}
                  />
                ) : null}
              </i>
            </button>
          ))}
        </div>
        <button type="button" className={s.arrow} onClick={() => step(1)} aria-label={t("next")}>
          <Arrow />
        </button>
      </div>

      <GradBand />
    </section>
  );
}

/** The red band under the deck: graduation projects for university students. */
function GradBand() {
  const t = useTranslations("Works");
  return (
    <div className={s.grad}>
      <div className={s.gradTape} aria-hidden="true">
        <Marquee speed={40} rowClassName={s.gradTapeRow}>
          {GRAD_FIELDS.map((f) => (
            <span key={f} className={s.gradField}>
              {t(f)}
              <ZMark className={s.gradZ} />
            </span>
          ))}
        </Marquee>
      </div>
      <div className={s.gradBody}>
        <div>
          <span className={s.kicker}>{t("gradKicker")}</span>
          <h3 className={s.gradTitle}>
            <SplitText text={t("gradTitle")} by="words" />
          </h3>
          <p className={s.gradText}>{t("gradText")}</p>
        </div>
        <div className={s.gradGo}>
          <Link href="/projects#graduation" className={`${s.pill} ${s.pillWhite}`}>
            {t("gradCta")}
            <Arrow />
          </Link>
          <Link href="/projects" className={`${s.pill} ${s.pillGhost}`}>
            {t("allProjects")}
            <Arrow />
          </Link>
        </div>
      </div>
    </div>
  );
}
