# The storefront (`src/site`)

Everything a visitor sees outside `/admin`: header, footer, search, home page, product
list, product page, cart, order form, favourites and contact. The product pages were
ported from the design canvas ("Products"); the rest follows the same look (ASSUMPTIONS
A-23). The home page is the scroll-led showcase of A-25.

**It is static.** The catalogue is data shipped with the site, not read from the API, so
the store renders the same whether or not the API is up — and a product, price or picture
changes by editing the files below and deploying, **not** from the admin panel.

| Part | File |
|---|---|
| Shell — locale, `<html lang/dir>`, analytics page views, links to home sections, the layer for panels over the page | `SiteLayout.tsx`, `layer.tsx` |
| The one helper every programmatic scroll goes through (wheel scrolling is the browser's own; the eased Lenis scrolling is off — see `SmoothScroll.tsx`) | `SmoothScroll.tsx`, `smooth.ts` |
| Header (stays on screen; sections and brands panels, language switch, search, favourites, cart). White, except at the very top of the home page, where it lies clear over the opening scene with the white logo — see `components/showcase/README.md` › "The header on this page" | `SiteHeader.tsx` |
| Phone menu (slides in from the side) | `SiteMenu.tsx` |
| Search panel — results while typing, from any page (`/` opens it); says when it fixed the spelling or the keyboard layout, marks the matching words | `SearchPanel.tsx` |
| Footer (address, WhatsApp, shop and help links, Instagram) | `SiteFooter.tsx` |
| Home page | `src/pages/HomePage.tsx` → `src/components/showcase/` (see its README) |
| Product list — search box, filters (section, type, brands, price range or from–to, available-only, and the spec filters that fit what is on screen) beside the results from 1000 px and in a sheet below that, the filters in use as removable chips, sort (best match while searching), paging, all kept in the URL; unfiltered it shows a row per section, inside a section a row per type, and a paged list from a type on | `ProductsListPage.tsx`, `FilterPanel.tsx` |
| Product page — pictures (gallery, zoom + large view), price, quantity, favourite, share, ask on WhatsApp, specifications, similar and recently viewed products | `ProductPage.tsx` |
| Product card (home rows, list, similar products, favourites) | `ProductCard.tsx` |
| A line of cards that scrolls sideways, with arrows for a mouse | `Rail.tsx` |
| Cart — a list kept in the browser, in a panel from the side | `cart.ts`, `CartPanel.tsx` |
| Order page — details form → one WhatsApp message to the store → confirmation | `CheckoutPage.tsx`, `order.ts` (tests: `order.test.ts`) |
| Favourites page | `FavoritesPage.tsx` |
| Contact page — contact details, question / project-quote form (WhatsApp), how ordering works | `ContactPage.tsx` |
| Projects page — systems for sites, the software we built (each playing its film), graduation projects for university students with a request form (WhatsApp) | `ProjectsPage.tsx` (pieces and styles: `components/works/`) |
| What the browser remembers: favourites, recently viewed, recent searches, order-form details | `prefs.ts` |
| Messages after an action, floating WhatsApp / back-to-top buttons, shared open/closed state | `Toasts.tsx`, `FloatingActions.tsx`, `ui.ts`, `actions.ts`, `overlay.ts` |
| Catalogue types, loading, filters and facet counts | `catalog.ts` (tests: `catalog.test.ts`) |
| Search: folding Arabic/English spellings and units, words with the same meaning, misspellings, wrong keyboard layout, ranking — see "Search" below | `search.ts` |
| Spec filters read from product names (camera resolution, capacity, screen size, processor…) | `specs.ts` |
| Store contact details | `contact.ts` (address text: `Site.address` in the messages) |

Routes (`src/App.tsx`): `/:locale`, `/:locale/products`, `/:locale/product/:id`,
`/:locale/checkout`, `/:locale/wishlist`, `/:locale/contact`, `/:locale/projects`, and a
locale 404. Strings: `Site` (and `Showcase`, `HomeV2`, `Works`) in
`src/messages/{ar,en}.json`.

### Ordering

There is no online checkout or payment. The cart leads to the order page, where the
visitor enters name, mobile number (`07XXXXXXXXX`; `+964…` and Arabic digits are accepted)
and either a governorate + address or pickup from the showroom. "Send" opens WhatsApp
with the whole order written out (`order.ts` → `buildOrderMessage`); the page then asks
them to press send there and, once they confirm, empties the cart. Nothing is sent to the
API, so orders do not appear in the admin panel. The page states no delivery fee or time:
the store confirms those in the chat.

### Layout rule for anything `position: fixed`

`.frame` (header + page + footer) is a CSS size container, and a size container can become
the box that `position: fixed` measures from. Panels, bars and viewers therefore render
outside it: shell-level ones directly in `SiteLayout`, page-level ones through
`<InLayer>` (`layer.tsx`). Their styles use px / vw, not `cqw`.

### Motion

`motion.css` + `reveal.tsx`. Anything marked `data-reveal` (use `reveal(i, variant)`)
waits hidden until it scrolls into view and then plays its entrance — rise, pop,
side, zoom, flip or line — with `i` staggering neighbours; `<Words>` makes a title's
words rise one after another. Every new page rises in with two bars crossing it
(`.fz-route`, keyed by the path in `SiteLayout`). Product cards lift with a glint and
a red line under the mouse, and an added product flies into the header's cart
(`fly.ts`). Entrances use the separate `translate` / `scale` / `rotate` properties and
fill backwards only, so they leave nothing behind and never fight a hover
`transform`. Only moves and fades are animated (cheap to draw); with "reduce motion"
nothing plays.

The catalogue is named in every prerendered page's head (`modulepreload`), with a
product page's main picture (`preload`), so both arrive alongside the code; the
search index is built while the browser is idle after the list or the search panel
opens (`warmSearch`); list rows below the screen are skipped by
the browser until near (`content-visibility`).

## Search

`search.ts › runSearch()` answers both the list and the header panel. Every word of
the search must match a product (any order); a word matches:

- the same word after folding (أ/إ/آ → ا, ة → ه, ى/ی → ي, ؤ → و, ئ → ي, گ/ک → ك,
  Eastern digits, no diacritics), its Arabic plural or "ال" form, or the start of a
  longer word ("logitec" → Logitech);
- a unit written any way: "1 tb", "1T", "1 تيرا" = 1tb; 27″, "27 inch", "27 انج" =
  27inch; "4 ميكا" = 4mp; also GB, mAh, W, Hz, VA, m, mm, CH, ports;
- a model code with or without its spaces and dashes ("ds2cd1043" finds DS-2CD1043G2);
- a word on the same line of `SYNONYMS` (both languages and Iraqi spellings:
  لابتوب = laptop, هيكفيجن = Hikvision, كيمنك = gaming…). Brands and their own lines
  (Omen, Legion, ROG…) are separate lines, so a sub-brand never returns every product
  of its maker;
- when nothing in the catalogue is that word: the closest words it uses (one wrong
  letter up to 6 letters, two from 7; numbers are never corrected), and for an Arabic
  spelling of a brand with no line, the brand that sounds the same.

When nothing matches as typed, the search is read again on the other keyboard layout
(سشةسعىل → samsung). When no product has every word, the products with all but one
are shown and the page offers to drop the word that is missing. The page says which
of these happened. Results are ranked by where the word was found (brand, model,
type, name, section), whole model matches first. Add a line to `SYNONYMS` for a
spelling customers use that the search misses.

Spec filters (`specs.ts`) are read from the product name for the types where buyers
choose by them; a product whose name does not say a value simply has none. The list
shows a spec filter only when at least a quarter of the products on screen carry a
value, so they follow what is on screen (cameras get resolution and type; laptops
get processor, RAM, storage, graphics, screen…). Every count beside an option is
what the list would show if that option were chosen, with the other filters kept.

## The catalogue (`data/`)

- `catalog.json` — `cats`, `subs`, `brands` (display order) and `products`:
  `id` (`FZ-001`…, no gaps), `brand` (`""` = other brands), `model`, `cat`, `sub`,
  `nameAr`, `nameEn`, `kindAr`, `kindEn` (card title: the type without brand and model),
  `price` (selling price, whole IQD — never a cost price), optional `flag`: `"new"` or `"out"`,
  optional `pics`: how many pictures it has when more than one.
- `features/<ar|en>/<n>.json` — product id → specification lines, a hundred products a
  file (`n` = (number − 1) ÷ 100, so FZ-001…FZ-100 are in `0.json`); the product page
  loads only the file its product is in (`useFeatures(locale, id)`).
- Pictures: `public/catalog/<id>.webp` (640×640) and `public/catalog/s/<id>.webp` (320×320);
  more pictures, when `pics` says so, as `public/catalog/<id>-2.webp` … `<id>-<pics>.webp`
  (640×640). The product page shows them as a gallery (thumbnails, arrows, large view).
- Ids have three digits up to FZ-999 and four from FZ-1000.
- FZ-587 … FZ-4036 were imported from the Global Iraq and Al Nabaa stores (ASSUMPTIONS
  A-33): their regular price + 20 %, then + 5 % (each rounded up to 500 IQD); repeats and
  products FreeZone already had were left out.
- FZ-4037 … FZ-7016 were imported from VLAN Store (+5 %), Karada Store (+15 %, no phones
  or tablets) and Ardunic (× 2.5) (ASSUMPTIONS A-34), on the same rules.

Arabic names carry invisible direction marks around Latin brand/model text so mixed
lines read correctly; `plainText()` strips them for titles, search and messages.

### Changing it

- **Price / name / availability:** edit the product in `catalog.json`.
- **New product:** add it with the next free id, add its lines to both languages' file in `features/`,
  make its pictures (`node scripts/catalog-picture.mjs FZ-587 photo.jpg`), and raise
  `LAST_PRODUCT` in `netlify/edge-functions/seo-product-404.ts`.
- **Remove a product:** ids must stay gap-free — mark it `"flag": "out"` instead, or
  renumber the last product into its place (and move its pictures and feature lines).

`npm test` and the build (`scripts/prerender.mjs`) both refuse a catalogue with a gap in
ids, a missing picture, a non-integer price, or an edge-function constant that disagrees.

## SEO

`scripts/prerender.mjs` (postbuild) writes a static shell with title, description,
canonical, hreflang and JSON-LD for the home page, the product list and every product in
both languages, plus `dist/sitemap.xml`. It reads `data/catalog.json` — no network.
Filtered list addresses (`?brand=…`) all point their canonical at `/:locale/products/`.
The contact and projects pages are prerendered and in the sitemap too; the order page and the favourites
page are personal (`noindex`, no shell, not in the sitemap).

## What the site does not have

Online payment, customer accounts, order tracking, compare, PC builder, category/brand
landing pages and policy pages (delivery, warranty, returns) are not routed — the earlier
code is still in the repo and the old addresses redirect in `public/_redirects`. Policy
pages wait for the store's actual terms (ASSUMPTIONS A-23). The admin panel and the API
are unchanged, but the products, prices and home sections edited there do not appear on
this storefront.
