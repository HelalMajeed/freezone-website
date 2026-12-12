# ASSUMPTIONS — Global Launch Sprint (2026-06-10)

Production-grade assumptions made where the mission and repository reality diverge,
or where information was missing. Each is reversible; flag any you want changed.

## A-1 · Admin auth direction (reverses commit 06f25c6)
**Context:** Commit 06f25c6 (owner-requested at the time) removed password login UI and
made `/dashboard` passwordless when `ADMIN_DIRECT_LOGIN=true` — including production.
Today's mission + today's CLAUDE.md explicitly demand the opposite: admin at `/admin`
behind a phone+password login screen, "security comes from the auth layer."
**Assumption:** The newest instruction wins. We restore a credentialed login at
`/admin` (phone **or** email + password), and `ADMIN_DIRECT_LOGIN` becomes
**non-production only** (fail-closed `403` when `NODE_ENV=production`), preserving
local-dev convenience. Existing admins log in with their email until a phone is set.

## A-2 · DB-backed sessions instead of JWT
The mission asks for JWT access (~15m) + refresh tokens. The codebase already has
revocable, opaque, DB-backed sessions (hashed tokens, httpOnly/Secure/SameSite
cookies, lockout, rate limits) — deliberately chosen over JWT for instant revocation.
Swapping to JWT would *weaken* security (no mid-session revocation/lockout) and risk
breaking 79 guarded route files mid-sprint. **We keep DB sessions** for admin and use
the same pattern for the new customer accounts (`CustomerSession`). The mission's
intent (secure, expiring, revocable auth) is met: fixed expiry (7d admin / 30d
customer) + instant revocation. *(Corrected 2026-06-11: an earlier wording claimed
sessions "slide"; they do not — fixed expiry, which is stricter.)*

## A-3 · SEO approach: extend build-time prerender, no runtime HTML server
No server renders HTML in production (Netlify static + Fly JSON API). Introducing
Express HTML middleware would not be exercised by the real deploy path. We extend the
existing prerender (`freezone-web/scripts/prerender.mjs`) to category/brand routes and
fix delivery via `_redirects`/`_headers` in `freezone-web/public/` (the root
`netlify.toml` is verifiably dead config under the current `actions-netlify` deploy).
**Consequence:** real HTTP 404 for *arbitrary* unknown slugs is impossible on a static
host with an SPA catch-all; mitigated by client 404 + `noindex` + prerendered real
routes. Documented in SEO_NOTES.md.

## A-4 · Scrypt stays (mission says bcrypt ≥10)
Live hashing is scrypt (N=16384, r=8, p=1 — OWASP-acceptable) with timing-safe verify,
used by all existing admin hashes. Switching to bcrypt would add a dependency and a
dual-verify path for zero security gain. Customer accounts reuse the same helpers.

## A-5 · Per-governorate shipping fees live in `SiteConfig.shippingFeesJson`
A `{ provinceCode: feeIQD }` map keyed by the canonical 18 codes in
`src/lib/iraq-provinces.ts`, falling back to `standardShippingFee` for missing keys;
`freeDeliveryThreshold` still applies. Defaults seeded: Baghdad 5,000 IQD, all other
governorates 8,000 IQD (mission's suggestion). Editable in admin Settings.

## A-6 · Payment methods allowlist (existing stored values kept)
Server-side allowlist: `cod`, `zaincash`, `qicard`, `visa`, `master`, `store_pickup`
(set already stored by the live checkout — renaming would corrupt order history).
FIB is added as `fib` behind the adapter. ZainCash/QiCard/FIB/card adapters throw
`NotConfiguredError` unless their env keys are present; checkout shows them disabled
with a "coming soon" badge when unconfigured. COD and store-pickup are fully enabled.
`Order.paymentStatus` (`unpaid|paid|refunded`) is a new string field defaulting to
`unpaid`, following the codebase's string-enum convention (not DB enums).

## A-7 · Demo product seed is separate and additive
`prisma/seed.ts` is wipe-and-reseed and intentionally seeds zero products (production
catalog comes from the GlobalIraq importer). We add a **separate, idempotent**
`seed-demo-products.ts` (24+ bilingual products, local placeholder images) gated to
non-production, never wired into the default `db seed` chain that the entrypoint
might touch. Fresh local envs get a convincing store; production data is untouched.

## A-8 · `/dashboard` URLs keep working
Canonical admin path becomes `/admin/*`; all `/dashboard/*` URLs 301-redirect (client)
to their `/admin/*` equivalents so bookmarks, notification deep-links (`href:
/dashboard/orders/…`), and docs don't break. Server API paths (`/api/dashboard/*`)
are unchanged — only the frontend route prefix moves.

## A-9 · Customer accounts are optional, guest checkout untouched
Real phone+password register/login replaces the fake OTP UI. Orders link to a
`customerId` only when signed in; the existing guest flow (name+phone inline) is the
unchanged default. Wishlist/compare stay client-side (P2 for backend persistence).

## A-10 · No deployment from this sprint
`.claude-state.md` says deployment is performed by a human, and pushing `main`
auto-deploys via GitHub Actions. All work stays on `feat/global-launch`; FINAL_REPORT
includes the deploy checklist. Nothing is pushed to `main` by the sprint.

## A-11 · Iraqi phone format
`^07[0-9]{9}$` (11 digits) for customers and reviews, normalizing Arabic-indic digits
(٠٧…) and stripping spaces/dashes before validation. Admin login accepts email or
phone in one identifier field.

## A-14 · `.env.example` files cannot be edited from this environment
The session permission policy denies read/write on every `.env*` path, including
the example files. All new env vars are documented in
`docs/ENV_VARS_GLOBAL_LAUNCH.md`; the owner copies those blocks into
`freezone-api/.env.example` and `freezone-web/.env.example` (and should delete the
stale secret-link paragraphs in `deploy.env.example` that contradict A-1).

## A-15 · Category tree: four legacy top-levels not re-parented
Mission §4B nests Components/Monitors/Printers under Computers and the CCTV
family under Security & Surveillance. These slugs predate the sprint, carry live
products and live URLs, and re-parenting them would change live page composition
and homepage strips. They remain top-level siblings; all other mission children
(27) are seeded with `parentId`. Re-parent later via the admin Categories form +
redirects if desired (`docs/CATEGORY_TREE.md`).

## A-16 · zod scope on admin writes
Mission 3.4 says "zod on every endpoint". Every **public** write and every
**new** admin route is zod-validated; the highest-risk legacy admin writes
(coupons create/update, orders PATCH, products create) were formalized with zod
in the ship run. The remaining legacy admin writes keep their existing careful
manual validation — they all sit behind session+RBAC guards and audit logging,
and rewriting ~30 working routes mid-ship would violate the minimal-diff rule.

## A-17 · Legacy upload images stay jpg/png
The image pipeline (uploads + demo seed) is WebP end-to-end with responsive
variants. 43 pre-sprint committed files under `freezone-api/public/uploads/`
remain jpg/png; converting them requires touching production `ProductImage`
rows. Accepted as legacy (P2 cut per mission §7).

## A-18 · Storefront default language flipped to Arabic
Mission 3.3 and CLAUDE.md define Arabic as primary. The storefront previously
defaulted to `/en`; the ship run flips the root/unknown-path redirects and i18n
default to `ar`, persists the visitor's explicit language choice (localStorage)
and honors it on `/`. Existing `/en/*` URLs, prerendered shells, and hreflang
alternates are unchanged; `x-default` continues to point at the `en` variant
(international audience), which is an SEO judgment call, not an oversight.

## A-13 · MISSION.md materialized from the inline spec (2026-06-11)
The recovery run instructed "read MISSION.md at the repo root", but no such file
existed — the mission was only ever delivered inline (identically, twice). The
inline spec has been committed verbatim as `MISSION.md` so audits and subagents
reference one canonical document. If the owner's intended MISSION.md differed,
diff it against this file and re-run the SPRINT_STATUS audit.

## A-12 · Analytics env names
`VITE_GA4_ID` and `VITE_META_PIXEL_ID` (mission naming). Loaders are no-ops when
unset; events: `page_view`, `view_item`, `add_to_cart`, `begin_checkout`, `purchase`.

## A-19 · Phase-1 bootstrap trim — full catalog removed from storefront-bootstrap (2026-06-20, branch `perf/server-side-product-listing`)
`GET /api/ssr/storefront-bootstrap` no longer returns `catalog.products`. The
customer browser must never receive the whole catalog. Consumers were migrated
to lightweight server-driven data first, then `products` was deleted (the TS
compiler confirmed zero references). Decisions/assumptions:
- **Home rails** read capped server collections (`catalog.collections` —
  featured/newest/onSale ≤16/≤16/≤12 + bestSellers + `hasNew`) computed by
  `getHomeCollections` (60s-cached). Tabs/featured/PDP-related/landing/wishlist/
  compare browse via the paginated `/api/ssr/catalog/products`,
  `/api/ssr/catalog/products/by-ids` (id cap 100), and `/api/ssr/product/[id]`.
- **Brand badges** are now server-computed per category: `queryCatalogProducts`
  returns `brandCounts` (one index-only `groupBy`, by category membership only —
  matches the old client `collectBrandCounts`). `FilterSidebar` prefers them.
- **PC builder is a documented temporary exception:** it lazy-loads the full
  lean catalog from the new `GET /api/ssr/pc-build-catalog` ONLY when the wizard
  mounts on `/pc-build` (never in bootstrap). Follow-up: replace with a curated
  PC-part feed so even `/pc-build` stops loading the whole catalog.
- **Catalog-dump safeguard:** `pageSize` stays clamped server-side to `[1,100]`
  (default 48); a huge `?pageSize` can never pull the whole catalog in one page.
- On a cold listing API failure the page shows an explicit bilingual error+retry
  (the full-catalog in-memory fallback is gone, so there is nothing to dump).
- Scope guard: local checkpoint commits only on this branch (no push/deploy);
  the untracked `freezone-dashboard/` and `reports/` folders were never staged.

## A-20 · Home page v2 — fixed design replaces the CMS-driven home (2026-11-25, branch `feat/homepage-v2`)
Owner decisions (asked): the whole new homepage goes live; product rows read the
live catalogue; ship by branch + PR; hero banners are fixed (not admin-managed).
Assumptions made while porting the design canvas:
- **Header/footer unchanged.** The canvas header/footer were mock chrome with
  placeholders; the live NavBar/Footer (real contact data, cart, locale) stay.
- **Category mapping** (resolved against the live category list at runtime; a
  missing slug falls back to `/products`, a missing/empty row is hidden):
  cards cctv→`cctv`, computers & laptops→`computers`|`laptops`, gaming→`gaming`,
  networking→`networking`, smart home→`smart-home`, power→`power-solutions`;
  rows `laptops`, `routers`|`networking`, `cctv`; promo pictures `networking`,
  `accessories`, `alarm-systems`|`security`, `power-solutions`.
- **Rows show in-stock products only**, 5 per row, server default sort.
- **Projects banner CTA** links to `/contact` (no quote form exists yet).
- **Hero banners are not links** (as designed).
- **Fonts** follow the storefront (IBM Plex Sans Arabic / Inter), not the
  canvas's Tajawal — no external font is added.
- **Admin impact:** home CMS sections and hero slides no longer affect the home
  page. The old components stay in the repo; rollback = revert the PR.

## A-21 · Whole storefront replaced by the static design site (2026-11-25, branch `feat/homepage-v2`)
Owner decisions (asked): replace the site "with the design as it is" — home and
product pages only, knowing online ordering, sign-in and order tracking go away;
carry the new 586-product catalogue with its new prices; preview first, merge on
the owner's go. Supersedes the header/footer, row-data and font points of A-20.
Assumptions made while building it:
- **Static catalogue, live data untouched.** "Replace with the new 586" is done on
  the storefront only: the 586 products ship as `freezone-web/src/site/data/*.json`
  + `public/catalog/*.webp`. Nothing was deleted or changed in the production
  database (its ~1,500 products are simply no longer shown). Deleting live data is
  a separate, destructive step that needs its own explicit confirmation (rule §9.6).
  Consequence: storefront products/prices change by editing those files and
  deploying, not from the admin panel.
- **Only selling prices** are in the shipped data; supplier cost figures never
  leave the working files (a test guards the JSON keys).
- **Cart = list + WhatsApp.** The design's cart is a counter with no checkout. So
  it is not a dead button, the cart is a panel listing the chosen products and
  total, with one action: open WhatsApp with the list typed in. No order is stored
  anywhere and nothing is simulated (rule §9.5).
- **Contact details need the owner's confirmation before go-live:** WhatsApp
  `+964 774 222 2377` (the default already in `freezone-api/src/lib/site-public.ts`
  and the old footer) and the address "شارع الزهور، مجاور أزياء دلير" (given by the
  owner for the new showroom; English form is a transliteration). Both live in
  `src/site/contact.ts` / `Site.address`.
- **Header:** the design's account icon is left out (no accounts); a language
  switch and a "Products" link are added; the four design links jump to parts of
  the home page. **Footer:** design links with no page behind them (About, Track
  order, Shipping, Returns) are left out; "Contact us" opens WhatsApp.
- **Links without matching products:** the "Power & solar" card and the
  "computer accessories" / "solar" promo pictures open the full product list — the
  catalogue has no such products yet.
- **English:** names come from the supplier lists; laptop specification lines are
  built from the same fields as the Arabic ones.
- **Fonts:** Tajawal (self-hosted, 400/500/700/800) for Arabic and Inter for Latin,
  as on the design canvas.
- **Retired addresses:** `/category/*` and `/brand/*` → product list; about,
  contact, policies, cart, checkout, account pages → home (`public/_redirects`);
  old numeric product ids → product list (edge function). Their code stays in the
  repo, unrouted. `seo-catbrand-404.ts` is removed (it validated landings that no
  longer exist). `/sitemap.xml` is now a static build output, not an API proxy.
- **Rollback:** revert the merge commit — no database or API change is involved.

## A-22 · Home page: short banner, cards on the first screen (2026-11-25, branch `feat/home-short-banner`)
Owner resized the design by hand (banner 1440 × 325, brand logos moved under the
section cards) and asked for the banner pictures, the bottom overlaps and
responsiveness to be fixed, then to push and merge.
- **Banner shape by page width:** 3:1 on phones, 3.6:1 from 700 px, 1440 × 325
  from 1024 px (the owner's size). The six banners remain 3:1 sets, centred and
  never stretched; each background was widened by 760 px per side from its own
  edges (reflected or pulled, then softened) to fill the sides.
- **Order:** banner → "shop by section" → brand logos → product rows.
- **Header** is 63 px tall as the owner set it. **Promo pictures** stay two per
  line down to tablet width.
- The fixed pixel heights the canvas editor had added are not carried over — the
  site was already fluid.

## A-23 · Storefront finished end to end, everything interactive (2026-11-28, branch `feat/storefront-interactive`)
Owner asked to "finish the website end to end and make everything interactive".
Read as: complete the live static storefront (A-21) — not the design canvas, and
not a return to the API checkout.
- **Ordering stays on WhatsApp, now with an order form.** New `/checkout` page:
  name, mobile number, governorate + address or pickup from the showroom, notes →
  one WhatsApp message to the store → "press send" screen → thank-you screen that
  empties the cart. Nothing is posted to the API; there is no payment step.
  Orders saved in the admin panel would need the 586 products loaded into the
  database and API deploys working again (Fly.io billing) — a separate job.
- **No delivery fee, delivery time, warranty or returns text is shown.** The old
  policy and FAQ copy (`src/lib/policy-content.ts`, `faq-content.ts`, `FAQ.*`
  strings) disagrees with itself (1-year vs 2-year warranty, 7 vs 30 days) and
  describes features this site no longer has, so it was not republished. The
  order page only says the store confirms availability, delivery and payment on
  WhatsApp. Policy pages wait for the owner's terms.
- **New pages:** `/checkout` and `/wishlist` (personal, noindex, not in the
  sitemap) and `/contact` (prerendered, in the sitemap): contact details, a
  question / project-quote form that writes the WhatsApp message, and "how
  ordering works". No map and no opening hours — neither is known.
- **Banner and brand links:** banners open the matching products; "Custom
  Servers" opens the quote form and "Epson" a question to the store, because the
  catalogue lists neither. Brand logos without products (Grandstream, Epson,
  PlayStation) open a question about that brand instead of doing nothing.
- **Saved in the visitor's browser only** (`fz-site-prefs-v1`): favourites,
  recently viewed, recent searches, and the order form's details for next time.
- **Search matches every word in any order** and treats أ/إ/آ/ا, ة/ه, ى/ي and
  Arabic-Indic digits as the same; the product list gained sort (price, new
  first), five price ranges and "available only".
- **Fixed on the way:** buttons were rendering at normal weight because a shell
  rule outranked their own (now `:where`); panels over the page moved out of the
  page's size container so `position: fixed` measures from the screen in every
  browser.
- **Rollback:** revert the merge commit — no database or API change is involved.

## A-24 · Hosting: web releases no longer depend on Fly (2026-11-28, branch `fix/hosting-pipeline`)
Owner asked to "solve the hosting problem". Found with the new read-only
`ops-fly.yml` actions (`status`, `health`) and the workflow history:
- **Fly account has unpaid invoices.** Since at least 2026-11-25 Fly refuses every
  deploy, and on 2026-11-28 it refused an explicit machine start ("your account
  has overdue invoices"). The API machine still woke for a visitor at 11:08 UTC
  that day and stopped again when idle; it runs the 2026-07-03 build. Only the
  owner can settle the invoice — no agent action can.
- **What sits on that account:** the API app, its `uploads_data` volume and the
  Postgres app `freezone-website-pg` (orders, customers, the API catalogue).
  The public storefront does not: it is static on Netlify and calls no API.
- **Decision taken here:** `deploy-production.yml` runs on API changes only
  (`freezone-web/**` and the workflow's own path removed from the trigger). A
  web release therefore shows only CI, and is green or red on its own merits.
- **Not changed:** the backup workflow. It has failed since 2026-06-11 because
  the repo's Fly token cannot see the Postgres app (known as #44, owner-blocked)
  and has been disabled by GitHub since 2026-09-01. There is no database backup
  outside Fly. Fixing it needs an owner secret (org-scoped Fly token, or
  `DATABASE_URL_PROD` + `BACKUP_GPG_PASSPHRASE`); the repository is public, so
  an unencrypted dump must never be uploaded as an artifact.
- **Open, owner's call:** pay Fly and keep the backend, move API + database to
  another host, or retire the backend (the storefront does not use it).

## A-25 · Home page rebuilt as a scroll-led showcase (2026-12-10, branch `feat/showcase-home`)
Owner linked a motion-design showcase site and asked for the FreeZone website to be
"like this, but in the FreeZone visual identity".
- **Read as:** the home page takes that kind of structure and motion — a full-screen
  opening, large type that animates in, a short "who we are", numbered lists, a few
  featured items, big crossing lines, a closing call — and the rest of the store
  (list, product, cart, order, contact) keeps its pages and gains the same eased
  scrolling. Identity is FreeZone's: white / black / red `#C90000`, the logo's Z,
  Inter + Tajawal. Nothing of the reference's code, wording or pictures is used.
- **The reference could not be viewed.** The workspace network and the browser
  extension's site permissions both refuse that address, so the work is based on
  the page's text and its author's own description (motion library + smooth
  scrolling, focus on motion design). Layout details are therefore FreeZone's own;
  a closer match needs screenshots from the owner.
- **Content is real:** sections, brands, counts and the four "latest" products come
  from the static catalogue; no invented figures, clients or awards. Where the
  reference lists deliveries and recognitions, this page lists brands and states
  that FreeZone is the Aswar dealer for Salah al-Din — **the owner's statement,
  to be confirmed by him before merge**, as are the new headline and slogans.
- **Motion:** framer-motion (already installed) and Lenis (new dependency, ~6 kB gzipped,
  loaded only with a mouse or trackpad). "Reduce motion" turns all of it off.
- **Kept:** the header/footer anchors `#categories`, `#brands`, `#offers`,
  `#solutions`; SEO head tags, the prerendered shells and the sitemap (no new route).
  `src/components/home-v2/` stays in the repo, not rendered.
- **Fixed on the way:** the header was meant to stay on screen but did not —
  `#root { overflow-x: hidden }` made it a scroller, which cancels
  `position: sticky`. Now `overflow-x: clip` (`src/theme/mobile-layout.css`); this
  also applies to `/admin`, where it only affects sideways clipping. Links to a
  section of the home page from another page could stop short while the page was
  still loading; they now land on the section.
- **Rollback:** point `src/pages/HomePage.tsx` back at `home-v2/HomeV2`, or revert
  the merge commit — no database or API change is involved.

## A-26 · Home page reworked as a film: full-screen scenes, pictures instead of text (2026-12-10, same branch)
Owner's verdict on the first pass (A-25): "very ugly" — he wants the animation of
the current home's banners "or even more", "like a video", a big background like
the reference, "everything visual" instead of text.
- **Read as:** keep the scroll-led idea, drop the reading. The hero is the six
  existing brand films (the motion he likes) on one wide screen in a dark hall that
  fills the first screen; the rest is full-screen scenes the scroll plays — the Z
  gate, the sections as posters moving sideways, a moving wall of product photos,
  brands as logos, the Aswar stage, the projects photo, the closing. Words are down
  to names, numbers and buttons (the intro paragraph, the quote, the text lists and
  the slogans block are gone). His own earlier choices are kept: brands as logos,
  not text; little content on screen.
- **The films are shown whole, not cropped to fill the screen.** They are 3:1
  compositions with products out to both edges; filling a 16:10 screen would cut
  the outer products off. Instead the film runs the full width and its own set,
  blurred, fills the screen above and below it (and is mirrored under it). On a
  phone the film is shown larger than the page and the view travels across it.
- **No new pictures or video could be generated** (both image/video tools connected
  to this workspace have no credits), so every picture is one the site already
  had: the films' layers, the four section photos, the projects photo, the
  catalogue photos and the logo files. Real video backgrounds remain possible later.
- **Logos:** catalogue brands that have a usable logo file in the repo show it; the
  others (CMX, Acer, Microsoft, GIGABYTE, Atlantic, Wanglu, Longse) are set in type
  until a file is added. Grandstream, Epson and PlayStation stay as "ask us" logos, as on
  the previous home.
- **An opening curtain** (about a second, once per visit, never with "reduce
  motion" or on a link to a section) covers the moment the home page's code is
  arriving. It delays the first picture by that second — accepted for the effect.
- **The logo's Z was redrawn smooth** for use at screen size (`ZMark.tsx`); the
  header and footer logo files are unchanged.
- Still for the owner to confirm before merge: the Aswar dealer line, and the
  two phrases on the tapes ("Electronics & solutions" — his own wording from the
  ads — and "Everything tech in one place").

## A-27 · Home page, third pass: the page as camera footage, dark throughout, and "Play the film" (2026-12-10, same branch)
Owner's verdict on A-26: still not enough — "make everything visual and everything
animated and moving … like a video and cinematic view, I want something impressive."
- **Read as:** more of the screen given to moving pictures, a darker, more
  film-like page, and the page able to play by itself. The reference site still
  could not be opened from here, so this is again built from his words.
- **One idea to hold it together:** FreeZone sells cameras, so the page is shown as
  a camera's footage — a viewfinder with a red recording light and a running clock
  over the opening scene and the projects photo. Its lettering ("REC", "CAM 01") is
  decoration in Latin letters in both languages, like a real viewfinder.
- **The films are now cropped** (A-26 kept them whole): each fills about 80% of the
  screen's height, which makes it wider than the page, and the camera moves over it
  once and rests where that film's lettering is. With "reduce motion" each film is
  whole and still, as before.
- **The home page is dark from top to bottom** except the brands band (logo files
  are made for a white ground). The sections reel became a dark gallery with lit
  posters; the second tape is white instead of black.
- **The header is dark on the home page only** (clear over the opening scene, dark
  glass after), with the white logo that was already in `public/site`. Other pages
  keep the white header. This touches the shared header (`SiteHeader.tsx`,
  `site.module.css`): one extra logo image and one block of rules keyed on a flag
  the home page sets.
- **"Play the film"** scrolls the page by itself (about a third of a screen a
  second) and stops the moment the visitor does anything. It never starts on its
  own. Two new strings in both languages: play / stop.
- **Moving backgrounds are drawn, not filmed:** red smoke behind the closing scene
  is a small WebGL drawing; the AI video tools on the account still have no
  credits, so no new footage was generated.
- **Fixed on the way:** the films were being rebuilt — and all their movement
  restarted — on every redraw of the opening scene (at each cut the outgoing film
  went blank; moving the mouse onto the chapter bar restarted the current film).
  This was already so in A-26.
- Still for the owner to confirm before merge: the Aswar dealer line and the two
  tape phrases (unchanged from A-26).

## A-28 · Home page, fourth pass: every block a card that plays, like the live site's section cards (2026-12-10, same branch)
Owner's verdict on A-27: "not like that — I want something more interactive and
more like a video; go check the current one (freezone-iq.com) and how the cards
are moving like a video."
- **What he pointed at:** the six "shop by section" cards of the live home, each
  a looping product scene (generated, `home-v2/generated/sectionScenes.ts`). The
  live site could not be opened from the workspace; its code is `main`, which was
  built and run locally to watch those cards.
- **Read as:** "like a video" means things that play by themselves in loops, not
  things the scroll moves; "interactive" means cards that answer the pointer.
  A-26/A-27 had replaced exactly those cards with still posters on a pinned,
  scroll-driven reel.
- **So:** the pinned reel and its Z gate are removed. The six section cards are
  back, larger, with their scenes; and a second block in the same look, "Now
  showing", gives every section of the catalogue a card that plays its own
  products (photo, brand, name, price), using the owner's picks from the live
  home's product rows where there were some.
- **Interaction:** the card under the mouse leans and has the floor (the others
  step back); a reel waits while the pointer is on it, and can be stepped by its
  marks, arrows or a swipe; a click opens the section or the product.
- **The page is light again** (white, the live cards' grey ground) with the dark
  scenes — hero, product wall, Aswar, projects, closing — as contrast. The header
  is the usual white bar, clear only over the opening scene (A-27 had made it
  dark on the whole home page).
- **Nothing is pinned any more:** the Aswar scene plays by itself each time it
  comes on screen instead of following the scroll.
- Kept from A-27: the large hero films with their camera moves and viewfinder,
  "Play the film", the cuts, the smoke behind the closing scene, and the fix that
  stops the films being rebuilt on every redraw.
- The "Power & solar" card opens the whole product list, as on the live site (the
  catalogue has no such products yet). Prices shown in the reels are the
  catalogue's selling prices.
- Still for the owner to confirm before merge: the Aswar dealer line and the two
  tape phrases (unchanged).

## A-29 · Home page: the new card blocks animated throughout (2026-12-10, same branch)
Owner, on A-28: "for the new sections you have added animate everything and make it
moving like a video."
- **Read as:** the "Shop by section" and "Now showing" blocks (and the brands block
  beside them) should never sit still, and should open like a video rather than
  simply be there.
- **Opening:** each block plays once when it first comes on screen — red then
  black panels wipe off its cards one after another (the cut of the hero films),
  the cards settling into place.
- **Always moving:** a highlight walks from card to card (lift, red outline, a
  glint of light) like a playhead; behind each heading the block's title drifts by
  in big outlined letters; the brand count counts up.
- **Product reels:** every product change is a cut (black and red bars), the new
  product arrives one of four ways in turn, and the price rolls to the new price.
- **Interaction kept first:** with the mouse on the cards the walking highlight
  steps aside, and a reel waits while it is pointed at. A section jumped past by a
  link opens when the visitor scrolls back to it.
- With "reduce motion" none of this plays: cards simply in place.

## A-30 · Home page: the opening banner as a security-camera recorder (2026-12-11, same branch)
Owner, on the banner: "it's not well animated, it's bad — make it full animations,
moving, effects; I want to see something more creative."
- **Read as:** the large single film with a camera pan (A-27/A-28) was still one
  picture sliding; he wants the banner itself to be a piece of motion, not a frame
  around the films.
- **The idea, from what the showroom sells:** the banner is the screen of a
  security-camera recorder. It opens on the multi-camera view — the six brand films
  playing at once, each screen switching on like a monitor — then a red target
  picks one and the camera zooms into it to full screen. From there it either
  switches channel through static or zooms back out to the wall and picks the next.
  Labels on the screens (CH01, REC/LIVE, brand name) are in Latin letters in both
  languages, like a real recorder's overlay.
- **Interaction:** every screen on the wall is a button into that film; the marks,
  arrows, swipe and arrow keys change camera; a new grid button ("All cameras" /
  "كل الكاميرات") goes back to the wall; the full-screen film still opens what it
  shows. The pointer on the wall or the controls holds it.
- **Weight:** all six films are on the first screen at once, which is what the
  page already loaded within its first seconds (about 1.5 MB of pictures in all);
  behind the full-screen camera the wall's films are paused.
- **"Reduce motion":** the wall alone, still, each screen a link to what it shows.
- The previous home's six cut effects between banners are no longer used here
  (the zoom and the channel switch take their place); they stay in the generated
  files for `home-v2`.

## A-31 · Home page: back to one film at a time, with far more motion and effects; no recording look (2026-12-11, same branch)
Owner, on A-30: "I don't like the grid in the top banner — make it like before, but
each one animated more and more, faster, moving better, much more animations and
effects; use your best video skills; don't put recording stuff or red dot; enhance
the design."
- **Undone:** the camera wall, the zoom and the channel switch (A-30); the banner is
  again one film at a time with the six generated cuts.
- **Faster:** a film every 3.8 s (was 4.6 s); the camera's move over each film takes
  3.3 s.
- **On every cut:** a zoom punch with a slight roll, a white flash, light streaks
  rushing across (every third one red), a burst of sparks from the middle, and the
  film's name flying through, glowing in the film's own colour.
- **While a film plays:** the camera moves over it and settles; a lens flare and
  then a glint cross the picture; coloured light leaks in at the corners; the
  film's 3D layers turn with the mouse, so nearer things move more than the set.
- **Each film has its colour** (cyan for Sunell, pink for ROG, blue for Aswar and
  Epson …), used for its light.
- **No recording look anywhere:** the viewfinder (REC, red dot, clock, camera
  number) is gone from the banner and from the projects photo, and the red dot
  beside "Now showing" is gone too.
- The flying name is the brand name in Latin letters in both languages, as on the
  films themselves.

## A-32 · Our work and graduation projects: on the home page and on a new projects page (2026-12-11, same branch)
Owner: "add our works like OORR AI and PayWell and Radiant etc at the end, make an
incredible design for that, and also add them in the projects section; also add there
that graduation projects are ready for university students; prepare that page
perfectly."
- **Which works:** the ones the owner's own public pages show — OORR AI (oorr.ai),
  PayWell (radiant-iraq.com/hackathon), Radiant (radiant-iraq.com), the OORR API
  (radiant-iraq.com/docs/oorr), Quantum Minds (radiant-iraq.com/quantum-minds) and
  FreeZone itself (its public repository) — plus "business systems" (cashier / point of
  sale, invoices, dashboards), which has no public page and links to WhatsApp.
  Projects still in development and not public (the games, Khadamaty, QADAM, ChatQ…)
  are left out until the owner names them. Every line about a work is taken from
  those pages or from what the owner has said about it; nothing is claimed beyond
  that (e.g. OORR's textbook citations are not claimed, because its API docs say
  retrieval is off).
- **Pictures:** re-hosted from the owner's repositories (`radiant`, `oorr-ai`) as WebP
  in `public/works/`: the Radiant and Quantum Minds marks, PayWell's dollar, the OORR
  API docs screenshot. The PayWell page's screenshots carry another company's name
  and are not used. OORR has no logo file, so its name is set in type.
- **"At the end":** a new home scene after the projects photo and before the finale —
  a turning deck of screens, each playing a little film of its work, over a living
  network; then a red band for graduation projects.
- **"The projects section … that page":** a new page, `/ar/projects/` and
  `/en/projects/`, which the header, phone menu and footer item now open (it used to
  scroll to the home page's projects photo; that photo stays, with a button to the
  page). Three chapters: systems for sites (the earlier projects content, with the
  catalogue's sections), the software we built, and graduation projects. Prerendered,
  in the sitemap, both languages.
- **Graduation projects:** eight fields (AI, web systems, mobile, cybersecurity, IoT,
  networks and surveillance, data, games), what the student gets, four steps, and a
  form that writes the request out for WhatsApp (fields, university and department,
  idea). No prices or turnaround times are stated: "we agree the scope, timeline and
  price before we start". The offer is worded as building the project *with* the
  student and explaining every part until they can present and defend it.
- The header item's label is now "Projects / المشاريع" (was "Project solutions"),
  since the page covers more than site systems.

## A-33 · Catalogue: every product of Global Iraq and Al Nabaa, +20 % then +5 %, no repeats (2026-12-11)
Owner: "go to globaliraq.iq and store.alnabaa.com/ar, get all products with all images, no
repeated items, add 20 % on the prices, ignore discounts."
- **Source:** both stores' public Shopify product lists (`/products.json`, English and
  `/ar/` Arabic titles and descriptions) and every picture, fetched on 2026-12-11:
  Global Iraq 1,277 products, Al Nabaa 2,394.
- **Price:** the regular price — when a store shows a discount, the price before it (the
  higher of price and compare-at) — × 1.20, rounded **up** to the next 500 IQD. Products
  with no price (0) or a "contact us for the price" placeholder are left out (31).
  A product whose variants have different prices becomes one entry per price; variants
  at the same price (colours) stay one entry.
- **No repeats, in this order:** (1) products FreeZone already sells — matched on the
  existing product's model code as a whole word of the title, with the same brand — are
  left out and FreeZone's own entry stays (258); (2) the same product twice in one store
  (same title once colours are set aside) and the same product in both stores (same brand
  and the same model code used by at most two products in each store, with no difference
  in capacity, size, lens, wattage… or in Pro / Plus / Max / Ti / DDR4-DDR5 / box-tray)
  are kept once — **the cheaper copy** (owner's choice) (156). Different configurations
  of a model (RAM, SSD, lens, speed) are different products and all stay.
- **Result:** 3,450 new products, FZ-587 … FZ-4036 (ids now reach four digits; the edge
  function, prerender and picture script accept them).
- **Owner, same day (later):** "remove the label of unavailable products and add 5 % on
  the products you added, on the new website." So the imported products carry no
  out-of-stock label (the stores showed 125 unavailable), and their prices are the
  +20 % prices × 1.05, rounded up again to 500 IQD — about +26 % on the stores' regular
  prices. The import now lives on the new website's branch (feat/showcase-home, with the
  projects page), not on a separate branch from main. FreeZone's own 4 out-of-stock
  products (FZ-109, FZ-434, FZ-437, FZ-458) keep their label.
- **Sections:** the stores' product types are mapped onto FreeZone's sections; 12 new
  sections (PC components, storage & servers, peripherals, monitors & displays, printers
  & office, power, accessories & cables, radios & communication, tools & test equipment,
  education & STEM, gadgets & cameras, software) and new types inside the existing ones.
- **Names and specs:** English and Arabic names come from each store's own titles, cut
  before the spec list when a title runs past 80 characters; the specification lines
  come from the product descriptions in both languages (up to 14 lines). Brands are
  spelled one way each (FreeZone's spelling where it already has the brand).
- **Pictures:** all of them, as on the existing products — 640 px squares on white, plus
  a 320 px copy of the first; a picture repeated within a product is kept once (20,602
  pictures, ~390 MB). Products now carry `pics` and the product page shows a gallery.
- **Storefront changes the size needed:** the product list is grouped by section (then
  by type inside a section) instead of by brand, shows the 15 biggest brands with a
  "more brands" button, and the sections menu scrolls; spec lines load 100 products at
  a time instead of one file for all.


## A-34 · Catalogue: VLAN Store, Karada Store and Ardunic, no repeats (2026-12-12)

- **Owner:** "add all these items and add 150% on the current prices" (ardunic.com);
  karadastore.iq "this store too and add 15% and ignore all phone devices and tablets
  and ipads"; vlan.store "and 5% on their products"; "if there is repeated items that
  currently found in our store ignore them".
- **Prices:** each store's regular price (an offer price is ignored, as in A-33) ×
  2.5 for Ardunic ("+150 %", read like A-33's "+20 %"), × 1.15 for Karada, × 1.05 for
  VLAN, rounded up to 500 IQD.
- **Left out:** every product Karada lists under Mobile Phones or Tablet Devices (137),
  and from all three stores any other phone, tablet or iPad by name (their accessories
  stay); products FreeZone already sells — the same model code with the same brand, or
  the same name once brand, colours and generic words are set aside (196); and products
  in two of the new stores, or twice in one, kept once — the cheaper copy (304).
- **Ardunic:** its own server only lists 20 products per section to a visitor; the rest
  load from its API, which this import did not use. So its products are the ones its
  public pages show (99 kept of 102). The rest can be added later the same way.
- **Result:** 2,980 new products, FZ-4037 … FZ-7016 (VLAN 1,477, Karada 1,404,
  Ardunic 99), 6,800 pictures (640 px squares on white, plus 320 px of the first), no
  out-of-stock labels (as A-33).
- **Sections:** a new section, Gaming & Consoles (consoles, video games, gaming
  accessories); new types: development boards, sensors, modules & displays, electronic
  components, motors & robotics, prototyping & soldering (Education & STEM), satellite &
  streaming (Accessories), alarm systems (Smart Home). Everything else maps onto the
  existing types by the store's category and the product's name.
- **Names and specs:** Karada has Arabic and English names and descriptions. VLAN's names
  are English model names: the Arabic name puts what the product is in front (e.g.
  "كاميرا مراقبة …"); spec lines come from its Arabic spec table and description, the
  English lines from its brand, model and the table's English values. Ardunic's names are
  Arabic: the English name comes from the product's address; Arabic spec lines from its
  description. Lines about the other store's warranty, address or contacts are left out.

## A-35 · Storefront search and filters (2026-12-12)

- **Owner:** "make perfect and user friendly searching and filtering system … that helps
  if users make mistakes by spelling or wrong names wrong details etc and accurate at the
  same time … make simple filtering system make it helpful and include all filtering
  systems".
- **Search** (`src/site/search.ts`): every word must match; misspellings, Arabic/English
  and Iraqi spellings, units written any way, model codes without dashes, the wrong
  keyboard layout and partial matches are handled as described in `src/site/README.md`
  › Search. Numbers are never corrected. The page says when the search was read
  differently from how it was typed.
- **Filters:** section, type, several brands at once, price (quick ranges or from–to,
  "250" and "250k" both read as 250,000 IQD), available only, and spec filters read
  from product names (`src/site/specs.ts`), shown only where at least a quarter of the
  products on screen carry a value. Counts are faceted (each option counts as if it
  were chosen with the other filters). Address-bar parameters: `brand=A,B`, `min`,
  `max`, and one per spec filter (`res=4mp,8mp`); the old `price=` ranges still work.
  Desktop: filters beside the results from 1000 px; phones: a sheet.
- **Catalogue tidy-up the filters needed:** brand spellings merged — LENYES → Lenyes,
  MIKUSO → Mikuso, PORODO → Porodo, WD Blue / WD Purple → WD, Sony Playstation →
  PlayStation (its logo on the home page now opens its products), xbox → Xbox,
  TP-Link Tapo → TP-Link, FARBER / Farber Power → Farber, google / Google Fitbit →
  Google, Steam → Valve, Falcon / POWER FALCON → Power Falcon (350 brands, was 361).
  The two "WD Purple (تقليد)" drives are imitations, so they are listed under other
  brands (their names still say so). Eight imported products were filed under the
  wrong type and are moved: three UGREEN chargers (were microphones) and a UGREEN GaN
  charger (was power banks) → chargers; two LENYES lavalier microphones → microphones;
  a WiWU mouse → mice; a Logitech MK220 set → keyboard and mouse sets.

## A-36 · Product pages: no redirect loop on reload; address is Tikrit (2026-12-12)

- **Owner:** "when i reload the website it crashes" (Safari: "too many redirects") "and for
  the adress only make it Tikrit not anything else".
- **Cause:** Netlify keeps static files under lower-case paths and answers a mixed-case
  address with a 301 to its lower-case form (Netlify support: "Netlify automatically
  normalises URLs to lowercase and there's no way to disable it … only for static
  files"). Product pages use upper-case ids (`/ar/product/FZ-604/`), and the product
  edge function 301'd a lower-case id back to upper case, so a product page opened by
  address (a reload, a shared link, Google) bounced between `FZ-604/` and `fz-604/`.
  Moving between pages inside the site never asked the server, so it looked fine.
- **Fix:** letter case never causes a redirect any more. The edge function serves an
  upper-case id from the lower-case file with a rewrite (200, address bar unchanged)
  and lets a lower-case id through to its file; only other digits (`FZ-0604`) still
  redirect, to the canonical `FZ-604/`, which is then served directly. The prerender
  writes each product shell to its lower-case folder (`dist/ar/product/fz-604/`);
  canonical, hreflang and sitemap addresses keep `FZ-604/`.
  `scripts/edge-product.test.mjs` replays every spelling hop by hop with Netlify's
  lower-casing (it fails with "too many redirects" against the old function).
- **Browsers that already looped** may remember those redirects; if a product page
  still bounces on one phone after the release, clearing that browser's website data
  for freezone-iq.com once ends it.
- **Address:** the store address is "Tikrit" / "تكريت" only (`Site.address` — footer,
  contact page and the pickup note on the order page — and the old `Footer.address`).

## A-37 · Home page no longer closes Safari on iPhone (2026-12-12)

- **Owner:** reloading the site, or tapping the logo, "crashes", mostly on the home page;
  screenshot: Safari's "A problem repeatedly occurred on https://freezone-iq.com/ar/".
  That message means the page itself was shut down for using too much memory (it was
  reloaded once and failed again), not a redirect.
- **Cause:** on an upright phone the home page's moving parts were drawn in ways Safari
  cannot draw only where they are on screen (3D, filters, masks), so it held them whole
  at three times the screen's resolution. Measured on a 390 × 844 @3× screen, about
  1.5 GB of drawing surfaces on the first screen alone: rays 3,000 px square with a mask,
  light streaks 6,600 px wide with a mask and a filter, each film's products on 4–6
  full-width depth planes inside a 3D camera, hidden films kept; further down the Aswar
  set (4,000 px) with a blur animated every frame, and the wall's 3,000–4,800 px rows on
  a plane tilted in depth.
- **Fix (upright phones only; desktop and sideways phones unchanged):** films served flat
  (`FILM_HTML_PHONE`: depth planes keep their scale, no `translateZ` / `preserve-3d`; the
  slow drift zooms without turning), only the playing film drawn, light streaks and edge
  masks off, flat hand-held drift, screen-sized rays, wall turns without tilting back,
  Aswar zooms without blur. Same estimate afterwards: about 490 MB on the first screen
  (an overcount), 40–170 MB further down. Side-by-side phone screenshots of the live and
  fixed page look the same. Not testable on a real iPhone from here.
