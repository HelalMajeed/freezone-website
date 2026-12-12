// SEO for product URLs (issue #48): a product address that does not exist must
// not answer 200 with the SPA shell (a crawlable empty page).
//
// The storefront catalogue is static (src/site/data), so this function needs no
// API call: catalogue ids are FZ-001 … FZ-<LAST_PRODUCT> (three digits, four from
// FZ-1000 on), each with its own
// prerendered shell.
//   - a catalogue id            → served with 200 in any letter case (see below)
//   - a numeric id              → the previous catalogue's product; 301 to the product list
//   - anything else             → the SPA shell with a real 404 status + noindex
//
// Letter case never causes a redirect here. Netlify keeps static files under
// lower-case paths and 301s a mixed-case address to its lower-case form, which it
// does on its own and cannot be turned off. The page addresses use upper-case ids
// (/ar/product/FZ-604/), so this function serves them straight from the
// lower-case file with a rewrite (200, the address bar keeps FZ-604). It used to
// 301 lower-case ids back to upper case; with Netlify's own redirect that made
// every product page bounce between the two spellings until the browser gave up
// ("too many redirects" on a reload or an opened link). ASSUMPTIONS A-36.
import type { Context } from "@netlify/edge-functions";

/**
 * Number of products in src/site/data/catalog.json. scripts/prerender.mjs fails
 * the build when this drifts from the catalogue, so a product added there can
 * never be 404'd here.
 */
const LAST_PRODUCT = 7016;

export default async function handler(req: Request, context: Context): Promise<Response | URL | void> {
  const url = new URL(req.url);
  const m = url.pathname.match(/^\/(en|ar)\/product\/([^/]+)\/?$/);
  if (!m) return; // not a product detail route — pass through untouched

  const locale = m[1];
  let id = m[2];
  try {
    id = decodeURIComponent(id);
  } catch {
    /* malformed escape → treated as unknown below */
  }

  const fz = /^fz-(\d{3,4})$/i.exec(id);
  if (fz) {
    const n = Number(fz[1]);
    if (n >= 1 && n <= LAST_PRODUCT) {
      const digits = String(n).padStart(3, "0");
      /** Where the page's file lives on Netlify: the id in lower case. */
      const file = `fz-${digits}`;
      // The file's own address → Netlify serves it.
      if (id === file) return;
      // The same id in other letters (FZ-604, Fz-604) → that file, at this address,
      // with no redirect (a redirect here is what looped; see the top of this file).
      if (id.toLowerCase() === file) return new URL(`/${locale}/product/${file}/${url.search}`, url);
      // Other digits for the same number (FZ-0604) → the canonical address, which
      // the line above then serves without any further redirect.
      return Response.redirect(new URL(`/${locale}/product/FZ-${digits}/`, url), 301);
    }
  }

  if (/^\d+$/.test(id)) {
    return Response.redirect(new URL(`/${locale}/products/`, url), 301);
  }

  // Unknown product: serve the SPA shell (renders the 404 page client-side)
  // but with a real 404 status + noindex so crawlers treat it correctly.
  const shell = await context.next();
  // Netlify answered with its own redirect (e.g. upper case → lower case): pass it
  // on, the next request comes back here in lower case and gets the 404 below.
  if (shell.status >= 300 && shell.status < 400) return shell;
  const headers = new Headers(shell.headers);
  headers.set("x-robots-tag", "noindex");
  headers.set("cache-control", "no-store");
  return new Response(shell.body, { status: 404, statusText: "Not Found", headers });
}

export const config = {
  path: ["/en/product/*", "/ar/product/*"],
};
