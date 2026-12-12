import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { Link as RouterLink, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { useLocale, useTranslations } from "@/i18n/hooks";
import { Seo } from "@/components/seo/Seo";
import {
  buildListView,
  countFilters,
  filtersQuery,
  labelOf,
  PAGE_SIZE,
  readFilters,
  SECTION_SIZE,
  SORT_KEYS,
  useCatalog,
  type ListFilters,
  type SiteCatalog,
  type SortKey,
} from "./catalog";
import { ActiveFilters, FilterPanel, KEEP_SCROLL, NO_FILTERS } from "./FilterPanel";
import { ChevronDownIcon, ChevronIcon, CloseIcon, FilterIcon, SearchIcon } from "./icons";
import { useOverlay } from "./overlay";
import { useSitePrefs } from "./prefs";
import { GhostCard, ProductCard } from "./ProductCard";
import { reveal, Words } from "./reveal";
import { normText, runSearch, tokens, warmSearch } from "./search";
import styles from "./site.module.css";

const SORT_LABEL: Record<SortKey, string> = {
  default: "sortDefault",
  "price-asc": "sortPriceAsc",
  "price-desc": "sortPriceDesc",
  new: "sortNew",
};

/** Page numbers to show: first, last, and the pages around the current one; 0 marks a gap. */
export function pageWindow(page: number, pages: number): number[] {
  if (pages <= 7) return Array.from({ length: pages }, (_, i) => i + 1);
  const keep = new Set([1, pages, page - 1, page, page + 1].filter((n) => n >= 1 && n <= pages));
  if (page <= 3) [2, 3, 4].forEach((n) => keep.add(n));
  if (page >= pages - 2) [pages - 3, pages - 2, pages - 1].forEach((n) => keep.add(n));
  const out: number[] = [];
  for (const n of [...keep].sort((a, b) => a - b)) {
    if (out.length && n - out[out.length - 1] > 1) out.push(0);
    out.push(n);
  }
  return out;
}

/** The search without one word (as compared): what "search without X" offers. */
export function dropWord(typed: string, word: string): string {
  const parts = typed.trim().split(/\s+/);
  const kept = parts.filter((w) => tokens(normText(w)).join(" ") !== word);
  return (kept.length < parts.length ? kept : parts.filter((w) => !normText(w).includes(word))).join(" ");
}

function ListSkeleton() {
  return (
    <div className={styles.grid} aria-hidden="true">
      {Array.from({ length: 10 }, (_, i) => (
        <GhostCard key={i} />
      ))}
    </div>
  );
}

function ProductList({ catalog }: { catalog: SiteCatalog }) {
  const t = useTranslations("Site");
  const locale = useLocale();
  const location = useLocation();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const base = `/${locale}/products`;
  const rowSize = useRowSize();

  useEffect(() => warmSearch(catalog), [catalog]);

  const urlFilters = useMemo(() => readFilters(catalog, params), [catalog, params]);

  /**
   * The search box is the source of truth while the visitor types; the address
   * bar follows a moment later (so the page can be shared or reloaded). The box
   * takes the address-bar value back only when that changed from outside — the
   * back button or a link — never from its own write.
   */
  const addSearch = useSitePrefs((st) => st.addSearch);
  const [typed, setTyped] = useState(urlFilters.q);
  const written = useRef(urlFilters.q);
  useEffect(() => {
    if (urlFilters.q !== written.current) {
      written.current = urlFilters.q;
      setTyped(urlFilters.q);
    }
  }, [urlFilters.q]);
  useEffect(() => {
    if (typed === written.current) return;
    const timer = window.setTimeout(() => {
      written.current = typed;
      navigate(`${base}${filtersQuery({ ...urlFilters, q: typed, page: 1 })}`, { replace: true, state: KEEP_SCROLL });
    }, 350);
    return () => window.clearTimeout(timer);
  }, [typed, urlFilters, base, navigate]);

  const filters: ListFilters = useMemo(
    () => (typed === urlFilters.q ? urlFilters : { ...urlFilters, q: typed, page: 1 }),
    [urlFilters, typed],
  );
  /* Typing stays instant; the list catches up a beat later on slow phones. */
  const shownFilters = useDeferredValue(filters);
  const view = useMemo(() => buildListView(catalog, shownFilters), [catalog, shownFilters]);
  /** Address with some filters changed: back to the first page unless a page is given. */
  const href = useCallback(
    (patch: Partial<ListFilters>) => `${base}${filtersQuery({ ...filters, page: 1, ...patch })}`,
    [base, filters],
  );
  const setSearch = (q: string) => {
    setTyped(q);
    written.current = q;
    navigate(`${base}${filtersQuery({ ...filters, q, page: 1 })}`, { replace: true, state: KEEP_SCROLL });
  };

  /** The header's search button lands here asking for the box. */
  const inputRef = useRef<HTMLInputElement>(null);
  const wantsSearch = Boolean((location.state as { focusSearch?: boolean } | null)?.focusSearch);
  useEffect(() => {
    if (!wantsSearch) return;
    inputRef.current?.focus();
    inputRef.current?.scrollIntoView({ block: "center" });
  }, [wantsSearch, location.key]);

  /* Phones: the filters open in a sheet from the bottom. */
  const [sheet, setSheet] = useState(false);
  const sheetRef = useRef<HTMLButtonElement>(null);
  const closeSheet = useCallback(() => setSheet(false), []);
  useOverlay(sheet, closeSheet, sheetRef);

  /** After a filter change, bring the top of the results back into view if it scrolled away. */
  const topRef = useRef<HTMLDivElement>(null);
  const stackRef = useRef<HTMLDivElement>(null);
  const filterKey = filtersQuery({ ...filters, q: "", page: 1 });
  const lastFilterKey = useRef<string | null>(null);
  useEffect(() => {
    const first = lastFilterKey.current === null;
    if (lastFilterKey.current === filterKey) return;
    lastFilterKey.current = filterKey;
    /** On phones the quick sections are one swipeable line: slide the chosen chip to its middle. */
    for (const chip of stackRef.current?.querySelectorAll<HTMLElement>('[role="group"] [aria-current="true"]') ?? []) {
      const row = chip.parentElement;
      if (!row || row.scrollWidth <= row.clientWidth) continue;
      const c = chip.getBoundingClientRect();
      const r = row.getBoundingClientRect();
      row.scrollBy({ left: c.left + c.width / 2 - (r.left + r.width / 2) });
    }
    if (first || sheet) return;
    const el = topRef.current;
    if (el && el.getBoundingClientRect().top < 0) el.scrollIntoView({ block: "start" });
  }, [filterKey, sheet]);

  const title =
    filters.brands.length === 1
      ? `${filters.brands[0] || t("otherBrands")} — ${t("products")}`
      : view.cat !== "all"
        ? `${labelOf(catalog.catById.get(view.cat), locale)} — ${t("products")}`
        : t("seoProductsTitle");

  const narrowed = countFilters(filters);
  const clearSearch = () => setSearch("");
  const clearAll = () => {
    written.current = "";
    setTyped("");
    navigate(base, { state: KEEP_SCROLL });
  };

  const shown = view.sectioned ? [] : view.list.slice((view.page - 1) * PAGE_SIZE, view.page * PAGE_SIZE);
  /* Unfiltered, the list shows a row per section of the store; inside a section, a row per type. */
  const sections = !view.sectioned
    ? []
    : filters.cat === "all"
      ? catalog.cats.flatMap((c) => {
          const mine = view.list.filter((p) => p.cat === c.id);
          return mine.length ? [{ key: c.id, label: labelOf(c, locale), to: { cat: c.id }, n: mine.length, items: mine.slice(0, rowSize) }] : [];
        })
      : catalog.subs.flatMap((sub) => {
          const mine = sub.cat === filters.cat ? view.list.filter((p) => p.sub === sub.id) : [];
          return mine.length
            ? [{ key: sub.id, label: labelOf(sub, locale), to: { cat: filters.cat, sub: sub.id }, n: mine.length, items: mine.slice(0, rowSize) }]
            : [];
        });

  const search = view.search;
  const q = shownFilters.q.trim();
  /* With filters on and nothing left, how many the search alone finds. */
  const withoutFilters = view.list.length === 0 && q && narrowed > 0 ? runSearch(catalog, q).products.length : 0;
  /* Quick sections on phones: the sections, or the chosen section's types. */
  const quick = filters.cat === "all" ? view.cats.map((c) => ({ id: c.id, n: c.n, cat: true })) : view.subs.map((s) => ({ id: s.id, n: s.n, cat: false }));

  const panel = <FilterPanel catalog={catalog} filters={filters} view={view} href={href} />;

  return (
    <section className={styles.page}>
      {/* One indexable address for the whole list: filtered views point back at it. */}
      <Seo title={title} description={t("seoProductsDesc")} canonicalPath={base} />
      <div ref={stackRef} className={`${styles.wrap} ${styles.pageStack}`}>
        <nav className={styles.crumbs} aria-label={t("breadcrumb")} {...reveal(0, "side")}>
          <RouterLink to={`/${locale}`}>{t("home")}</RouterLink>
          <span aria-hidden="true">/</span>
          <span className={styles.crumbNow} aria-current="page">
            {t("products")}
          </span>
        </nav>

        <div className={styles.listHead}>
          <div className={styles.listTitleBox}>
            <h1 className={styles.h1}>
              <Words text={t("products")} />
            </h1>
            <span className={styles.count} aria-live="polite">
              {q ? t("resultsFor", { count: view.list.length, q }) : t("itemsCount", { count: view.list.length })}
            </span>
          </div>
          <label className={`${styles.searchBox} ${styles.listSearch}`}>
            <SearchIcon size={20} />
            <input
              ref={inputRef}
              type="search"
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  addSearch(typed);
                  inputRef.current?.blur();
                }
              }}
              placeholder={t("searchHintLong")}
              aria-label={t("searchAria")}
              className={styles.searchInput}
              enterKeyHint="search"
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
            />
            {typed ? (
              <button
                type="button"
                className={styles.searchClear}
                aria-label={t("searchClear")}
                onClick={() => {
                  clearSearch();
                  inputRef.current?.focus();
                }}
              >
                <CloseIcon size={16} />
              </button>
            ) : null}
          </label>
        </div>

        {search && (search.mode === "fixed" || search.mode === "layout") && search.readAs ? (
          <div className={styles.notice} role="status">
            <span>{search.mode === "layout" ? t("noticeLayout", { q: search.readAs }) : t("noticeFixed", { q: search.readAs })}</span>
            <button type="button" className={styles.noticeBtn} onClick={() => setSearch(search.readAs ?? "")}>
              {t("noticeUse", { q: search.readAs })}
            </button>
          </div>
        ) : null}
        {search && search.mode === "partial" ? (
          <div className={styles.notice} role="status">
            <span>{t("noticePartial")}</span>
            {search.missing.map((w) => (
              <button key={w} type="button" className={styles.noticeBtn} onClick={() => setSearch(dropWord(typed, w))}>
                {t("noticeDrop", { w })}
              </button>
            ))}
          </div>
        ) : null}

        <div className={styles.listLayout}>
          <aside className={styles.filterSide} aria-label={t("filtersTitle")}>
            <div className={styles.filterSideHead}>
              <h2 className={styles.filterSideTitle}>{t("filtersTitle")}</h2>
              {narrowed > 0 ? (
                <RouterLink to={href(NO_FILTERS)} replace state={KEEP_SCROLL} className={styles.activeClear}>
                  {t("clearFilters")}
                </RouterLink>
              ) : null}
            </div>
            {panel}
          </aside>

          <div ref={topRef} className={styles.listMain}>
            <div className={styles.listBar}>
              <button type="button" className={styles.filterBtn} onClick={() => setSheet(true)} aria-haspopup="dialog">
                <FilterIcon size={18} />
                <span>{t("filtersTitle")}</span>
                {narrowed > 0 ? (
                  <span className={styles.fBadge} dir="ltr">
                    {narrowed}
                  </span>
                ) : null}
              </button>
              <ActiveFilters catalog={catalog} filters={filters} view={view} href={href} />
              <label className={`${styles.selectPill} ${styles.sortPill}`}>
                <span className={styles.selectLabel}>{t("sortLabel")}</span>
                <select
                  className={styles.select}
                  value={filters.sort}
                  onChange={(e) => navigate(href({ sort: e.target.value as SortKey }), { replace: true, state: KEEP_SCROLL })}
                >
                  {SORT_KEYS.map((k) => (
                    <option key={k} value={k}>
                      {k === "default" && q ? t("sortBest") : t(SORT_LABEL[k])}
                    </option>
                  ))}
                </select>
                <ChevronDownIcon />
              </label>
            </div>

            {quick.length > 1 ? (
              <div role="group" aria-label={filters.cat === "all" ? t("filterCat") : t("filterSub")} className={`${styles.chipRow} ${styles.phoneOnly}`}>
                {filters.cat !== "all" ? (
                  <RouterLink
                    to={href({ sub: "all" })}
                    replace
                    state={KEEP_SCROLL}
                    aria-current={filters.sub === "all" ? "true" : undefined}
                    className={`${styles.chip} ${styles.chipSub} ${filters.sub === "all" ? styles.chipSubOn : ""}`}
                  >
                    <span>{t("allTypes")}</span>
                  </RouterLink>
                ) : null}
                {quick.map((x) => {
                  const on = x.cat ? false : filters.sub === x.id;
                  return (
                    <RouterLink
                      key={x.id}
                      to={x.cat ? href({ cat: x.id, sub: "all" }) : href({ sub: x.id })}
                      replace
                      state={KEEP_SCROLL}
                      aria-current={on ? "true" : undefined}
                      className={`${styles.chip} ${x.cat ? styles.chipCat : styles.chipSub} ${on ? styles.chipSubOn : ""}`}
                    >
                      <span>{labelOf(x.cat ? catalog.catById.get(x.id) : catalog.subById.get(x.id), locale)}</span>
                      <span className={styles.chipNum} dir="ltr">
                        {x.n}
                      </span>
                    </RouterLink>
                  );
                })}
              </div>
            ) : null}

            {view.sectioned && sections.length > 0 ? (
              <div className={styles.sections}>
                {sections.map((s) => (
                  <section key={s.key} className={styles.brandSection}>
                    <div className={styles.brandHead} {...reveal(0, "side")}>
                      <h2 className={styles.h2}>
                        <span>{s.label}</span>
                        <span className={styles.h2Count}>{t("itemsCount", { count: s.n })}</span>
                      </h2>
                      <RouterLink to={href(s.to)} state={KEEP_SCROLL} className={styles.pillBtn} aria-label={t("viewAllOf", { name: s.label })}>
                        <span>{t("viewAll")}</span>
                        <ChevronIcon size={18} className={styles.flipLtr} />
                      </RouterLink>
                    </div>
                    <div className={styles.grid} style={rowSize > 5 ? { gridTemplateColumns: `repeat(${rowSize}, minmax(0, 1fr))` } : undefined}>
                      {s.items.map((p, i) => (
                        <ProductCard key={p.id} product={p} catalog={catalog} index={i} />
                      ))}
                    </div>
                  </section>
                ))}
              </div>
            ) : null}

            {!view.sectioned && shown.length > 0 ? (
              <div className={styles.grid}>
                {shown.map((p, i) => (
                  <ProductCard key={p.id} product={p} catalog={catalog} index={i} />
                ))}
              </div>
            ) : null}

            {view.list.length === 0 ? (
              <div className={styles.empty}>
                <span className={styles.emptyTitle}>{q ? t("searchNone", { q }) : t("emptyTitle")}</span>
                {withoutFilters > 0 ? (
                  <>
                    <span className={styles.emptyText}>{t("emptyFiltered", { count: withoutFilters, q })}</span>
                    <RouterLink to={`${base}${filtersQuery({ q })}`} replace state={KEEP_SCROLL} className={styles.darkBtn}>
                      {t("emptyKeepSearch")}
                    </RouterLink>
                  </>
                ) : (
                  <>
                    <span className={styles.emptyText}>{q ? t("emptyTips") : t("emptyText")}</span>
                    {q ? (
                      <div className={styles.emptyChips}>
                        {catalog.cats.map((c) => (
                          <RouterLink key={c.id} to={`${base}${filtersQuery({ cat: c.id })}`} className={`${styles.chip} ${styles.chipCat}`} onClick={clearSearch}>
                            {labelOf(c, locale)}
                          </RouterLink>
                        ))}
                      </div>
                    ) : null}
                    <button type="button" className={styles.darkBtn} onClick={clearAll}>
                      {t("showAll")}
                    </button>
                  </>
                )}
              </div>
            ) : null}

            {view.pages > 1 ? (
              <nav className={styles.pager} aria-label={t("pagesNav")} {...reveal(0, "pop")}>
                <RouterLink
                  to={href({ page: Math.max(1, view.page - 1) })}
                  aria-label={t("prevPage")}
                  aria-disabled={view.page <= 1}
                  tabIndex={view.page <= 1 ? -1 : undefined}
                  className={`${styles.pagerArrow} ${view.page <= 1 ? styles.pagerArrowOff : ""}`}
                >
                  <ChevronIcon className={styles.flipRtl} />
                </RouterLink>
                {pageWindow(view.page, view.pages).map((n, i) =>
                  n === 0 ? (
                    <span key={`gap-${i}`} className={styles.pagerGap} aria-hidden="true">
                      …
                    </span>
                  ) : (
                    <RouterLink
                      key={n}
                      to={href({ page: n })}
                      aria-label={t("pageN", { n })}
                      aria-current={n === view.page ? "page" : undefined}
                      className={`${styles.pagerNum} ${n === view.page ? styles.pagerNumOn : ""}`}
                    >
                      <span dir="ltr">{n}</span>
                    </RouterLink>
                  ),
                )}
                <RouterLink
                  to={href({ page: Math.min(view.pages, view.page + 1) })}
                  aria-label={t("nextPage")}
                  aria-disabled={view.page >= view.pages}
                  tabIndex={view.page >= view.pages ? -1 : undefined}
                  className={`${styles.pagerArrow} ${view.page >= view.pages ? styles.pagerArrowOff : ""}`}
                >
                  <ChevronIcon className={styles.flipLtr} />
                </RouterLink>
              </nav>
            ) : null}
          </div>
        </div>
      </div>

      {sheet ? (
        <div className={styles.sheetLayer}>
          <button type="button" className={styles.cartScrim} aria-label={t("filtersClose")} tabIndex={-1} onClick={closeSheet} />
          <div className={styles.sheet} role="dialog" aria-modal="true" aria-label={t("filtersTitle")}>
            <div className={styles.cartHead}>
              <h2 className={styles.cartTitle}>{t("filtersTitle")}</h2>
              <button ref={sheetRef} type="button" className={styles.iconBtn} aria-label={t("filtersClose")} onClick={closeSheet}>
                <CloseIcon />
              </button>
            </div>
            <div className={styles.sheetBody}>{panel}</div>
            <div className={styles.sheetFoot}>
              {narrowed > 0 ? (
                <RouterLink to={href(NO_FILTERS)} replace state={KEEP_SCROLL} className={styles.pillBtn}>
                  {t("clearFilters")}
                </RouterLink>
              ) : null}
              <button type="button" className={`${styles.darkBtn} ${styles.sheetShow}`} onClick={closeSheet}>
                {t("filtersShow", { count: view.list.length })}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}

/**
 * How many cards a grouped row holds: five up to a 1500 px results column, then
 * one more per 280 px (up to SECTION_SIZE). From 1000 px the filters take about
 * 300 px beside the results.
 */
function rowSizeFor(width: number): number {
  const column = width >= 1000 ? width - 300 : width;
  return column < 1500 ? 5 : Math.min(SECTION_SIZE, 6 + Math.floor((column - 1500) / 280));
}

function useRowSize(): number {
  const [n, setN] = useState(() => (typeof window === "undefined" ? 5 : rowSizeFor(window.innerWidth)));
  useEffect(() => {
    const on = () => setN(rowSizeFor(window.innerWidth));
    window.addEventListener("resize", on);
    return () => window.removeEventListener("resize", on);
  }, []);
  return n;
}

export default function ProductsListPage() {
  const t = useTranslations("Site");
  const locale = useLocale();
  const { data: catalog } = useCatalog();

  if (!catalog) {
    return (
      <section className={styles.page}>
        <Seo title={t("seoProductsTitle")} description={t("seoProductsDesc")} canonicalPath={`/${locale}/products`} />
        <div className={`${styles.wrap} ${styles.pageStack}`}>
          <h1 className={styles.h1}>{t("products")}</h1>
          <ListSkeleton />
        </div>
      </section>
    );
  }
  return <ProductList catalog={catalog} />;
}
