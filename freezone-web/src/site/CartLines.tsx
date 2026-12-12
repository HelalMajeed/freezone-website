import { Link as RouterLink } from "react-router-dom";
import { useLocale, useTranslations } from "@/i18n/hooks";
import { MAX_QTY, useSiteCart } from "./cart";
import { formatMoney, plainText, productImage, productName, type SiteCatalog, type SiteProduct } from "./catalog";
import { MinusIcon, PlusIcon, TrashIcon } from "./icons";
import { toast } from "./ui";
import styles from "./site.module.css";

export type CartRow = { p: SiteProduct; qty: number };

/** The cart's products that the catalogue still has (a saved cart can outlive a product). */
export function cartRows(catalog: SiteCatalog | undefined, items: Record<string, number>): CartRow[] {
  if (!catalog) return [];
  return Object.entries(items).flatMap(([id, qty]) => {
    const p = catalog.byId.get(id);
    return p ? [{ p, qty }] : [];
  });
}

/**
 * The products in the cart, one line each: picture, name, the price of one when
 * there are several, a quantity stepper and the line's total, and a bin. A
 * removed product can be brought back from the message that follows. Used by
 * the cart panel and the order page's summary.
 */
export function CartLines({ rows, onLeave, compact = false }: { rows: CartRow[]; onLeave?: () => void; compact?: boolean }) {
  const t = useTranslations("Site");
  const locale = useLocale();
  const setQty = useSiteCart((s) => s.setQty);
  const currency = t("currency");

  const drop = (p: SiteProduct, qty: number) => {
    const name = plainText(productName(p, locale));
    setQty(p.id, 0);
    toast(t("toastRemoved", { name }), { label: t("toastUndo"), run: () => useSiteCart.getState().setQty(p.id, qty) });
  };

  return (
    <ul className={`${styles.lines} ${compact ? styles.linesCompact : ""}`}>
      {rows.map(({ p, qty }) => {
        const name = plainText(productName(p, locale));
        const href = `/${locale}/product/${p.id}`;
        return (
          <li key={p.id} className={styles.line}>
            <RouterLink to={href} className={styles.lineThumb} onClick={onLeave} tabIndex={-1} aria-hidden="true">
              <img src={productImage(p.id, "small")} alt="" width={320} height={320} loading="lazy" decoding="async" />
              {qty > 1 ? (
                <span className={styles.lineBadge} dir="ltr">
                  {qty}
                </span>
              ) : null}
            </RouterLink>
            <div className={styles.lineInfo}>
              <RouterLink to={href} className={styles.lineName} onClick={onLeave}>
                {name}
              </RouterLink>
              <span className={styles.lineMeta}>
                {p.brand ? <span>{p.brand}</span> : null}
                {qty > 1 ? (
                  <span dir="ltr">
                    {formatMoney(p.price)} × {qty}
                  </span>
                ) : null}
              </span>
              <div className={styles.lineRow}>
                <div className={styles.qty} role="group" aria-label={t("cartQty")}>
                  <button
                    type="button"
                    className={styles.qtyBtn}
                    aria-label={t("cartLess")}
                    disabled={qty <= 1}
                    onClick={() => setQty(p.id, qty - 1)}
                  >
                    <MinusIcon />
                  </button>
                  <span key={qty} className={styles.qtyNum} dir="ltr" aria-live="polite">
                    {qty}
                  </span>
                  <button
                    type="button"
                    className={styles.qtyBtn}
                    aria-label={t("cartMore")}
                    disabled={qty >= MAX_QTY}
                    onClick={() => setQty(p.id, qty + 1)}
                  >
                    <PlusIcon />
                  </button>
                </div>
                <span className={styles.linePrice}>
                  <span key={qty} dir="ltr" className={styles.lineAmount}>
                    {formatMoney(p.price * qty)}
                  </span>
                  <span className={styles.cartCur}>{currency}</span>
                </span>
              </div>
            </div>
            <button type="button" className={styles.cartRemove} aria-label={t("cartRemove", { name })} onClick={() => drop(p, qty)}>
              <TrashIcon size={18} />
            </button>
          </li>
        );
      })}
    </ul>
  );
}
