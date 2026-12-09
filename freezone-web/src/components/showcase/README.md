# Home page (`src/components/showcase`)

The storefront home page since 2026-12 (ASSUMPTIONS A-25): one long, scroll-led page
that introduces the showroom and leads into the store. Rendered by
`src/pages/HomePage.tsx` as a lazy chunk inside the storefront shell (`src/site`).

The owner asked for the feel of a motion-design showcase site he linked as a reference.
This is an original page in the FreeZone identity (white, black `#0a0a0a`, red
`#c90000`, the logo's Z, Inter / Tajawal): nothing from the reference — code, wording or
pictures — is used.

| Part, top to bottom | In `Showcase.tsx` | Data |
|---|---|---|
| Hero — the red Z with product cut-outs circling it, the headline rising in, a scroll cue | `Hero` (`ORBIT` lists the cut-outs) | pictures in `public/home-v2/sections` |
| Who we are — a paragraph that darkens word by word as it is read, then one line and a link to the contact page | `Intro` | strings |
| What we offer (`#categories`) — every product section as a numbered row | `Sections`, `sectionRows()` | the catalogue: names, the three largest types, counts, a picture |
| Latest arrivals (`#offers`) — four products marked new, then "and many more (N)" | `Latest`, `latestProducts()` | the catalogue |
| Two lines crossing on black | `Taglines` | strings |
| Brands (`#brands`) — every brand as a row, in two columns | `Brands`, `brandRows()` | the catalogue |
| Aswar dealer block | `Dealer` | pictures in `public/home-v2/hero` (`4-aswar_*`) |
| Projects (`#solutions`) — a photo that opens to the full width; the button opens the project-quote form | `Projects` | `HomeV2.projects*` strings, `public/home-v2/projects` |
| Closing call — WhatsApp and the contact page | `Cta` | `src/site/contact.ts` |

The four ids are the ones the header and footer link to — keep them.

Small building blocks are in `parts.tsx`: `SplitText` (text that rises in piece by
piece — by letter in English, by word in Arabic, because Arabic letters join),
`RollText` (a label that rolls over on hover), `Magnetic` (a button that leans toward
the mouse), `ZMark` (the logo's Z as an inline drawing) and `Arrow`.

Strings: `Showcase` in `src/messages/{ar,en}.json` (the projects block reuses
`HomeV2.projects*`). Layout: `Showcase.module.css` — it lives inside the shell's size
container, so `cqw` is 1% of the page width and phone layouts are `@container` rules.

## Motion

- **framer-motion** (already a dependency) drives everything tied to the scroll
  position or the mouse; it is loaded with `LazyMotion` + `m.*`, so only the small
  feature set ships.
- **Lenis** (`src/site/SmoothScroll.tsx`, `src/site/smooth.ts`) eases wheel scrolling
  on the whole storefront — only with a mouse or trackpad. Touch screens keep their own
  scrolling.
- CSS handles what does not depend on scroll: the orbit turning, text rising in, hover
  states. Framer sets `transform` on some elements; those elements get no `transform`
  in the stylesheet (it would be overwritten).
- With "reduce motion" on: no Lenis, no scroll-tied movement, text is simply in place.
- Off screen, the hero's orbit is paused.

## Changing things

- A different product in the orbit: edit `ORBIT` (file name without `.webp`, which ring,
  the starting angle, the size).
- Different wording: the `Showcase` strings, in both languages.
- Sections, brands, counts and the latest products follow the catalogue by themselves.
- The Aswar line says the showroom is the Aswar dealer for Salah al-Din (the owner's
  statement); change or remove `Dealer` if that changes.

## What it replaced

`src/components/home-v2/` (the banner carousel home) is no longer rendered. It is still
in the repository so the change is a one-file rollback (`HomePage.tsx`), and its
pictures and a few of its strings are used here.
