import { lazy, Suspense, useCallback, useEffect, useState } from "react";
import { useTranslations } from "@/i18n/hooks";
import { Seo } from "@/components/seo/Seo";
import { Opening } from "@/components/showcase/Opening";
import { InLayer } from "@/site/layer";
import siteStyles from "@/site/site.module.css";

/** The home page carries its own motion code and styles — its own chunk, off the first paint path. */
const Showcase = lazy(() => import("@/components/showcase/Showcase"));

/** If the opening curtain never reports (it is drawn in the shell's layer), the first film starts anyway. */
const PLAY_ANYWAY_MS = 4000;

export default function HomePage() {
  const t = useTranslations("Site");
  const title = t("seoHomeTitle");
  /** The home page's code has arrived. */
  const [ready, setReady] = useState(false);
  /** The opening curtain is opening (or did not play): the first film may start. */
  const [play, setPlay] = useState(false);
  const onReady = useCallback(() => setReady(true), []);
  const onOpen = useCallback(() => setPlay(true), []);

  useEffect(() => {
    const id = window.setTimeout(onOpen, PLAY_ANYWAY_MS);
    return () => window.clearTimeout(id);
  }, [onOpen]);

  /** On this page the header lies over the opening scene, clear, until the page moves (site.module.css › .header). */
  useEffect(() => {
    document.documentElement.dataset.fzOver = "";
    return () => {
      delete document.documentElement.dataset.fzOver;
    };
  }, []);

  return (
    <>
      <Seo title={title} description={t("seoHomeDesc")} />
      <h1 className={siteStyles.srOnly}>{title}</h1>
      <InLayer>
        <Opening ready={ready} onOpen={onOpen} />
      </InLayer>
      {/* One dark screen while the chunk arrives (the page opens on the cinema, under the header), so the footer does not jump up and back. */}
      <Suspense fallback={<div style={{ minHeight: "100svh", marginTop: -63, background: "#050506" }} aria-hidden="true" />}>
        <Showcase play={play} onReady={onReady} />
      </Suspense>
    </>
  );
}
