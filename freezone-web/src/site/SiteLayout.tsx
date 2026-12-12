import { Suspense, useEffect, useLayoutEffect, useRef } from "react";
import { Navigate, Outlet, useLocation, useParams } from "react-router-dom";
import "@fontsource/tajawal/400.css";
import "@fontsource/tajawal/500.css";
import "@fontsource/tajawal/700.css";
import "@fontsource/tajawal/800.css";
import { setLocale } from "@/i18n/i18n";
import { trackPageView } from "@/lib/analytics";
import { readPreferredLocale } from "@/lib/preferred-locale";
import { publicSiteBaseUrl } from "@/components/seo/Seo";
import { safeJsonLd } from "@/components/seo/jsonLd";
import { INSTAGRAM_URL } from "./contact";
import { CartPanel } from "./CartPanel";
import { FloatingActions } from "./FloatingActions";
import { LAYER_ID } from "./layer";
import { useReveal } from "./reveal";
import { SearchPanel } from "./SearchPanel";
import { SiteFooter } from "./SiteFooter";
import { SiteHeader } from "./SiteHeader";
import { SiteMenu } from "./SiteMenu";
import { scrollToTarget } from "./smooth";
import { SmoothScroll } from "./SmoothScroll";
import { Toasts } from "./Toasts";
import { useSiteUi } from "./ui";
import styles from "./site.module.css";
import "./motion.css";

/** Organization + WebSite structured data (the same block the build-time prerender writes). */
function SiteJsonLd({ locale }: { locale: "ar" | "en" }) {
  const base = publicSiteBaseUrl();
  const data = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        "@id": `${base}/#organization`,
        name: "FreeZone",
        url: base,
        logo: `${base}/site/logo.svg`,
        sameAs: [INSTAGRAM_URL],
      },
      {
        "@type": "WebSite",
        "@id": `${base}/#website`,
        url: base,
        name: "FreeZone",
        inLanguage: locale === "ar" ? "ar-IQ" : "en-IQ",
        publisher: { "@id": `${base}/#organization` },
        potentialAction: {
          "@type": "SearchAction",
          target: `${base}/${locale}/products/?q={search_term_string}`,
          "query-input": "required name=search_term_string",
        },
      },
    ],
  };
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(data) }} />;
}

/**
 * Storefront shell: header, page, footer, and the panels over the page (phone
 * menu, search, cart, messages, floating buttons). Everything it shows is shipped
 * with the site (src/site/data) — it makes no API request, so the store renders
 * the same whether or not the API is up.
 */
export function SiteLayout() {
  const { locale: loc } = useParams<{ locale: string }>();
  const location = useLocation();
  const isKnownLocale = loc === "ar" || loc === "en";
  const locale = loc === "ar" ? "ar" : "en";
  const bottomBar = useSiteUi((s) => s.bottomBar);
  /* Everything marked data-reveal in the header, the pages and the footer plays its entrance as it comes into view (motion.css). */
  const frameRef = useRef<HTMLDivElement>(null);
  useReveal(frameRef);
  const clearToasts = useSiteUi((s) => s.clearToasts);

  /** A message about the last page ("added to cart") does not follow the visitor to the next one. */
  useEffect(() => {
    clearToasts();
  }, [location.pathname, clearToasts]);

  useLayoutEffect(() => {
    if (isKnownLocale) setLocale(locale);
  }, [isKnownLocale, locale]);

  /** GA4/Pixel page_view per route change — no-op unless analytics IDs are configured. */
  useEffect(() => {
    trackPageView(location.pathname + location.search);
  }, [location.pathname, location.search]);

  /**
   * Header and footer link to parts of the home page (/ar#brands). The home page
   * is a lazy chunk and ScrollToTop pins new routes to the top for a moment, so
   * wait for both before scrolling to the section.
   */
  useEffect(() => {
    const id = decodeURIComponent(location.hash.replace(/^#/, ""));
    if (!id) return;
    let tries = 0;
    let timer = window.setTimeout(function seek() {
      const el = document.getElementById(id);
      if (!el) {
        if (++tries < 30) timer = window.setTimeout(seek, 100);
        return;
      }
      scrollToTarget(el);
      /* Parts of the page above the section may still be arriving (the catalogue);
         if the page changed length meanwhile, go to the section's new place once. */
      const length = document.documentElement.scrollHeight;
      timer = window.setTimeout(() => {
        if (document.documentElement.scrollHeight !== length) scrollToTarget(el);
      }, 1300);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [location.pathname, location.hash, location.key]);

  /**
   * Unknown first segment (typo or un-prefixed link like /products) — bounce to the
   * visitor's preferred locale (Arabic default) keeping the path.
   */
  if (!isKnownLocale) {
    return <Navigate to={`/${readPreferredLocale()}${location.pathname}${location.search}`} replace />;
  }

  return (
    <div className={styles.site} style={{ "--fz-bottom-bar": `${bottomBar}px` } as React.CSSProperties}>
      <SiteJsonLd locale={locale} />
      <SmoothScroll />
      {/* The page itself is a size container (.frame). The panels that sit over the
          page are kept outside it: a size container can become the box that
          `position: fixed` measures from, which would pin them to the page, not the screen. */}
      <div ref={frameRef} className={styles.frame}>
        <SiteHeader />
        <main className={styles.main}>
          <Suspense fallback={<div className={styles.pageFallback} aria-hidden="true" />}>
            {/* Each new page rises in, with two bars crossing it (motion.css › .fz-route). */}
            <div key={location.pathname} className="fz-route" data-page={location.pathname === `/${locale}` ? "home" : undefined}>
              <Outlet />
            </div>
          </Suspense>
        </main>
        <SiteFooter />
      </div>
      {/* Pages put their own fixed pieces here (see layer.tsx). */}
      <div id={LAYER_ID} />
      <SiteMenu />
      <SearchPanel />
      <CartPanel />
      <FloatingActions />
      <Toasts />
    </div>
  );
}
