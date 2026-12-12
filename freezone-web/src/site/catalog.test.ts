import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import en from "@/messages/en.json";
import ar from "@/messages/ar.json";
import raw from "./data/catalog.json";
import {
  buildListView,
  DEFAULT_FILTERS,
  featureChunk,
  filtersQuery,
  formatMoney,
  normalizeProductId,
  PAGE_SIZE,
  PRICE_RANGES,
  prepareCatalog,
  readFilters,
  relatedProducts,
  searchCatalog,
  searchKey,
  type SiteCatalog,
} from "./catalog";
import { readPriceInput } from "./FilterPanel";
import { dropWord, pageWindow } from "./ProductsListPage";
import { editDistance, fold, normText, runSearch, swapLayout } from "./search";
import { productSpecs, SPEC_DEFS } from "./specs";

const catalog: SiteCatalog = prepareCatalog(raw as unknown as Parameters<typeof prepareCatalog>[0]);

/** All spec-line files of a language merged, as the product pages read them a file at a time. */
function readFeatures(locale: "ar" | "en"): Record<string, string[]> {
  const dir = path.resolve(__dirname, "data", "features", locale);
  return Object.assign({}, ...readdirSync(dir).map((f) => JSON.parse(readFileSync(path.join(dir, f), "utf8"))));
}
const featuresAr = readFeatures("ar");
const featuresEn = readFeatures("en");
const root = path.resolve(__dirname, "..", "..");
const filters = (q: string) => readFilters(catalog, new URLSearchParams(q));

describe("storefront catalogue data", () => {
  it("has ids FZ-001… with no gaps or repeats", () => {
    const ids = catalog.products.map((p) => p.id).sort((a, b) => Number(a.slice(3)) - Number(b.slice(3)));
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toEqual(ids.map((_, i) => `FZ-${String(i + 1).padStart(3, "0")}`));
  });

  it("gives every product a section, a type, both names, a whole-dinar price and both pictures", () => {
    for (const p of catalog.products) {
      expect(catalog.catById.has(p.cat), `${p.id} section`).toBe(true);
      expect(catalog.subById.get(p.sub)?.cat, `${p.id} type`).toBe(p.cat);
      expect(catalog.brands.includes(p.brand), `${p.id} brand`).toBe(true);
      expect(p.nameAr && p.nameEn && p.kindAr && p.kindEn, `${p.id} names`).toBeTruthy();
      expect(Number.isInteger(p.price) && p.price > 0, `${p.id} price`).toBe(true);
      expect(existsSync(path.join(root, "public", "catalog", `${p.id}.webp`)), `${p.id} picture`).toBe(true);
      expect(existsSync(path.join(root, "public", "catalog", "s", `${p.id}.webp`)), `${p.id} small picture`).toBe(true);
      for (let n = 2; n <= (p.pics ?? 1); n++) {
        expect(existsSync(path.join(root, "public", "catalog", `${p.id}-${n}.webp`)), `${p.id} picture ${n}`).toBe(true);
      }
    }
  });

  it("carries selling prices only", () => {
    const text = readFileSync(path.join(root, "src", "site", "data", "catalog.json"), "utf8");
    for (const banned of ['"cost"', '"basis"', '"markup"', '"low"', '"high"']) expect(text).not.toContain(banned);
  });

  it("has specification lines for every product in both languages, in the file its number points to", () => {
    for (const p of catalog.products) {
      expect(featuresAr[p.id]?.length, `${p.id} ar`).toBeGreaterThan(0);
      expect(featuresEn[p.id]?.length, `${p.id} en`).toBeGreaterThan(0);
      const file = path.resolve(__dirname, "data", "features", "en", `${featureChunk(p.id)}.json`);
      expect(JSON.parse(readFileSync(file, "utf8"))[p.id], `${p.id} file`).toBeTruthy();
    }
  });

  it("matches the product edge function's last id", () => {
    const edge = readFileSync(path.join(root, "netlify", "edge-functions", "seo-product-404.ts"), "utf8");
    expect(Number(/const LAST_PRODUCT = (\d+);/.exec(edge)?.[1])).toBe(catalog.products.length);
  });
});

describe("product list filters", () => {
  it("groups by brand until a brand or a search is chosen", () => {
    const view = buildListView(catalog, DEFAULT_FILTERS);
    expect(view.sectioned).toBe(true);
    expect(view.list.length).toBe(catalog.products.length);
    expect(buildListView(catalog, filters("brand=Hikvision")).sectioned).toBe(false);
    expect(buildListView(catalog, filters("q=camera")).sectioned).toBe(false);
  });

  it("narrows by brand, section and type, and pages the result", () => {
    const brand = buildListView(catalog, filters("brand=hikvision"));
    expect(brand.list.length).toBeGreaterThan(0);
    expect(brand.list.every((p) => p.brand === "Hikvision")).toBe(true);
    expect(brand.pages).toBe(Math.ceil(brand.list.length / PAGE_SIZE));

    const typed = buildListView(catalog, filters("cat=net&sub=router"));
    expect(typed.list.length).toBeGreaterThan(0);
    expect(typed.list.every((p) => p.sub === "router")).toBe(true);
  });

  it("picks the section itself when a brand has only one", () => {
    const single = catalog.brands.find(
      (b) => b && new Set(catalog.products.filter((p) => p.brand === b).map((p) => p.cat)).size === 1,
    );
    expect(single).toBeTruthy();
    const view = buildListView(catalog, filters(`brand=${encodeURIComponent(single!)}`));
    expect(view.cat).not.toBe("all");
  });

  it("searches Arabic and English names and models", () => {
    const p = catalog.products.find((x) => x.model.length > 5)!;
    expect(buildListView(catalog, filters(`q=${encodeURIComponent(p.model.toLowerCase())}`)).list).toContain(p);
    expect(buildListView(catalog, filters("q=كاميرا")).list.length).toBeGreaterThan(0);
    expect(buildListView(catalog, filters("q=zzzz-no-such-product")).list.length).toBe(0);
  });

  it("ignores values the catalogue does not have and round-trips through the address bar", () => {
    expect(filters("brand=nope&cat=nope&sub=nope&page=-3")).toEqual(DEFAULT_FILTERS);
    const f = filters("brand=other&cat=cctv&q=x&page=2");
    expect(filters(filtersQuery(f).slice(1))).toEqual(f);
    expect(filtersQuery(DEFAULT_FILTERS)).toBe("");
  });

  it("sorts by price, puts new arrivals first, and keeps the catalogue order otherwise", () => {
    const up = buildListView(catalog, filters("cat=pc&sort=price-asc")).list;
    expect(up.length).toBeGreaterThan(1);
    expect(up.every((p, i) => i === 0 || up[i - 1].price <= p.price)).toBe(true);
    const down = buildListView(catalog, filters("cat=pc&sort=price-desc")).list;
    expect(down.every((p, i) => i === 0 || down[i - 1].price >= p.price)).toBe(true);
    const fresh = buildListView(catalog, filters("sort=new")).list;
    const firstOld = fresh.findIndex((p) => p.flag !== "new");
    expect(firstOld).toBeGreaterThan(0);
    expect(fresh.slice(firstOld).some((p) => p.flag === "new")).toBe(false);
    expect(buildListView(catalog, filters("sort=price-asc")).sectioned).toBe(false);
  });

  it("narrows by price range and by availability", () => {
    let seen = 0;
    for (const r of PRICE_RANGES) {
      const list = buildListView(catalog, filters(`price=${r.id}`)).list;
      expect(list.every((p) => p.price >= r.min && (r.max === null || p.price < r.max)), r.id).toBe(true);
      seen += list.length;
    }
    /** The ranges cover every product exactly once. */
    expect(seen).toBe(catalog.products.length);
    const available = buildListView(catalog, filters("stock=1")).list;
    expect(available.some((p) => p.flag === "out")).toBe(false);
    expect(available.length).toBe(catalog.products.filter((p) => p.flag !== "out").length);
    expect(filters("sort=nope&price=nope&stock=yes")).toEqual(DEFAULT_FILTERS);
  });

  it("matches every word of a search, in any order, and folds Arabic letter variants", () => {
    const p = catalog.products.find((x) => x.brand && x.model.length > 5)!;
    const q = `${p.model.toLowerCase()} ${p.brand.toLowerCase()}`;
    expect(buildListView(catalog, filters(`q=${encodeURIComponent(q)}`)).list).toContain(p);
    expect(searchKey("كاميرة إنذار ٤")).toBe(searchKey("كاميره انذار 4"));
    expect(buildListView(catalog, filters(`q=${encodeURIComponent("كاميره")}`)).list.length).toBe(
      buildListView(catalog, filters(`q=${encodeURIComponent("كاميرة")}`)).list.length,
    );
  });

  it("offers similar products of the same type, never the product itself", () => {
    const p = catalog.byId.get("FZ-001")!;
    const related = relatedProducts(catalog, p);
    expect(related.length).toBeLessThanOrEqual(5);
    expect(related.every((r) => r.sub === p.sub && r.id !== p.id)).toBe(true);
  });
});

describe("instant search", () => {
  it("returns nothing for an empty search", () => {
    const empty = searchCatalog(catalog, "  ");
    expect(empty.products).toEqual([]);
    expect(empty.total).toBe(0);
    expect(empty.cats.length + empty.subs.length + empty.brands.length).toBe(0);
  });

  it("shows how a misspelt or wrong-layout search was read", () => {
    expect(searchCatalog(catalog, "hikvisoin").readAs).toBe("hikvision");
    const layout = searchCatalog(catalog, "سشةسعىل");
    expect(layout.mode).toBe("layout");
    expect(layout.readAs).toBe("samsung");
    expect(layout.total).toBeGreaterThan(0);
  });

  it("puts an exact model first and reports the full count", () => {
    const p = catalog.products.find((x) => x.model.length > 6 && x.flag !== "out")!;
    const hits = searchCatalog(catalog, p.model, 6);
    expect(hits.products[0].model).toBe(p.model);
    expect(hits.products.length).toBeLessThanOrEqual(6);
    expect(hits.total).toBeGreaterThanOrEqual(hits.products.length);
  });

  it("suggests the brand and the section that match", () => {
    expect(searchCatalog(catalog, "hik").brands).toContain("Hikvision");
    expect(searchCatalog(catalog, "network").cats.map((c) => c.id)).toContain("net");
    expect(searchCatalog(catalog, "راوتر").subs.map((x) => x.id)).toContain("router");
  });
});

describe("forgiving search", () => {
  const ids = (q: string) => runSearch(catalog, q).products;
  const brandOf = (q: string) => new Set(ids(q).map((p) => p.brand));

  it("reads Arabic letter variants, Persian letters and Eastern digits as one", () => {
    expect(fold("كاميرة إنذار ٤")).toBe(fold("كاميره انذار 4"));
    expect(fold("گیمنگ")).toBe(fold("كيمنك"));
    expect(normText("1 تيرا")).toBe(normText("1TB"));
    expect(normText('27 انج')).toBe(normText('27"'));
    expect(normText("4 ميكا")).toBe("4mp");
  });

  it("finds a brand however it is misspelt or written in Arabic", () => {
    const hik = ids("hikvision").length;
    expect(hik).toBeGreaterThan(50);
    for (const q of ["hikvison", "hikvisoin", "هيكفيجن", "هيك فيجن", "HIKVISION"]) {
      expect(brandOf(q).has("Hikvision"), q).toBe(true);
    }
    for (const q of ["samsong", "سامسونج"]) expect(brandOf(q).has("Samsung"), q).toBe(true);
    for (const q of ["lenevo", "لينوفو"]) expect(brandOf(q).has("Lenovo"), q).toBe(true);
    for (const q of ["logitek", "لوجيتك"]) expect(brandOf(q).has("Logitech"), q).toBe(true);
  });

  it("finds the same products for a word in either language", () => {
    const laptops = (q: string) => ids(q).filter((p) => p.sub.startsWith("lap-")).length;
    expect(laptops("لابتوب")).toBeGreaterThan(100);
    expect(laptops("laptop")).toBeGreaterThan(100);
    expect(ids("ماوس").filter((p) => p.sub === "mouse").length).toBeGreaterThan(100);
    expect(ids("راوتر").filter((p) => p.sub === "router").length).toBeGreaterThan(20);
  });

  it("matches model codes with or without spaces and dashes, and joined units", () => {
    const p = catalog.products.find((x) => x.model === "DS-2CD1043G2-LIU")!;
    expect(p).toBeTruthy();
    for (const q of ["DS-2CD1043G2-LIU", "ds2cd1043g2", "ds 2cd1043", "2CD1043"]) expect(ids(q)[0], q).toBe(p);
    expect(ids("rtx4060").length).toBe(ids("rtx 4060").length);
    expect(ids("samsung ssd 1 تيرا").every((x) => x.brand === "Samsung")).toBe(true);
  });

  it("does not correct numbers, and keeps every word required", () => {
    const r4060 = ids("rtx 4060");
    expect(r4060.length).toBeGreaterThan(0);
    expect(ids("rtx 4070").some((x) => r4060.includes(x))).toBe(false);
    expect(ids("hikvision 4mp").every((x) => x.brand === "Hikvision")).toBe(true);
    expect(ids("zzzzqqq")).toEqual([]);
    expect(ids("fz-4597")[0]?.id).toBe("FZ-4597");
    expect(ids("FZ 4597")[0]?.id).toBe("FZ-4597");
  });

  it("offers the closest products when no product has every word, and says which word to drop", () => {
    const res = runSearch(catalog, "hikvision playstation");
    expect(res.mode).toBe("partial");
    expect(res.products.length).toBeGreaterThan(0);
    expect(res.missing.length).toBeGreaterThan(0);
    expect(dropWord("Hikvision PlayStation", "playstation")).toBe("Hikvision");
  });

  it("reads the other keyboard layout both ways", () => {
    expect(swapLayout("سشةسعىل")).toBe("samsung");
    expect(swapLayout("ؤشةثقش")).toBe("camera");
    expect(swapLayout("ghfj,f")).toBe("لابتوب");
  });

  it("counts a swapped pair of letters as one mistake", () => {
    expect(editDistance("cabel", "cable", 2)).toBe(1);
    expect(editDistance("4060", "4070", 2)).toBe(1);
  });
});

describe("spec filters and facet counts", () => {
  it("reads specs only where the name says them", () => {
    const cam = catalog.products.find((p) => p.model === "DS-2CD1043G2-LIU")!;
    expect(productSpecs(cam).res).toEqual(["4mp"]);
    for (const p of catalog.products) {
      for (const k of Object.keys(productSpecs(p))) {
        expect(SPEC_DEFS.find((d) => d.key === k)?.subs.includes(p.sub), `${p.id} ${k}`).toBe(true);
      }
    }
  });

  it("narrows by several brands, a price span and spec values, and round-trips them", () => {
    const f = filters("brand=Hikvision,Dahua&cat=cctv&min=50000&max=200000&res=4mp,8mp&stock=1");
    expect(f.brands).toEqual(["Hikvision", "Dahua"]);
    expect(f.specs.res).toEqual(["4mp", "8mp"]);
    expect(filters(filtersQuery(f).slice(1))).toEqual(f);
    const view = buildListView(catalog, f);
    expect(view.list.length).toBeGreaterThan(0);
    for (const p of view.list) {
      expect(["Hikvision", "Dahua"]).toContain(p.brand);
      expect(p.price >= 50000 && p.price <= 200000).toBe(true);
      expect(productSpecs(p).res?.some((v) => ["4mp", "8mp"].includes(v))).toBe(true);
    }
    expect(filters("res=99mp&nope=1").specs).toEqual({});
  });

  it("counts each option as if it were chosen with the other filters", () => {
    const f = filters("cat=cctv&brand=Hikvision");
    const view = buildListView(catalog, f);
    const dahua = view.brands.find((b) => b.id === "Dahua")!;
    expect(dahua.n).toBe(buildListView(catalog, filters("cat=cctv&brand=Dahua")).list.length);
    const hik = view.brands.find((b) => b.id === "Hikvision")!;
    expect(hik.n).toBe(view.list.length);
    const cams = buildListView(catalog, filters("cat=cctv&sub=cam-ip"));
    expect(cams.specs.map((s) => s.key)).toContain("res");
    expect(buildListView(catalog, DEFAULT_FILTERS).specs).toEqual([]);
  });

  it("reads prices as people type them", () => {
    expect(readPriceInput("250")).toBe(250000);
    expect(readPriceInput("250k")).toBe(250000);
    expect(readPriceInput("250 الف")).toBe(250000);
    expect(readPriceInput("1.5m")).toBe(1500000);
    expect(readPriceInput("١٬٥٠٠٬٠٠٠")).toBe(1500000);
    expect(readPriceInput("abc")).toBeNull();
  });
});

describe("pager", () => {
  it("lists every page when there are few", () => {
    expect(pageWindow(2, 5)).toEqual([1, 2, 3, 4, 5]);
  });

  it("keeps the ends and the neighbours when there are many (0 = gap)", () => {
    expect(pageWindow(1, 30)).toEqual([1, 2, 3, 4, 0, 30]);
    expect(pageWindow(15, 30)).toEqual([1, 0, 14, 15, 16, 0, 30]);
    expect(pageWindow(30, 30)).toEqual([1, 0, 27, 28, 29, 30]);
  });
});

describe("helpers", () => {
  it("formats money with thousands separators", () => {
    expect(formatMoney(1540000)).toBe("1,540,000");
    expect(formatMoney(950)).toBe("950");
  });

  it("forgives the case of a product id and nothing else", () => {
    expect(normalizeProductId("fz-012")).toBe("FZ-012");
    expect(catalog.byId.has(normalizeProductId("fz-586"))).toBe(true);
    expect(catalog.byId.has(normalizeProductId("fz-12"))).toBe(false);
  });
});

describe("storefront strings", () => {
  it("exist in both languages with the same keys and no empty values", () => {
    const a: Record<string, string> = ar.Site;
    const e: Record<string, string> = en.Site;
    expect(Object.keys(a).sort()).toEqual(Object.keys(e).sort());
    for (const v of [...Object.values(a), ...Object.values(e)]) expect(v.trim()).not.toBe("");
  });

  it("carry the same placeholders in both languages", () => {
    const holes = (v: string) => (v.match(/\{\{\w+\}\}/g) ?? []).sort().join(",");
    for (const [ns, a, e] of [
      ["Site", ar.Site, en.Site],
      ["HomeV2", ar.HomeV2, en.HomeV2],
      ["Showcase", ar.Showcase, en.Showcase],
    ] as const) {
      const arabic: Record<string, string> = a;
      const english: Record<string, string> = e;
      expect(Object.keys(arabic).sort(), ns).toEqual(Object.keys(english).sort());
      /** Plural forms (key_one) may drop the number in one language. */
      for (const k of Object.keys(arabic)) if (!/_one$/.test(k)) expect(holes(arabic[k]), `${ns}.${k}`).toBe(holes(english[k]));
    }
  });
});
