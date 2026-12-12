/**
 * The product edge function together with Netlify's own handling of a request,
 * followed hop by hop the way a browser does. Guards the "too many redirects"
 * loop (ASSUMPTIONS A-36): Netlify 301s a mixed-case static path to lower case,
 * so the function must never send a lower-case product address back to upper case.
 */
import { describe, expect, it } from "vitest";
import handler from "../netlify/edge-functions/seo-product-404.ts";

const ORIGIN = "https://freezone-iq.com";
const LAST = 7016;

/** Folders that hold an index.html after the build, as Netlify stores them (lower case). */
const FOLDERS = new Set(["/ar/", "/en/", "/ar/products/", "/en/products/"]);
for (const lc of ["ar", "en"]) {
  for (let n = 1; n <= LAST; n += 1) FOLDERS.add(`/${lc}/product/fz-${String(n).padStart(3, "0")}/`);
}

const redirect = (to) => new Response(null, { status: 301, headers: { location: to } });

/** Netlify's static layer: lower-case normalisation, then pretty-URL slash, then the SPA fallback. */
function staticLayer(url) {
  const { pathname, search } = url;
  const lower = pathname.toLowerCase();
  const asFolder = lower.endsWith("/") ? lower : `${lower}/`;
  if (FOLDERS.has(asFolder)) {
    if (pathname !== lower) return redirect(`${lower}${search}`);
    if (!pathname.endsWith("/")) return redirect(`${pathname}/${search}`);
    return new Response(`page ${pathname}`, { status: 200 });
  }
  return new Response("spa shell", { status: 200 }); // `/* /index.html 200`
}

/** One request through the edge function, then the static layer. */
async function serve(url) {
  const out = await handler(new Request(url), { next: async () => staticLayer(url) });
  if (out instanceof URL) return serve(out); // a rewrite starts a new chain (edge functions run again)
  if (out instanceof Response) return out;
  return staticLayer(url);
}

/** Follows redirects like a browser; `cached` holds redirects the browser remembers from earlier visits. */
async function visit(path, cached = {}) {
  let url = new URL(path, ORIGIN);
  for (let hops = 0; hops <= 10; hops += 1) {
    const remembered = cached[url.pathname];
    const res = remembered ? redirect(remembered) : await serve(url);
    const to = res.headers.get("location");
    if (!to) return { status: res.status, path: url.pathname + url.search, hops, body: await res.text() };
    url = new URL(to, url);
  }
  throw new Error(`too many redirects from ${path}`);
}

describe("product addresses on Netlify", () => {
  it("serves the canonical address straight away, with no redirect", async () => {
    for (const path of ["/ar/product/FZ-604/", "/en/product/FZ-001/", "/ar/product/FZ-7016/"]) {
      const r = await visit(path);
      expect(r).toMatchObject({ status: 200, path, hops: 0 });
      expect(r.body).toBe(`page ${path.toLowerCase()}`);
    }
  });

  it("serves every other spelling without bouncing", async () => {
    for (const path of [
      "/ar/product/FZ-604",
      "/ar/product/fz-604/",
      "/ar/product/fz-604",
      "/ar/product/Fz-604/",
      "/ar/product/FZ-0604/",
      "/en/product/fz-1000",
      "/ar/product/FZ-604/?from=wa",
    ]) {
      const r = await visit(path);
      expect(r.status, path).toBe(200);
      expect(r.hops, path).toBeLessThanOrEqual(1);
      expect(r.body, path).toMatch(/^page \/(ar|en)\/product\/fz-\d{3,4}\/$/);
    }
  });

  it("still lands on the page in a browser that remembers the old redirects", async () => {
    // The old function 301'd fz-604/ → FZ-604/; Netlify 301s FZ-604/ → fz-604/.
    const oldEdge = { "/ar/product/fz-604/": "/ar/product/FZ-604/" };
    expect((await visit("/ar/product/FZ-604/", oldEdge)).status).toBe(200);
    expect((await visit("/ar/product/fz-604/", oldEdge)).status).toBe(200);
    const netlify = { "/ar/product/FZ-604/": "/ar/product/fz-604/" };
    expect((await visit("/ar/product/FZ-604/", netlify)).status).toBe(200);
  });

  it("answers 404 for ids outside the catalogue, in any case", async () => {
    for (const path of ["/ar/product/FZ-7017/", "/ar/product/FZ-000/", "/ar/product/nope/", "/en/product/NOPE"]) {
      expect((await visit(path)).status, path).toBe(404);
    }
  });

  it("sends the previous catalogue's numeric ids to the product list", async () => {
    expect(await visit("/ar/product/123")).toMatchObject({ status: 200, path: "/ar/products/" });
  });
});
