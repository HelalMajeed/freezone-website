import { useCallback, useEffect, useRef, useState } from "react";
import { Link as RouterLink } from "react-router-dom";
import { useLocale, useTranslations } from "@/i18n/hooks";
import { cartCount, useSiteCart } from "./cart";
import { CartLines, cartRows } from "./CartLines";
import { filtersQuery, formatMoney, labelOf, useCatalog } from "./catalog";
import { CartIcon, ChatIcon, ChevronIcon, CloseIcon, StoreIcon, TruckIcon } from "./icons";
import { useOverlay } from "./overlay";
import { useSiteUi } from "./ui";
import styles from "./site.module.css";

/** Sections offered when the cart is empty (the store's main ones). */
const START_SECTIONS = ["cctv", "pc", "parts", "net", "peri", "games"] as const;

/** How long "empty the cart" waits for the second tap that confirms it. */
const CLEAR_CONFIRM_MS = 3000;

/**
 * The cart: a list kept in this browser, shown in a panel from the side. Its
 * button leads to the order form (CheckoutPage), where the visitor adds their
 * details and sends the order to the store as a WhatsApp message.
 */
export function CartPanel() {
  const t = useTranslations("Site");
  const locale = useLocale();
  const open = useSiteCart((s) => s.open);
  const items = useSiteCart((s) => s.items);
  const setOpen = useSiteCart((s) => s.setOpen);
  const clear = useSiteCart((s) => s.clear);
  const { data: catalog } = useCatalog();
  const closeRef = useRef<HTMLButtonElement>(null);
  /** "Empty the cart" asks for a second tap before it empties anything. */
  const [confirmClear, setConfirmClear] = useState(false);

  const close = useCallback(() => setOpen(false), [setOpen]);
  useOverlay(open, close, closeRef);

  /** "Added to cart — view cart" has done its job once the cart is open. */
  useEffect(() => {
    if (open) useSiteUi.getState().clearToasts();
    else setConfirmClear(false);
  }, [open]);

  useEffect(() => {
    if (!confirmClear) return;
    const id = window.setTimeout(() => setConfirmClear(false), CLEAR_CONFIRM_MS);
    return () => window.clearTimeout(id);
  }, [confirmClear]);

  if (!open) return null;

  const rows = cartRows(catalog, items);
  const total = rows.reduce((sum, r) => sum + r.p.price * r.qty, 0);
  const count = cartCount(items);
  const currency = t("currency");
  const list = `/${locale}/products`;

  return (
    <div className={styles.cartLayer}>
      <button type="button" className={styles.cartScrim} aria-label={t("cartClose")} tabIndex={-1} onClick={close} />
      <div className={`${styles.cartPanel} ${styles.fromEnd}`} role="dialog" aria-modal="true" aria-labelledby="site-cart-title">
        <div className={styles.cartHead}>
          <h2 id="site-cart-title" className={styles.cartTitle}>
            <span>{t("cartTitle")}</span>
            {count > 0 ? (
              <span className={styles.cartHeadCount} dir="ltr">
                {count}
              </span>
            ) : null}
          </h2>
          <button ref={closeRef} type="button" className={styles.iconBtn} aria-label={t("cartClose")} onClick={close}>
            <CloseIcon />
          </button>
        </div>
        {rows.length === 0 ? (
          <div className={styles.cartEmpty}>
            <span className={styles.cartEmptyMark} aria-hidden="true">
              <CartIcon size={34} />
            </span>
            <span className={styles.cartEmptyTitle}>{catalog ? t("cartEmpty") : t("loading")}</span>
            {catalog ? <span className={styles.cartEmptyText}>{t("cartEmptyText")}</span> : null}
            {catalog ? (
              <div className={styles.cartStart}>
                {START_SECTIONS.map((id) => {
                  const c = catalog.catById.get(id);
                  return c ? (
                    <RouterLink key={id} to={`${list}${filtersQuery({ cat: id })}`} className={`${styles.chip} ${styles.chipCat}`} onClick={close}>
                      {labelOf(c, locale)}
                    </RouterLink>
                  ) : null;
                })}
              </div>
            ) : null}
            <RouterLink to={list} className={styles.darkBtn} onClick={close}>
              {t("showAll")}
            </RouterLink>
          </div>
        ) : (
          <>
            <div className={styles.cartScroll}>
              <CartLines rows={rows} onLeave={close} />
              <RouterLink to={list} className={styles.cartMoreLink} onClick={close}>
                <ChevronIcon size={16} className={styles.flipRtl} />
                <span>{t("doneShop")}</span>
              </RouterLink>
              <ul className={styles.trustRow}>
                <li>
                  <TruckIcon size={18} />
                  <span>{t("trustReceive")}</span>
                </li>
                <li>
                  <StoreIcon size={18} />
                  <span>{t("trustNoPay")}</span>
                </li>
                <li>
                  <ChatIcon size={18} />
                  <span>{t("trustConfirm")}</span>
                </li>
              </ul>
              <button
                type="button"
                className={`${styles.cartClear} ${confirmClear ? styles.cartClearSure : ""}`}
                onClick={() => {
                  if (!confirmClear) {
                    setConfirmClear(true);
                    return;
                  }
                  setConfirmClear(false);
                  clear();
                }}
              >
                {confirmClear ? t("cartClearSure") : t("cartClear")}
              </button>
            </div>
            <div className={styles.cartFoot}>
              <div className={styles.cartTotal}>
                <span className={styles.cartTotalLabel}>
                  <span>{t("cartTotal")}</span>
                  <span className={styles.cartTotalSub}>
                    {t("itemsCount", { count })} · {t("deliveryLine")}: {t("deliveryLineNote")}
                  </span>
                </span>
                <span className={styles.cartTotalNum}>
                  <span dir="ltr">{formatMoney(total)}</span>
                  <span className={styles.cartCur}>{currency}</span>
                </span>
              </div>
              {/* The order form (details, then the WhatsApp message) is its own page. */}
              <RouterLink to={`/${locale}/checkout`} className={`${styles.cartOrder} ${styles.cartGo}`} onClick={close}>
                <span>{t("cartCheckout")}</span>
                <ChevronIcon size={20} className={styles.flipLtr} />
              </RouterLink>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
