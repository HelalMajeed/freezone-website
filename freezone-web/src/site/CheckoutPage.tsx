import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link as RouterLink } from "react-router-dom";
import { useLocale, useTranslations } from "@/i18n/hooks";
import { Seo } from "@/components/seo/Seo";
import { trackBeginCheckout } from "@/lib/analytics";
import { IRAQ_PROVINCES } from "@/lib/iraq-provinces";
import { cartCount, useSiteCart } from "./cart";
import { CartLines, cartRows } from "./CartLines";
import { formatMoney, plainText, productName, useCatalog } from "./catalog";
import { whatsappLink } from "./contact";
import { CheckIcon, ChevronDownIcon, StoreIcon, TruckIcon, WhatsAppIcon } from "./icons";
import { buildOrderMessage, checkCustomer, normalizeIraqPhone, orderTotal, type OrderErrors, type OrderRow } from "./order";
import { useSitePrefs, type ReceiveMethod } from "./prefs";
import { toast, useSiteUi } from "./ui";
import styles from "./site.module.css";

type Step = "form" | "sent" | "done";

/** "07701234567" → "0770 123 4567", as the number is read aloud. */
export function spacedPhone(phone: string): string {
  return `${phone.slice(0, 4)} ${phone.slice(4, 7)} ${phone.slice(7)}`;
}

/** Where the visitor is: cart, details, sending (done = all three behind them). */
function Steps({ at }: { at: 1 | 2 | 3 | 4 }) {
  const t = useTranslations("Site");
  const names = [t("stepCart"), t("stepDetails"), t("stepSend")];
  return (
    <ol className={styles.steps} aria-label={t("stepsAria")}>
      {names.map((name, i) => {
        const n = i + 1;
        const state = n < at ? styles.stepDone : n === at ? styles.stepNow : "";
        return (
          <li key={name} className={`${styles.step} ${state}`} aria-current={n === at ? "step" : undefined}>
            <span className={styles.stepNum} aria-hidden="true">
              {n < at ? <CheckIcon size={14} /> : n}
            </span>
            <span className={styles.stepName}>{name}</span>
          </li>
        );
      })}
    </ol>
  );
}

/** A form field with its label, an error under it, and a tick once it is right. */
function Field({
  label,
  error,
  ok,
  hint,
  wide,
  children,
}: {
  label: string;
  error?: string;
  ok?: boolean;
  hint?: ReactNode;
  wide?: boolean;
  children: ReactNode;
}) {
  return (
    <label className={`${styles.fieldBox} ${wide ? styles.fieldWide : ""}`}>
      <span className={styles.fieldLabel}>{label}</span>
      <span className={styles.fieldWrap}>
        {children}
        {ok && !error ? (
          <span className={styles.fieldOk} aria-hidden="true">
            <CheckIcon size={14} />
          </span>
        ) : null}
      </span>
      {error ? (
        <span className={styles.fieldErr} role="alert">
          {error}
        </span>
      ) : hint ? (
        <span className={styles.fieldHint}>{hint}</span>
      ) : null}
    </label>
  );
}

/**
 * The order page. The visitor reviews the cart, enters name, phone and where to
 * receive the order, and sends it to the store as a WhatsApp message — there is
 * no online payment and nothing is posted to a server. After the message opens,
 * the page asks them to press send there, then confirms and empties the cart.
 */
export default function CheckoutPage() {
  const t = useTranslations("Site");
  const locale = useLocale();
  const { data: catalog } = useCatalog();
  const items = useSiteCart((s) => s.items);
  const clear = useSiteCart((s) => s.clear);
  const customer = useSitePrefs((s) => s.customer);
  const setCustomer = useSitePrefs((s) => s.setCustomer);

  const [step, setStep] = useState<Step>("form");
  const [note, setNote] = useState("");
  const [errors, setErrors] = useState<OrderErrors>({});
  const [sent, setSent] = useState<{ url: string; message: string } | null>(null);
  /** Fields the visitor has left: their errors show from then on, not while typing the first time. */
  const [touched, setTouched] = useState<Partial<Record<keyof OrderErrors, boolean>>>({});
  /** Phones: the order summary folds up above the form. */
  const [showSum, setShowSum] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const sendRef = useRef<HTMLButtonElement>(null);
  /** Phones: a bar with the total and the send button while the form's own button is off screen. */
  const [barOn, setBarOn] = useState(false);
  const setBottomBar = useSiteUi((s) => s.setBottomBar);

  const rows: OrderRow[] = cartRows(catalog, items);
  const total = orderTotal(rows);
  const currency = t("currency");
  const list = `/${locale}/products`;

  /** Each step starts at the top of the page. */
  useEffect(() => {
    if (step !== "form") window.scrollTo(0, 0);
  }, [step]);

  useEffect(() => {
    const el = sendRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver((entries) => setBarOn(!entries[entries.length - 1].isIntersecting), { threshold: 0 });
    io.observe(el);
    return () => io.disconnect();
  }, [step, rows.length]);

  /** Tell the shell how tall the bar is, so the floating buttons and messages sit above it (phones only). */
  const showBar = barOn && step === "form" && rows.length > 0;
  useEffect(() => {
    const phone = window.matchMedia("(max-width: 879px)").matches;
    setBottomBar(showBar && phone ? 76 : 0);
    return () => setBottomBar(0);
  }, [showBar, setBottomBar]);

  /** What is wrong with the details right now (shown only for fields the visitor has left, or after sending). */
  const live = checkCustomer(customer);
  const shown = (k: keyof OrderErrors) => errors[k] ?? (touched[k] ? live[k] : undefined);
  const leave = (k: keyof OrderErrors) => () => setTouched((x) => (x[k] ? x : { ...x, [k]: true }));
  const phoneOk = normalizeIraqPhone(customer.phone);

  const set = (patch: Parameters<typeof setCustomer>[0]) => {
    setCustomer(patch);
    /** A field being corrected stops showing its error. */
    setErrors((e) => {
      const next = { ...e };
      for (const k of Object.keys(patch)) delete next[k as keyof OrderErrors];
      if ("method" in patch) {
        delete next.city;
        delete next.address;
      }
      return next;
    });
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (rows.length === 0) return;
    const found = checkCustomer(customer);
    setErrors(found);
    setTouched({ name: true, phone: true, city: true, address: true });
    const first = (["name", "phone", "city", "address"] as const).find((k) => found[k]);
    if (first) {
      formRef.current?.querySelector<HTMLElement>(`[name="${first}"]`)?.focus();
      return;
    }
    const message = buildOrderMessage({ t, locale, rows, customer, note });
    const url = whatsappLink(message);
    trackBeginCheckout(
      rows.map((r) => ({
        id: r.p.id,
        name: plainText(productName(r.p, locale)),
        price: r.p.price,
        quantity: r.qty,
        brand: r.p.brand || undefined,
        category: r.p.cat,
      })),
    );
    setSent({ url, message });
    setStep("sent");
    /** Opened from the click itself, so the browser allows the new tab. The link stays on the next screen as well. */
    window.open(url, "_blank", "noopener,noreferrer");
  };

  const copyMessage = async () => {
    if (!sent) return;
    try {
      await navigator.clipboard.writeText(sent.message);
      toast(t("toastTextCopied"));
    } catch {
      /* Clipboard refused (old browser or no permission): the text is on screen to select by hand. */
    }
  };

  const head = (
    <>
      <Seo title={t("checkoutTitle")} noindex />
      <nav className={styles.crumbs} aria-label={t("breadcrumb")}>
        <RouterLink to={`/${locale}`}>{t("home")}</RouterLink>
        <span aria-hidden="true">/</span>
        <RouterLink to={list}>{t("products")}</RouterLink>
        <span aria-hidden="true">/</span>
        <span className={styles.crumbNow} aria-current="page">
          {t("checkoutTitle")}
        </span>
      </nav>
      {rows.length > 0 || step !== "form" ? <Steps at={step === "done" ? 4 : step === "sent" ? 3 : 2} /> : null}
    </>
  );

  if (step === "done") {
    return (
      <section className={styles.page}>
        <div className={`${styles.wrap} ${styles.pageStack}`}>
          {head}
          <div className={styles.doneBox}>
            <span className={styles.doneMark}>
              <CheckIcon size={30} />
            </span>
            <h1 className={styles.h1}>{t("doneTitle")}</h1>
            <p className={styles.lead}>{t("doneText")}</p>
            <RouterLink to={list} className={styles.darkBtn}>
              {t("doneShop")}
            </RouterLink>
          </div>
        </div>
      </section>
    );
  }

  if (step === "sent" && sent) {
    return (
      <section className={styles.page}>
        <div className={`${styles.wrap} ${styles.pageStack}`}>
          {head}
          <div className={styles.doneBox}>
            <span className={`${styles.doneMark} ${styles.doneMarkDark}`}>
              <WhatsAppIcon size={30} />
            </span>
            <h1 className={styles.h1}>{t("sentTitle")}</h1>
            <p className={styles.lead}>{t("sentText")}</p>
            <div className={styles.doneActions}>
              <a className={styles.cartOrder} href={sent.url} target="_blank" rel="noopener noreferrer">
                {t("sentOpenAgain")}
              </a>
              <button type="button" className={styles.pillBtn} onClick={copyMessage}>
                {t("sentCopy")}
              </button>
            </div>
            <pre className={styles.sentMessage} dir="auto">
              {sent.message}
            </pre>
            <div className={styles.doneActions}>
              <button
                type="button"
                className={styles.darkBtn}
                onClick={() => {
                  clear();
                  setStep("done");
                }}
              >
                {t("sentDone")}
              </button>
              <button type="button" className={styles.clearBtn} onClick={() => setStep("form")}>
                {t("sentEdit")}
              </button>
            </div>
          </div>
        </div>
      </section>
    );
  }

  const pickup = customer.method === "pickup";
  const methods: { id: ReceiveMethod; label: string; hint: string; icon: React.ReactNode }[] = [
    { id: "delivery", label: t("receiveDelivery"), hint: t("receiveDeliveryHint"), icon: <TruckIcon /> },
    { id: "pickup", label: t("receivePickup"), hint: t("receivePickupHint"), icon: <StoreIcon /> },
  ];
  const count = cartCount(items);
  const money = (n: number) => (
    <>
      <span dir="ltr">{formatMoney(n)}</span>{" "}
      <span className={styles.cartCur}>{currency}</span>
    </>
  );

  const summary = (
    <aside className={`${styles.panel} ${styles.summary}`} aria-label={t("orderSummary")}>
      <button
        type="button"
        className={styles.sumToggle}
        aria-expanded={showSum}
        aria-controls="co-summary-list"
        onClick={() => setShowSum((v) => !v)}
      >
        <span className={styles.sumToggleText}>
          <span className={styles.panelTitle}>{t("orderSummary")}</span>
          <span className={styles.h2Count}>{t("itemsCount", { count })}</span>
        </span>
        <span className={styles.sumToggleTotal}>{money(total)}</span>
        <ChevronDownIcon className={`${styles.fChevron} ${showSum ? styles.fChevronOpen : ""}`} />
      </button>
      <h2 className={`${styles.panelTitle} ${styles.sumTitle}`}>
        {t("orderSummary")}
        <span className={styles.h2Count}>{t("itemsCount", { count })}</span>
      </h2>
      <div id="co-summary-list" className={`${styles.sumBody} ${showSum ? styles.sumBodyOpen : ""}`}>
        <CartLines rows={rows} compact />
      </div>
      <div className={styles.sumRows}>
        <div className={styles.sumRow}>
          <span>{t("cartSubtotal", { count })}</span>
          <span>{money(total)}</span>
        </div>
        <div className={styles.sumRow}>
          <span>{t("deliveryLine")}</span>
          <span className={pickup ? styles.sumFree : undefined}>{pickup ? t("deliveryFree") : t("deliveryLineNote")}</span>
        </div>
        <div className={styles.cartTotal}>
          <span>{t("cartTotal")}</span>
          <span className={styles.cartTotalNum}>{money(total)}</span>
        </div>
      </div>
    </aside>
  );

  return (
    <section className={styles.page}>
      <div className={`${styles.wrap} ${styles.pageStack}`}>
        {head}
        <div className={styles.listTitleBox}>
          <h1 className={styles.h1}>{t("checkoutTitle")}</h1>
          <p className={styles.lead}>{t("checkoutLead")}</p>
        </div>

        {!catalog ? (
          <div className={styles.empty} aria-busy="true">
            <span className={styles.emptyTitle}>{t("loading")}</span>
          </div>
        ) : rows.length === 0 ? (
          <div className={styles.empty}>
            <span className={styles.emptyTitle}>{t("cartEmpty")}</span>
            <span className={styles.emptyText}>{t("cartEmptyText")}</span>
            <RouterLink to={list} className={styles.darkBtn}>
              {t("showAll")}
            </RouterLink>
          </div>
        ) : (
          <div className={styles.checkout}>
            <form id="co-form" ref={formRef} className={styles.panel} noValidate onSubmit={submit}>
              <h2 className={styles.panelTitle}>{t("receiveTitle")}</h2>

              <div role="radiogroup" aria-label={t("receiveTitle")} className={styles.choiceRow}>
                {methods.map((m) => (
                  <label key={m.id} className={`${styles.choice} ${styles.choiceTall} ${customer.method === m.id ? styles.choiceOn : ""}`}>
                    <input
                      type="radio"
                      name="receive"
                      className={styles.srOnly}
                      checked={customer.method === m.id}
                      onChange={() => set({ method: m.id })}
                    />
                    <span className={styles.choiceIcon}>{m.icon}</span>
                    <span className={styles.choiceText}>
                      <span>{m.label}</span>
                      <span className={styles.choiceHint}>{m.hint}</span>
                    </span>
                    <span className={styles.choiceDot} aria-hidden="true" />
                  </label>
                ))}
              </div>

              <h2 className={styles.panelTitle}>{t("stepDetails")}</h2>
              <div className={styles.formGrid}>
                <Field label={t("fieldName")} error={shown("name") && t(shown("name") as string)} ok={!live.name}>
                  <input
                    name="name"
                    className={`${styles.input} ${shown("name") ? styles.inputBad : ""}`}
                    value={customer.name}
                    onChange={(e) => set({ name: e.target.value })}
                    onBlur={leave("name")}
                    autoComplete="name"
                    maxLength={80}
                    aria-invalid={Boolean(shown("name"))}
                  />
                </Field>
                <Field
                  label={t("fieldPhone")}
                  error={shown("phone") && t(shown("phone") as string)}
                  ok={Boolean(phoneOk)}
                  hint={phoneOk ? t("phoneOk", { phone: spacedPhone(phoneOk) }) : undefined}
                >
                  <input
                    name="phone"
                    type="tel"
                    inputMode="tel"
                    dir="ltr"
                    className={`${styles.input} ${styles.inputPhone} ${shown("phone") ? styles.inputBad : ""}`}
                    value={customer.phone}
                    onChange={(e) => set({ phone: e.target.value })}
                    onBlur={leave("phone")}
                    autoComplete="tel"
                    placeholder="07XX XXX XXXX"
                    maxLength={20}
                    aria-invalid={Boolean(shown("phone"))}
                  />
                </Field>

                {pickup ? (
                  <div className={`${styles.fieldBox} ${styles.fieldWide} ${styles.pickupNote}`}>
                    <StoreIcon />
                    <span>
                      {t("receivePickupAt")} <strong>{t("address")}</strong>
                    </span>
                  </div>
                ) : (
                  <>
                    <Field label={t("fieldCity")} error={shown("city") && t(shown("city") as string)} ok={!live.city}>
                      <span className={styles.selectBox}>
                        <select
                          name="city"
                          className={`${styles.input} ${styles.inputSelect} ${shown("city") ? styles.inputBad : ""}`}
                          value={customer.city}
                          onChange={(e) => set({ city: e.target.value })}
                          onBlur={leave("city")}
                          autoComplete="address-level1"
                          aria-invalid={Boolean(shown("city"))}
                        >
                          <option value="">{t("fieldCityPick")}</option>
                          {IRAQ_PROVINCES.map((p) => (
                            <option key={p.code} value={p.code}>
                              {locale === "ar" ? p.ar : p.en}
                            </option>
                          ))}
                        </select>
                        <ChevronDownIcon className={styles.selectCaret} />
                      </span>
                    </Field>
                    <Field label={t("fieldAddress")} error={shown("address") && t(shown("address") as string)} ok={!live.address}>
                      <input
                        name="address"
                        className={`${styles.input} ${shown("address") ? styles.inputBad : ""}`}
                        value={customer.address}
                        onChange={(e) => set({ address: e.target.value })}
                        onBlur={leave("address")}
                        autoComplete="street-address"
                        placeholder={t("fieldAddressHint")}
                        maxLength={200}
                        aria-invalid={Boolean(shown("address"))}
                      />
                    </Field>
                  </>
                )}

                <Field label={t("fieldNote")} wide>
                  <textarea
                    name="note"
                    className={`${styles.input} ${styles.inputArea}`}
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    rows={3}
                    maxLength={500}
                    placeholder={t("fieldNoteHint")}
                  />
                </Field>
              </div>

              {Object.keys(errors).length > 0 ? (
                <p className={styles.formErr} role="alert">
                  {t("errSummary")}
                </p>
              ) : null}

              <button ref={sendRef} type="submit" className={`${styles.cartOrder} ${styles.sendBtn}`}>
                <WhatsAppIcon size={22} />
                <span>{t("cartOrder")}</span>
              </button>
              <span className={styles.cartNote}>{t("savedNote")}</span>

              <div className={styles.nextBox}>
                <span className={styles.nextTitle}>{t("nextTitle")}</span>
                <ol className={styles.nextList}>
                  <li>{t("next1")}</li>
                  <li>{t("next2")}</li>
                  <li>{t("next3")}</li>
                </ol>
              </div>
            </form>

            {summary}
          </div>
        )}
      </div>

      {showBar ? (
        <div className={styles.coBar}>
          <span className={styles.coBarTotal}>
            <span className={styles.coBarLabel}>{t("cartTotal")}</span>
            <span className={styles.buyBarPrice}>{money(total)}</span>
          </span>
          <button type="submit" form="co-form" className={`${styles.cartOrder} ${styles.sendBtn} ${styles.coBarBtn}`}>
            <WhatsAppIcon size={20} />
            <span>{t("sendShort")}</span>
          </button>
        </div>
      ) : null}
    </section>
  );
}
