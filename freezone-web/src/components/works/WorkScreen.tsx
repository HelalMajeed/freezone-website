import type { CSSProperties } from "react";
import { useTranslations } from "@/i18n/hooks";
import { productImage } from "@/site/catalog";
import { ZMark } from "@/components/showcase/ZMark";
import type { WorkId } from "./works";
import s from "./Works.module.css";

/**
 * A small film of each work, drawn in the page: OORR answering a question
 * step by step, PayWell taking a payment through its checks, Radiant's agents
 * passing signals, the OORR API answering a request, Quantum Minds' qubits,
 * this store selling, a cashier printing an invoice.
 *
 * Every element's resting style is the finished frame, so a card that is not
 * playing (the deck's side cards, "reduce motion") still shows the whole
 * picture; `play` starts the loop from its first frame. Decoration only — the
 * card around it carries the words.
 */
export function WorkScreen({ id, play, className = "" }: { id: WorkId; play: boolean; className?: string }) {
  return (
    <div className={`${s.screen} ${className}`} data-work={id} data-play={play ? "" : undefined} aria-hidden="true">
      {SCENES[id]()}
      <span className={s.screenSheen} />
    </div>
  );
}

const k = (n: number) => ({ "--k": n }) as CSSProperties;

function Oorr() {
  const t = useTranslations("Works");
  return (
    <div className={s.oorr}>
      <div className={s.oBar}>
        <b>OORR AI</b>
        <i />
        <i />
        <i />
      </div>
      <p className={`${s.bubble} ${s.oAsk}`}>
        {t("oorrQ")} <bdi dir="ltr">2x + 6 = 14</bdi>
        {t("oorrQMark")}
      </p>
      <div className={`${s.bubble} ${s.oAns}`}>
        <span className={s.oStep} style={k(0)}>
          <em>1</em>
          {t("oorrS1")}: <bdi dir="ltr">2x = 8</bdi>
        </span>
        <span className={s.oStep} style={k(1)}>
          <em>2</em>
          {t("oorrS2")}: <bdi dir="ltr">x = 4</bdi>
        </span>
        <span className={s.oStep} style={k(2)}>
          <em>3</em>
          {t("oorrS3")}: <bdi dir="ltr">2 × 4 + 6 = 14</bdi>
          <b className={s.oTick}>✓</b>
        </span>
      </div>
      <div className={s.oWave}>
        {Array.from({ length: 14 }, (_, n) => (
          <i key={n} style={k(n)} />
        ))}
      </div>
    </div>
  );
}

function PayWell() {
  const t = useTranslations("Works");
  return (
    <div className={s.pay}>
      <span className={s.pRing} />
      <span className={`${s.pRing} ${s.pRingB}`} />
      <img className={s.pDollar} src="/works/paywell-dollar.webp" alt="" width={640} height={640} loading="lazy" decoding="async" />
      <div className={s.pFlow}>
        <p className={s.pAsk}>
          <span>{t("payAsk")}</span>
        </p>
        {[1, 2, 3, 4, 5].map((n) => (
          <p key={n} className={`${s.pStep} ${n === 5 ? s.pDone : ""}`} style={k(n)}>
            <b />
            {t(`payS${n}`)}
          </p>
        ))}
      </div>
    </div>
  );
}

/** Radiant's own agents, as named on its site. */
const AGENTS = ["Photon", "Flame", "Ray", "Glow", "Ember", "Shine", "Sprint", "Spread"];
const AGENT_AT = AGENTS.map((_, n) => {
  const a = ((n * 45 + 22.5) * Math.PI) / 180;
  return [200 + Math.cos(a) * 150, 125 + Math.sin(a) * 88] as const;
});

function Radiant() {
  return (
    <div className={s.rad}>
      <svg className={s.rNet} viewBox="0 0 400 250" preserveAspectRatio="none">
        {AGENT_AT.map(([x, y], n) => (
          <line key={n} x1={200} y1={125} x2={x} y2={y} style={k(n)} />
        ))}
        {AGENT_AT.map(([x, y], n) => {
          const [x2, y2] = AGENT_AT[(n + 1) % AGENT_AT.length];
          return <line key={`r${n}`} className={s.rRim} x1={x} y1={y} x2={x2} y2={y2} />;
        })}
      </svg>
      {AGENT_AT.map(([x, y], n) => (
        <span key={n} className={s.rNode} style={{ ...k(n), left: `${x / 4}%`, top: `${y / 2.5}%` }}>
          <i />
          {AGENTS[n]}
        </span>
      ))}
      <span className={s.rCore} />
      <img className={s.rMark} src="/works/radiant-mark.webp" alt="" width={480} height={289} loading="lazy" decoding="async" />
      <span className={s.rDot} />
    </div>
  );
}

function OorrApi() {
  return (
    <div className={s.api}>
      <img className={s.aShot} src="/works/oorr-api.webp" alt="" width={1200} height={833} loading="lazy" decoding="async" />
      {/* The quickstart request of the OORR API documentation. */}
      <div className={s.aCode} dir="ltr">
        <p style={k(0)}>
          <b>POST</b> /api/tutor
        </p>
        <p style={k(1)}>
          {"{ "}
          <span className={s.aKey}>&quot;message&quot;</span>: &quot;<bdi dir="rtl">اشرح قانون أوم بإيجاز</bdi>&quot;,
        </p>
        <p style={k(2)}>
          {"  "}
          <span className={s.aKey}>&quot;modelTier&quot;</span>: &quot;basic&quot; {"}"}
        </p>
        <p className={s.aOk} style={k(3)}>
          200 · <span className={s.aKey}>&quot;model&quot;</span>: &quot;sargon-1.5&quot;
        </p>
      </div>
    </div>
  );
}

/** Qubit states and gates scattered round the atom: [label, left %, top %]. */
const KETS: readonly (readonly [string, number, number])[] = [
  ["|0⟩", 12, 20],
  ["|1⟩", 80, 24],
  ["|ψ⟩", 15, 74],
  ["H", 84, 72],
  ["CNOT", 46, 88],
];

function Quantum() {
  return (
    <div className={s.qm}>
      <span className={s.qGlow} />
      <div className={s.qAtom}>
        {[0, 1, 2].map((n) => (
          <span key={n} className={s.qRing} style={k(n)}>
            <span className={s.qSpin}>
              <i />
            </span>
          </span>
        ))}
      </div>
      <img className={s.qLogo} src="/works/quantum-minds.webp" alt="" width={520} height={520} loading="lazy" decoding="async" />
      {KETS.map(([q, x, y], n) => (
        <span key={q} className={s.qKet} style={{ ...k(n), left: `${x}%`, top: `${y}%` }} dir="ltr">
          {q}
        </span>
      ))}
    </div>
  );
}

/** Products the little store sells — the owner's own picks from the home reels. */
const FZ_PRODUCTS = ["FZ-377", "FZ-179", "FZ-107"];

function FreeZone() {
  const t = useTranslations("Works");
  return (
    <div className={s.fz}>
      <div className={s.fBar}>
        <ZMark className={s.fZ} />
        <i />
        <i />
        <span className={s.fCart}>
          <b>1</b>
        </span>
      </div>
      <div className={s.fRow}>
        {FZ_PRODUCTS.map((id, n) => (
          <span key={id} className={s.fTile} style={k(n)}>
            <img src={productImage(id, "small")} alt="" width={320} height={320} loading="lazy" decoding="async" />
            <i />
            <i />
          </span>
        ))}
      </div>
      <div className={s.fDash}>
        <small>{t("fzSales")}</small>
        <div className={s.fBars}>
          {[38, 52, 46, 64, 58, 76, 90].map((h, n) => (
            <i key={n} style={{ ...k(n), height: `${h}%` }} />
          ))}
        </div>
        <svg className={s.fLine} viewBox="0 0 100 40" preserveAspectRatio="none">
          <path d="M0 34 L16 27 L33 30 L50 19 L66 22 L83 11 L100 4" pathLength={1} />
        </svg>
      </div>
    </div>
  );
}

function Business() {
  const t = useTranslations("Works");
  return (
    <div className={s.biz}>
      <div className={s.bPos}>
        <p className={s.bHead}>
          <b>{t("bizCashier")}</b>
          <i />
        </p>
        <div className={s.bKeys}>
          {Array.from({ length: 9 }, (_, n) => (
            <i key={n} style={k(n)} />
          ))}
        </div>
      </div>
      <div className={s.bPrinter}>
        <span className={s.bSlot} />
        <div className={s.bPaper}>
          <div className={s.bReceipt}>
            <b>{t("bizInvoice")}</b>
            {[0, 1, 2, 3].map((n) => (
              <p key={n} className={s.bItem} style={k(n)}>
                <i />
                <i />
              </p>
            ))}
            <p className={s.bTotal}>
              <span>{t("bizTotal")}</span>
              <i />
            </p>
            <span className={s.bCode} />
          </div>
        </div>
      </div>
    </div>
  );
}

const SCENES: Record<WorkId, () => React.ReactElement> = {
  oorr: () => <Oorr />,
  paywell: () => <PayWell />,
  radiant: () => <Radiant />,
  oorrApi: () => <OorrApi />,
  quantum: () => <Quantum />,
  freezone: () => <FreeZone />,
  business: () => <Business />,
};
