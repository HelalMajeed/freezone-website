import { useQuery } from "@tanstack/react-query";
import { fold, labelMatches, runSearch, type SearchResult } from "./search";
import { productSpecs, SPEC_DEFS, sortValues, type SpecDef } from "./specs";

/**
 * The storefront catalogue is static data shipped with the site (src/site/data,
 * written by the catalogue export — see README.md in this folder). Nothing here
 * talks to the API: products, prices and pictures change by regenerating the
 * data files and deploying.
 */

export type SiteLocale = "ar" | "en";

export type SiteCat = { id: string; ar: string; en: string };
export type SiteSub = { id: string; cat: string; ar: string; en: string };

export type SiteProduct = {
  /** FZ-001 … — also the picture file name and the product URL. */
  id: string;
  /** "" for items without a brand ("other brands"). */
  brand: string;
  model: string;
  sub: string;
  cat: string;
  nameAr: string;
  nameEn: string;
  /** Card title: the product type without brand and model. */
  kindAr: string;
  kindEn: string;
  /** Selling price, whole Iraqi dinars. */
  price: number;
  flag?: "new" | "out";
  /** How many pictures it has when more than one: FZ-001.webp, then FZ-001-2.webp … FZ-001-<pics>.webp. */
  pics?: number;
};

type RawCatalog = { cats: SiteCat[]; subs: SiteSub[]; brands: string[]; products: SiteProduct[] };

export type SiteCatalog = RawCatalog & {
  byId: Map<string, SiteProduct>;
  catById: Map<string, SiteCat>;
  subById: Map<string, SiteSub>;
};

/** URL value for the "other brands" group (products whose brand is ""). */
export const OTHER_BRAND = "other";

/** Bidi isolates / non-breaking characters the Arabic names carry for layout only. */
export function plainText(s: string): string {
  return s
    .replace(/[\u2066\u2067\u2068\u2069]/g, "")
    .replace(/\u2011/g, "-")
    .replace(/\u00a0/g, " ");
}

/** Text as search compares it (search.ts › fold): one form per Arabic letter, Western digits, lower case. */
export function searchKey(s: string): string {
  return fold(s);
}

export function prepareCatalog(raw: RawCatalog): SiteCatalog {
  return {
    ...raw,
    byId: new Map(raw.products.map((p) => [p.id, p])),
    catById: new Map(raw.cats.map((c) => [c.id, c])),
    subById: new Map(raw.subs.map((s) => [s.id, s])),
  };
}

/** Starts fetching the catalogue (once); main.tsx calls this before the first page is drawn. */
export function fetchCatalogData() {
  return import("./data/catalog.json");
}

async function loadCatalog(): Promise<SiteCatalog> {
  const mod = await fetchCatalogData();
  return prepareCatalog(mod.default as unknown as RawCatalog);
}

/**
 * The whole catalogue (one cached chunk, about 320 KB compressed, read with JSON.parse). Every
 * prerendered page names it in its head so the browser fetches it alongside the
 * site's code (scripts/prerender.mjs › earlyFetch); main.tsx starts it too.
 */
export function useCatalog() {
  return useQuery({ queryKey: ["site-catalog"], queryFn: loadCatalog, staleTime: Infinity, gcTime: Infinity });
}

/** Products per spec-line file: data/features/<locale>/<n>.json holds FZ-(n×100+1) … FZ-(n×100+100). */
export const FEATURE_CHUNK = 100;

/** Which spec-line file holds a product. */
export function featureChunk(id: string): number {
  return Math.floor((Number(id.replace(/^FZ-/, "")) - 1) / FEATURE_CHUNK);
}

const FEATURE_FILES = import.meta.glob<{ default: Record<string, string[]> }>("./data/features/*/*.json");

async function loadFeatures(locale: SiteLocale, chunk: number): Promise<Record<string, string[]>> {
  const load = FEATURE_FILES[`./data/features/${locale}/${chunk}.json`];
  return load ? (await load()).default : {};
}

/** Specification lines of a product and its hundred neighbours, in one language — loaded on the product page only. */
export function useFeatures(locale: SiteLocale, id: string) {
  const chunk = featureChunk(id);
  return useQuery({
    queryKey: ["site-features", locale, chunk],
    queryFn: () => loadFeatures(locale, chunk),
    staleTime: Infinity,
    gcTime: Infinity,
  });
}

export function productName(p: SiteProduct, locale: SiteLocale): string {
  return locale === "ar" ? p.nameAr : p.nameEn;
}

export function productKind(p: SiteProduct, locale: SiteLocale): string {
  return locale === "ar" ? p.kindAr : p.kindEn;
}

export function labelOf(x: { ar: string; en: string } | undefined, locale: SiteLocale): string {
  return x ? (locale === "ar" ? x.ar : x.en) : "";
}

export function productImage(id: string, size: "full" | "small" = "full", n = 1): string {
  if (n > 1) return `/catalog/${id}-${n}.webp`;
  return size === "small" ? `/catalog/s/${id}.webp` : `/catalog/${id}.webp`;
}

/** Every picture of a product, full size, first one first. */
export function productImages(p: Pick<SiteProduct, "id" | "pics">): string[] {
  return Array.from({ length: Math.max(1, p.pics ?? 1) }, (_, i) => productImage(p.id, "full", i + 1));
}

/** 1540000 → "1,540,000" (Western digits in both languages, as on the price tags). */
export function formatMoney(n: number): string {
  return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

/**
 * "fz-012" → "FZ-012". Only the letters' case is forgiven — the same rule as the
 * product edge function (netlify/edge-functions/seo-product-404.ts), so a URL
 * never shows a product while answering 404.
 */
export function normalizeProductId(raw: string): string {
  return raw.trim().toUpperCase();
}

/* ── Product list: filters kept in the URL ───────────────────────────────── */

/** How the list is ordered: best match (or the catalogue's order), by price, or new arrivals first. */
export type SortKey = "default" | "price-asc" | "price-desc" | "new";
export const SORT_KEYS: readonly SortKey[] = ["default", "price-asc", "price-desc", "new"];

/** Quick price ranges, in whole dinars; `max` is exclusive, null = no upper end. */
export const PRICE_RANGES: readonly { id: string; min: number; max: number | null }[] = [
  { id: "0-100000", min: 0, max: 100_000 },
  { id: "100000-500000", min: 100_000, max: 500_000 },
  { id: "500000-1500000", min: 500_000, max: 1_500_000 },
  { id: "1500000-3000000", min: 1_500_000, max: 3_000_000 },
  { id: "3000000-", min: 3_000_000, max: null },
];

export type ListFilters = {
  /** Chosen brands ("" = other brands); empty = every brand. */
  brands: string[];
  cat: string;
  sub: string;
  q: string;
  page: number;
  sort: SortKey;
  /** Price bounds in whole dinars, both included; null = open. */
  min: number | null;
  max: number | null;
  /** Leave out products marked unavailable. */
  stock: boolean;
  /** Spec filters (specs.ts): key → chosen values. A product passes when it has any chosen value. */
  specs: Record<string, string[]>;
};

export const DEFAULT_FILTERS: ListFilters = {
  brands: [],
  cat: "all",
  sub: "all",
  q: "",
  page: 1,
  sort: "default",
  min: null,
  max: null,
  stock: false,
  specs: {},
};

/** Every value each spec filter has somewhere in the catalogue (to drop unknown ones from addresses). */
const SPEC_VALUES = new WeakMap<SiteCatalog, Map<string, Set<string>>>();
function knownSpecValues(catalog: SiteCatalog): Map<string, Set<string>> {
  let out = SPEC_VALUES.get(catalog);
  if (out) return out;
  out = new Map();
  for (const p of catalog.products) {
    for (const [k, vs] of Object.entries(productSpecs(p))) {
      let set = out.get(k);
      if (!set) out.set(k, (set = new Set()));
      for (const v of vs) set.add(v);
    }
  }
  SPEC_VALUES.set(catalog, out);
  return out;
}

function readPrice(v: string | null): number | null {
  if (!v) return null;
  const n = Math.floor(Number(v.replace(/[,\s]/g, "")));
  return Number.isFinite(n) && n > 0 ? n : null;
}

/** Read the filters from a query string, dropping anything the catalogue does not have. */
export function readFilters(catalog: SiteCatalog, params: URLSearchParams): ListFilters {
  const brands: string[] = [];
  for (const raw of params.getAll("brand").flatMap((v) => v.split(","))) {
    const b = raw.trim();
    if (!b) continue;
    const found =
      b.toLowerCase() === OTHER_BRAND
        ? catalog.brands.includes("")
          ? ""
          : null
        : (catalog.brands.find((x) => x && x.toLowerCase() === b.toLowerCase()) ?? null);
    if (found !== null && !brands.includes(found)) brands.push(found);
  }
  const rawCat = params.get("cat") ?? "";
  const cat = catalog.catById.has(rawCat) ? rawCat : "all";
  const rawSub = params.get("sub") ?? "";
  const subRow = catalog.subById.get(rawSub);
  const sub = subRow && (cat === "all" || subRow.cat === cat) ? rawSub : "all";
  const page = Math.max(1, Math.floor(Number(params.get("page")) || 1));
  const rawSort = params.get("sort") ?? "";
  const sort = SORT_KEYS.includes(rawSort as SortKey) ? (rawSort as SortKey) : "default";
  let min = readPrice(params.get("min"));
  let max = readPrice(params.get("max"));
  /* Older addresses: ?price=100000-500000. */
  const range = PRICE_RANGES.find((r) => r.id === params.get("price"));
  if (range && min === null && max === null) {
    min = range.min > 0 ? range.min : null;
    max = range.max === null ? null : range.max - 1;
  }
  if (min !== null && max !== null && min > max) [min, max] = [max, min];
  const specs: Record<string, string[]> = {};
  const wanted = SPEC_DEFS.filter((d) => params.has(d.key));
  if (wanted.length) {
    const known = knownSpecValues(catalog);
    for (const d of wanted) {
      const vals = [...new Set((params.get(d.key) ?? "").split(",").map((v) => v.trim().toLowerCase()))].filter(
        (v) => v && known.get(d.key)?.has(v),
      );
      if (vals.length) specs[d.key] = vals;
    }
  }
  return {
    brands,
    cat: sub !== "all" && subRow ? subRow.cat : cat,
    sub,
    q: params.get("q") ?? "",
    page,
    sort,
    min,
    max,
    stock: params.get("stock") === "1",
    specs,
  };
}

/**
 * Query string for a set of filters (defaults left out), e.g. "?brand=Hikvision&cat=cctv".
 * `brand` is a shorthand for one brand (links from menus and product pages).
 */
export function filtersQuery(f: Partial<ListFilters> & { brand?: string }): string {
  const p = new URLSearchParams();
  const brands = f.brands ?? (f.brand !== undefined && f.brand !== "all" ? [f.brand] : []);
  if (brands.length) p.set("brand", brands.map((b) => (b === "" ? OTHER_BRAND : b)).join(","));
  if (f.cat && f.cat !== "all") p.set("cat", f.cat);
  if (f.sub && f.sub !== "all") p.set("sub", f.sub);
  if (f.q && f.q.trim()) p.set("q", f.q.trim());
  if (f.sort && f.sort !== "default") p.set("sort", f.sort);
  if (f.min) p.set("min", String(f.min));
  if (f.max) p.set("max", String(f.max));
  if (f.stock) p.set("stock", "1");
  for (const d of SPEC_DEFS) {
    const vals = f.specs?.[d.key];
    if (vals?.length) p.set(d.key, vals.join(","));
  }
  if (f.page && f.page > 1) p.set("page", String(f.page));
  const s = p.toString().replace(/%2C/gi, ",");
  return s ? `?${s}` : "";
}

/** How many filters narrow the list (the phone's "Filters (3)" button). */
export function countFilters(f: ListFilters): number {
  return (
    f.brands.length +
    (f.cat !== "all" ? 1 : 0) +
    (f.sub !== "all" ? 1 : 0) +
    (f.min !== null || f.max !== null ? 1 : 0) +
    (f.stock ? 1 : 0) +
    Object.values(f.specs).reduce((n, v) => n + v.length, 0)
  );
}

export const PAGE_SIZE = 20;
/**
 * Most products in one row while the list is grouped by section or type: a row
 * holds five on a phone or a laptop, and one more for every 280 px of a wider
 * screen, up to this (ProductsListPage › rowSizeFor).
 */
export const SECTION_SIZE = 10;

export type FacetCount = { id: string; n: number };
export type SpecFacet = { key: string; values: FacetCount[]; chosen: string[] };

export type ListView = {
  /** Section in effect: the chosen one, or the only one the other filters leave. */
  cat: string;
  /** What the page lists, in order. */
  list: SiteProduct[];
  /** Sections with how many products each would show (the other filters applied). */
  cats: FacetCount[];
  /** Types of the section in effect, with counts. */
  subs: FacetCount[];
  /** Brands with counts (the other filters applied), most products first. */
  brands: FacetCount[];
  /** Cheapest and dearest product the other filters leave (for the price boxes). */
  priceSpan: { min: number; max: number } | null;
  /** Products in each quick price range (the other filters applied). */
  priceRanges: FacetCount[];
  /** Products the availability switch would hide. */
  unavailable: number;
  /** Spec filters worth showing for what is on screen, with counts. */
  specs: SpecFacet[];
  /** The search, as it was read (null without one). */
  search: SearchResult | null;
  /** Rows per section or type (nothing chosen, searched, sorted or narrowed) instead of one paged grid. */
  sectioned: boolean;
  pages: number;
  page: number;
};

/** A spec filter is offered when at least this share of the products on screen has a value for it. */
const SPEC_COVERAGE = 0.25;

type Facet = "brand" | "cat" | "sub" | "price" | "stock" | `spec:${string}`;

export function buildListView(catalog: SiteCatalog, f: ListFilters): ListView {
  const search = f.q.trim() ? runSearch(catalog, f.q) : null;
  const pool = search ? search.products : catalog.products;
  const brandSet = new Set(f.brands);
  const chosenSpecs = Object.entries(f.specs).filter(([, v]) => v.length);

  const brandCount = new Map<string, number>();
  const catCount = new Map<string, number>();
  const subCount = new Map<string, number>();
  const rangeCount = new Map<string, number>();
  const specCount = new Map<string, Map<string, number>>();
  /** Products each spec filter is counted over, and how many of them have a value for it. */
  const specSeen = new Map<string, { of: number; tagged: number }>();
  let unavailable = 0;
  let lo = Number.POSITIVE_INFINITY;
  let hi = 0;
  const list: SiteProduct[] = [];
  const bump = (m: Map<string, number>, k: string) => m.set(k, (m.get(k) ?? 0) + 1);

  /* Products the spec filters are counted over, read once the list is known (see below). */
  const specPool: { p: SiteProduct; only: string | null }[] = [];
  const listSubs = new Map<string, number>();
  const countSpecs = (p: SiteProduct, only: string | null, defs: readonly SpecDef[]) => {
    const specs = productSpecs(p);
    for (const d of defs) {
      if (only ? d.key !== only : !d.subs.includes(p.sub)) continue;
      const seen = specSeen.get(d.key) ?? { of: 0, tagged: 0 };
      seen.of++;
      const vals = specs[d.key];
      if (vals) {
        seen.tagged++;
        let m = specCount.get(d.key);
        if (!m) specCount.set(d.key, (m = new Map()));
        for (const v of vals) bump(m, v);
      }
      specSeen.set(d.key, seen);
    }
  };

  for (const p of pool) {
    let fails = 0;
    let failed: Facet | null = null;
    const fail = (x: Facet) => {
      fails++;
      failed = x;
    };
    if (brandSet.size && !brandSet.has(p.brand)) fail("brand");
    if (f.cat !== "all" && p.cat !== f.cat) fail("cat");
    else if (f.sub !== "all" && p.sub !== f.sub) fail("sub");
    if ((f.min !== null && p.price < f.min) || (f.max !== null && p.price > f.max)) fail("price");
    if (f.stock && p.flag === "out") fail("stock");
    if (fails < 2 && chosenSpecs.length) {
      const specs = productSpecs(p);
      for (const [k, vals] of chosenSpecs) {
        if (!specs[k]?.some((v) => vals.includes(v))) {
          fail(`spec:${k}`);
          if (fails > 1) break;
        }
      }
    }
    if (fails > 1) continue;
    const only = failed as Facet | null;
    if (only === null || only === "brand") bump(brandCount, p.brand);
    if (only === null || only === "cat" || only === "sub") bump(catCount, p.cat);
    if (only === null || only === "sub") bump(subCount, p.sub);
    if (only === null || only === "price") {
      if (p.price < lo) lo = p.price;
      if (p.price > hi) hi = p.price;
      const r = PRICE_RANGES.find((x) => p.price >= x.min && (x.max === null || p.price < x.max));
      if (r) bump(rangeCount, r.id);
    }
    if ((only === null || only === "stock") && p.flag === "out") unavailable++;
    if (only === null) {
      list.push(p);
      bump(listSubs, p.sub);
      specPool.push({ p, only: null });
    } else if (only.startsWith("spec:")) specPool.push({ p, only: only.slice(5) });
  }

  /* Only spec filters that can reach the share below are read (all products at once never do). */
  const need = Math.max(3, Math.ceil(list.length * SPEC_COVERAGE));
  const candidates = SPEC_DEFS.filter(
    (d) => (f.specs[d.key]?.length ?? 0) > 0 || d.subs.reduce((n, s) => n + (listSubs.get(s) ?? 0), 0) >= need,
  );
  if (candidates.length) {
    const keys = new Set(candidates.map((d) => d.key));
    for (const { p, only } of specPool) {
      if (only === null || keys.has(only)) countSpecs(p, only, candidates);
    }
  }

  /* With every product of one section left, that section is the one in effect (its types show). */
  const liveCats = catalog.cats.filter((c) => (catCount.get(c.id) ?? 0) > 0);
  const cat = f.cat !== "all" ? f.cat : liveCats.length === 1 ? liveCats[0].id : "all";

  const specs: SpecFacet[] = [];
  for (const d of SPEC_DEFS) {
    const chosen = f.specs[d.key] ?? [];
    const counts = specCount.get(d.key);
    const seen = specSeen.get(d.key);
    if (!chosen.length) {
      if (!counts || !seen || counts.size < 2) continue;
      if (seen.tagged < need) continue;
    }
    const ids = sortValues(d, [...new Set([...(counts?.keys() ?? []), ...chosen])]);
    specs.push({ key: d.key, chosen, values: ids.map((id) => ({ id, n: counts?.get(id) ?? 0 })) });
  }

  let sorted = list;
  if (f.sort === "price-asc") sorted = [...list].sort((a, b) => a.price - b.price);
  else if (f.sort === "price-desc") sorted = [...list].sort((a, b) => b.price - a.price);
  else if (f.sort === "new") sorted = [...list].sort((a, b) => Number(b.flag === "new") - Number(a.flag === "new"));

  /* Rows (a row per section, or per type inside a section) until the visitor narrows to one type, a brand, a search… */
  const sectioned =
    f.brands.length === 0 &&
    f.sub === "all" &&
    !search &&
    f.sort === "default" &&
    f.min === null &&
    f.max === null &&
    !f.stock &&
    chosenSpecs.length === 0;
  const pages = sectioned ? 1 : Math.max(1, Math.ceil(sorted.length / PAGE_SIZE));
  return {
    cat,
    list: sorted,
    cats: liveCats.map((c) => ({ id: c.id, n: catCount.get(c.id) ?? 0 })),
    subs: catalog.subs.filter((s) => s.cat === cat && (subCount.get(s.id) ?? 0) > 0).map((s) => ({ id: s.id, n: subCount.get(s.id) ?? 0 })),
    brands: [...brandCount.entries()].map(([id, n]) => ({ id, n })).sort((a, b) => b.n - a.n || Number(a.id === "") - Number(b.id === "")),
    priceSpan: hi > 0 ? { min: lo, max: hi } : null,
    priceRanges: PRICE_RANGES.map((r) => ({ id: r.id, n: rangeCount.get(r.id) ?? 0 })),
    unavailable,
    specs,
    search,
    sectioned,
    pages,
    page: Math.min(f.page, pages),
  };
}

export type SearchHits = {
  /** Best matches first, at most `limit`. */
  products: SiteProduct[];
  /** How many products match in all. */
  total: number;
  cats: SiteCat[];
  subs: SiteSub[];
  brands: string[];
  /** The search as it was read, when that differs from what was typed. */
  readAs: string | null;
  mode: SearchResult["mode"];
  marks: Set<string>;
};

/**
 * Instant search (the header's search panel): the best few products, and the
 * brands, sections and types whose names answer the search.
 */
export function searchCatalog(catalog: SiteCatalog, q: string, limit = 6): SearchHits {
  const res = runSearch(catalog, q);
  if (!res.terms.length) {
    return { products: [], total: 0, cats: [], subs: [], brands: [], readAs: null, mode: "none", marks: new Set() };
  }
  const label = (text: string) => labelMatches(catalog, res, text);
  return {
    products: res.products.slice(0, limit),
    total: res.products.length,
    cats: catalog.cats.filter((c) => label(`${c.ar} ${c.en}`)).slice(0, 4),
    subs: catalog.subs.filter((s) => label(`${s.ar} ${s.en}`)).slice(0, 4),
    brands: catalog.brands.filter((b) => b && label(b)).slice(0, 6),
    readAs: res.readAs,
    mode: res.mode,
    marks: res.marks,
  };
}

/** Up to five similar products: same type and brand first, then the same type from other brands. */
export function relatedProducts(catalog: SiteCatalog, p: SiteProduct, max = 5): SiteProduct[] {
  const same = catalog.products.filter((x) => x.sub === p.sub && x.brand === p.brand && x.id !== p.id).slice(0, max);
  if (same.length >= max) return same;
  const others = catalog.products.filter((x) => x.sub === p.sub && x.brand !== p.brand).slice(0, max - same.length);
  return same.concat(others);
}
