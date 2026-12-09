import { lazy, Suspense } from "react";
import { useTranslations } from "@/i18n/hooks";
import { Seo } from "@/components/seo/Seo";
import siteStyles from "@/site/site.module.css";

/** The home page carries its own motion code and styles — its own chunk, off the first paint path. */
const Showcase = lazy(() => import("@/components/showcase/Showcase"));

export default function HomePage() {
  const t = useTranslations("Site");
  const title = t("seoHomeTitle");

  return (
    <>
      <Seo title={title} description={t("seoHomeDesc")} />
      <h1 className={siteStyles.srOnly}>{title}</h1>
      {/* One screen of white while the chunk arrives, so the footer does not jump up and back. */}
      <Suspense fallback={<div style={{ minHeight: "calc(100svh - 63px)" }} aria-hidden="true" />}>
        <Showcase />
      </Suspense>
    </>
  );
}
