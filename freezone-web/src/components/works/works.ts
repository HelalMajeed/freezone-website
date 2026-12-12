/**
 * The software we built, shown on the home page ("Our work") and on the
 * projects page. Names stay in Latin in both languages (they are product
 * names); everything else is in the `Works` messages under `<id>Tag`,
 * `<id>Line` and `<id>P1…`. Pictures are re-hosted in `public/works/`.
 */
export type WorkId = "oorr" | "paywell" | "radiant" | "oorrApi" | "quantum" | "freezone" | "business";

export type Work = {
  id: WorkId;
  /** Product name; `null` = translated (`Works.<id>Name`). */
  name: string | null;
  /** The product's own colour, used for its dot, ticks and light. */
  accent: string;
  /** Where the link goes: a public site, the public code, or WhatsApp (`null`). */
  href: string | null;
  /** What the link says. */
  linkKey: "visit" | "repo" | "askSystem";
  /** How many `<id>P…` lines it has. */
  points: number;
};

export const WORKS: readonly Work[] = [
  { id: "oorr", name: "OORR AI", accent: "#c6f88b", href: "https://oorr.ai", linkKey: "visit", points: 4 },
  { id: "paywell", name: "PayWell", accent: "#4d8dff", href: "https://radiant-iraq.com/hackathon/", linkKey: "visit", points: 4 },
  { id: "radiant", name: "Radiant", accent: "#9fc3ff", href: "https://radiant-iraq.com/", linkKey: "visit", points: 3 },
  { id: "oorrApi", name: "OORR API", accent: "#71d9c2", href: "https://radiant-iraq.com/docs/oorr/", linkKey: "visit", points: 3 },
  { id: "quantum", name: "Quantum Minds", accent: "#a78bfa", href: "https://radiant-iraq.com/quantum-minds/", linkKey: "visit", points: 3 },
  { id: "freezone", name: "FreeZone", accent: "#ff2a2a", href: "https://github.com/HelalMajeed/freezone-website", linkKey: "repo", points: 3 },
  { id: "business", name: null, accent: "#ffb547", href: null, linkKey: "askSystem", points: 3 },
];

/** Fields offered for graduation projects (`Works.<key>` and `Works.<key>Ex`). */
export const GRAD_FIELDS = ["fAi", "fWeb", "fMobile", "fSecurity", "fIot", "fNet", "fData", "fGames"] as const;
export type GradField = (typeof GRAD_FIELDS)[number];
