import { useId, useMemo, useState, type FormEvent, type ReactNode } from "react";
import { Link as RouterLink, useNavigate } from "react-router-dom";
import { useLocale, useTranslations } from "@/i18n/hooks";
import {
  formatMoney,
  labelOf,
  OTHER_BRAND,
  PRICE_RANGES,
  type ListFilters,
  type ListView,
  type SiteCatalog,
} from "./catalog";
import { CheckIcon, ChevronDownIcon, CloseIcon, SearchIcon } from "./icons";
import { fold } from "./search";
import { SPEC_BY_KEY, specValueLabel } from "./specs";
import styles from "./site.module.css";

/** Filter links rewrite the address in place and keep the page where it is (see ScrollToTop). */
export const KEEP_SCROLL = { keepScroll: true } as const;

/** Options a group shows before "show all". */
const FEW = 8;

type Patch = Partial<ListFilters>;

export type FilterProps = {
  catalog: SiteCatalog;
  filters: ListFilters;
  view: ListView;
  /** Address of the list with some filters changed (always back to page 1). */
  href: (patch: Patch) => string;
};

/** The price a quick range stands for, as min/max bounds (both included). */
function rangeBounds(r: (typeof PRICE_RANGES)[number]): { min: number | null; max: number | null } {
  return { min: r.min > 0 ? r.min : null, max: r.max === null ? null : r.max - 1 };
}

/** "500", "500k", "500 الف", "1.5m", "١٬٥٠٠٬٠٠٠" → whole dinars (bare numbers under 10,000 read as thousands). */
export function readPriceInput(raw: string): number | null {
  const s = fold(raw).replace(/[,\s']/g, "");
  if (!s) return null;
  const m = /^([0-9]*\.?[0-9]+)(k|الف|الاف|m|مليون)?$/.exec(s);
  if (!m) return null;
  let n = Number.parseFloat(m[1]);
  if (m[2] === "k" || m[2] === "الف" || m[2] === "الاف") n *= 1000;
  else if (m[2] === "m" || m[2] === "مليون") n *= 1_000_000;
  else if (n < 10_000) n *= 1000;
  return n > 0 ? Math.round(n) : null;
}

function toggle<T>(list: T[], v: T): T[] {
  return list.includes(v) ? list.filter((x) => x !== v) : [...list, v];
}

/** One heading that opens and closes its options. */
function Group({
  title,
  chosen = 0,
  open: startOpen = true,
  children,
}: {
  title: string;
  chosen?: number;
  open?: boolean;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(startOpen || chosen > 0);
  const id = useId();
  return (
    <div className={styles.fGroup}>
      <button type="button" className={styles.fHead} aria-expanded={open} aria-controls={id} onClick={() => setOpen((v) => !v)}>
        <span>{title}</span>
        {chosen > 0 ? (
          <span className={styles.fBadge} dir="ltr">
            {chosen}
          </span>
        ) : null}
        <ChevronDownIcon className={`${styles.fChevron} ${open ? styles.fChevronOpen : ""}`} />
      </button>
      <div id={id} hidden={!open} className={styles.fBody}>
        {children}
      </div>
    </div>
  );
}

/** One option: a link that sets (or, for a ticked box, clears) a filter. */
function Option({
  to,
  on,
  label,
  n,
  kind,
}: {
  to: string;
  on: boolean;
  label: ReactNode;
  n?: number;
  kind: "radio" | "check";
}) {
  const off = n === 0 && !on;
  return (
    <RouterLink
      to={to}
      replace
      state={KEEP_SCROLL}
      role={kind === "check" ? "checkbox" : "radio"}
      aria-checked={on}
      aria-disabled={off || undefined}
      tabIndex={off ? -1 : undefined}
      className={`${styles.fOpt} ${on ? styles.fOptOn : ""} ${off ? styles.fOptOff : ""}`}
    >
      <span className={kind === "check" ? styles.fBox : styles.fRadio} aria-hidden="true">
        {kind === "check" && on ? <CheckIcon size={13} /> : null}
      </span>
      <span className={styles.fLabel}>{label}</span>
      {n !== undefined ? (
        <span className={styles.fNum} dir="ltr">
          {n}
        </span>
      ) : null}
    </RouterLink>
  );
}

/** A long list cut to its first few, with "show all". */
function Few<T>({ items, keep, render }: { items: T[]; keep: (x: T) => boolean; render: (x: T) => ReactNode }) {
  const t = useTranslations("Site");
  const [all, setAll] = useState(false);
  const shown = all ? items : items.filter((x, i) => i < FEW || keep(x));
  return (
    <>
      <div className={`${styles.fList} ${all && items.length > 14 ? styles.fScroll : ""}`}>{shown.map(render)}</div>
      {items.length > FEW ? (
        <button type="button" className={styles.fMore} aria-expanded={all} onClick={() => setAll((v) => !v)}>
          {all ? t("showLess") : t("showMore", { count: items.length })}
        </button>
      ) : null}
    </>
  );
}

/** Every filter, grouped: section, type, brand, price, availability, then the specs that fit what is on screen. */
export function FilterPanel({ catalog, filters, view, href }: FilterProps) {
  const t = useTranslations("Site");
  const locale = useLocale();
  const navigate = useNavigate();
  const other = t("otherBrands");
  const brandLabel = (b: string) => b || other;

  /* Brands: the visitor can type to find one among hundreds. */
  const [find, setFind] = useState("");
  const brands = useMemo(() => {
    const listed = new Map(view.brands.map((b) => [b.id, b.n]));
    const rows = [...filters.brands.filter((b) => !listed.has(b)).map((id) => ({ id, n: 0 })), ...view.brands];
    const key = fold(find.trim());
    return key ? rows.filter((b) => fold(b.id || other).includes(key)) : rows;
  }, [view.brands, filters.brands, find, other]);

  const chosenRange = PRICE_RANGES.find((r) => {
    const b = rangeBounds(r);
    return b.min === filters.min && b.max === filters.max;
  });
  const custom = (filters.min !== null || filters.max !== null) && !chosenRange;

  const [minText, setMinText] = useState(filters.min ? formatMoney(filters.min) : "");
  const [maxText, setMaxText] = useState(filters.max ? formatMoney(filters.max) : "");
  const [priceKey, setPriceKey] = useState(`${filters.min}|${filters.max}`);
  if (priceKey !== `${filters.min}|${filters.max}`) {
    /* The bounds changed from outside (a quick range, a chip, the back button): show them. */
    setPriceKey(`${filters.min}|${filters.max}`);
    setMinText(filters.min ? formatMoney(filters.min) : "");
    setMaxText(filters.max ? formatMoney(filters.max) : "");
  }
  const submitPrice = (e: FormEvent) => {
    e.preventDefault();
    let min = readPriceInput(minText);
    let max = readPriceInput(maxText);
    if (min !== null && max !== null && min > max) [min, max] = [max, min];
    navigate(href({ min, max }), { replace: true, state: KEEP_SCROLL });
  };

  return (
    <div className={styles.fPanel}>
      <Group title={t("filterCat")} chosen={filters.cat !== "all" ? 1 : 0}>
        <Few
          items={[{ id: "all", n: view.cats.reduce((s, c) => s + c.n, 0) }, ...view.cats]}
          keep={(c) => c.id === filters.cat}
          render={(c) => (
            <Option
              key={c.id}
              kind="radio"
              to={href({ cat: c.id, sub: "all" })}
              on={c.id === filters.cat}
              label={c.id === "all" ? t("allSections") : labelOf(catalog.catById.get(c.id), locale)}
              n={c.n}
            />
          )}
        />
      </Group>

      {view.cat !== "all" && view.subs.length > 1 ? (
        <Group title={t("filterSub")} chosen={filters.sub !== "all" ? 1 : 0}>
          <Few
            items={[{ id: "all", n: view.subs.reduce((s, x) => s + x.n, 0) }, ...view.subs]}
            keep={(s) => s.id === filters.sub}
            render={(s) => (
              <Option
                key={s.id}
                kind="radio"
                to={href({ cat: view.cat, sub: s.id })}
                on={s.id === filters.sub}
                label={s.id === "all" ? t("allTypes") : labelOf(catalog.subById.get(s.id), locale)}
                n={s.n}
              />
            )}
          />
        </Group>
      ) : null}

      <Group title={t("filterBrand")} chosen={filters.brands.length}>
        {view.brands.length > FEW ? (
          <label className={styles.fFind}>
            <SearchIcon size={16} />
            <input
              type="search"
              value={find}
              onChange={(e) => setFind(e.target.value)}
              placeholder={t("brandFind")}
              aria-label={t("brandFind")}
              autoComplete="off"
              enterKeyHint="search"
            />
          </label>
        ) : null}
        <Few
          items={brands}
          keep={(b) => filters.brands.includes(b.id)}
          render={(b) => (
            <Option
              key={b.id || OTHER_BRAND}
              kind="check"
              to={href({ brands: toggle(filters.brands, b.id) })}
              on={filters.brands.includes(b.id)}
              label={brandLabel(b.id)}
              n={b.n}
            />
          )}
        />
        {brands.length === 0 ? <span className={styles.fNone}>{t("brandNone")}</span> : null}
      </Group>

      <Group title={t("priceLabel")} chosen={filters.min !== null || filters.max !== null ? 1 : 0}>
        <div className={styles.fList}>
          <Option kind="radio" to={href({ min: null, max: null })} on={filters.min === null && filters.max === null} label={t("priceAll")} />
          {PRICE_RANGES.map((r) => {
            const n = view.priceRanges.find((x) => x.id === r.id)?.n ?? 0;
            return (
              <Option
                key={r.id}
                kind="radio"
                to={href(rangeBounds(r))}
                on={chosenRange === r}
                n={n}
                label={
                  r.min === 0
                    ? t("priceUnder", { max: formatMoney(r.max ?? 0) })
                    : r.max === null
                      ? t("priceOver", { min: formatMoney(r.min) })
                      : t("priceBetween", { min: formatMoney(r.min), max: formatMoney(r.max) })
                }
              />
            );
          })}
        </div>
        <form className={`${styles.fPrice} ${custom ? styles.fPriceOn : ""}`} onSubmit={submitPrice}>
          <label className={styles.fPriceBox}>
            <span>{t("priceMin")}</span>
            <input
              inputMode="numeric"
              value={minText}
              onChange={(e) => setMinText(e.target.value)}
              placeholder={view.priceSpan ? formatMoney(view.priceSpan.min) : "0"}
              aria-label={t("priceMinAria")}
              dir="ltr"
            />
          </label>
          <label className={styles.fPriceBox}>
            <span>{t("priceMax")}</span>
            <input
              inputMode="numeric"
              value={maxText}
              onChange={(e) => setMaxText(e.target.value)}
              placeholder={view.priceSpan ? formatMoney(view.priceSpan.max) : ""}
              aria-label={t("priceMaxAria")}
              dir="ltr"
            />
          </label>
          <button type="submit" className={styles.fGo}>
            {t("priceGo")}
          </button>
        </form>
        <span className={styles.fHint}>{t("priceHint")}</span>
      </Group>

      <Group title={t("filterAvailability")} chosen={filters.stock ? 1 : 0}>
        <div className={styles.fList}>
          <Option kind="check" to={href({ stock: !filters.stock })} on={filters.stock} label={t("stockOnly")} />
        </div>
      </Group>

      {view.specs.map((s, i) => {
        const def = SPEC_BY_KEY.get(s.key);
        if (!def) return null;
        return (
          <Group key={s.key} title={locale === "ar" ? def.ar : def.en} chosen={s.chosen.length} open={i < 3}>
            <Few
              items={s.values}
              keep={(v) => s.chosen.includes(v.id)}
              render={(v) => (
                <Option
                  key={v.id}
                  kind="check"
                  to={href({ specs: { ...filters.specs, [s.key]: toggle(s.chosen, v.id) } })}
                  on={s.chosen.includes(v.id)}
                  label={<span dir="auto">{specValueLabel(def, v.id, locale)}</span>}
                  n={v.n}
                />
              )}
            />
          </Group>
        );
      })}
    </div>
  );
}

/** Every filter cleared, the search kept. */
export const NO_FILTERS: Partial<ListFilters> = { brands: [], cat: "all", sub: "all", min: null, max: null, stock: false, specs: {} };

/** The filters in effect, each with a cross that removes it (the search box has its own). */
export function ActiveFilters({ catalog, filters, href }: FilterProps) {
  const t = useTranslations("Site");
  const locale = useLocale();
  const chips: { key: string; label: string; to: string }[] = [];
  for (const b of filters.brands) {
    chips.push({ key: `b-${b}`, label: b || t("otherBrands"), to: href({ brands: filters.brands.filter((x) => x !== b) }) });
  }
  if (filters.cat !== "all") {
    chips.push({ key: "cat", label: labelOf(catalog.catById.get(filters.cat), locale), to: href({ cat: "all", sub: "all" }) });
  }
  if (filters.sub !== "all") {
    chips.push({ key: "sub", label: labelOf(catalog.subById.get(filters.sub), locale), to: href({ sub: "all" }) });
  }
  if (filters.min !== null || filters.max !== null) {
    const label =
      filters.min !== null && filters.max !== null
        ? t("priceBetween", { min: formatMoney(filters.min), max: formatMoney(filters.max) })
        : filters.min !== null
          ? t("priceOver", { min: formatMoney(filters.min) })
          : t("priceUpTo", { max: formatMoney(filters.max ?? 0) });
    chips.push({ key: "price", label, to: href({ min: null, max: null }) });
  }
  if (filters.stock) chips.push({ key: "stock", label: t("stockOnly"), to: href({ stock: false }) });
  for (const [k, vals] of Object.entries(filters.specs)) {
    const def = SPEC_BY_KEY.get(k);
    if (!def) continue;
    for (const v of vals) {
      chips.push({
        key: `s-${k}-${v}`,
        label: specValueLabel(def, v, locale),
        to: href({ specs: { ...filters.specs, [k]: vals.filter((x) => x !== v) } }),
      });
    }
  }
  if (!chips.length) return null;
  return (
    <div className={styles.activeRow} aria-label={t("activeFilters")} role="group">
      {chips.map((c) => (
        <RouterLink
          key={c.key}
          to={c.to}
          replace
          state={KEEP_SCROLL}
          className={styles.activeChip}
          aria-label={t("removeFilter", { name: c.label })}
        >
          <span dir="auto">{c.label}</span>
          <CloseIcon size={14} />
        </RouterLink>
      ))}
      {chips.length > 1 ? (
        <RouterLink to={href(NO_FILTERS)} replace state={KEEP_SCROLL} className={styles.activeClear}>
          {t("clearFilters")}
        </RouterLink>
      ) : null}
    </div>
  );
}

