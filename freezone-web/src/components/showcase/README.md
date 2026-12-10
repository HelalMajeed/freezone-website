# Home page (`src/components/showcase`)

The storefront home page (ASSUMPTIONS A-25, reworked in A-26): a page built like a
short film that the scroll plays. Pictures carry it; words are kept to names,
numbers and buttons. Rendered by `src/pages/HomePage.tsx` as a lazy chunk inside the
storefront shell (`src/site`).

The owner asked for the feel of a motion-design showcase site he linked, in the
FreeZone identity (white, black `#0a0a0a`, red `#c90000`, the logo's Z,
Inter / Tajawal), with the motion of the previous home's hero banners — "like a
video", big backgrounds, pictures instead of text. Nothing from the reference —
code, wording or pictures — is used.

## The scenes, top to bottom

| Scene | File › component | What it shows | Data |
|---|---|---|---|
| Opening curtain | `Opening.tsx` | Black screen, the red Z, then a diagonal black-and-red split. Once per visit; covers the moment this chunk is still arriving | — |
| 1 · Cinema | `Cinema.tsx` | A dark hall with one wide screen playing the six brand films in turn; each film's set, blurred, lights the hall and is mirrored on the floor; dust in the light; chapter marks like a video player | films: `home-v2/generated/heroScenes.ts` + `homeMotion.css`, pictures in `public/home-v2/hero` |
| 2 · Z gate + reel (`#categories`) | `Reel.tsx` | A red screen with the Z cut out; scrolling, the screen goes through the Z into the store's sections — posters that travel sideways while the page scrolls down | section names and counts from the catalogue; each poster's pictures in `POSTERS` |
| 3 · Tapes | `Scenes.tsx › Tapes` | Two bands of lettering crossing | strings |
| 4 · Wall (`#offers`) | `Scenes.tsx › Wall` | Product photos in three bands that never stop, seen at an angle; the number of products counting up; the way to all of them | the catalogue |
| 5 · Logos (`#brands`) | `Scenes.tsx › Logos` | Every brand as its logo, in two bands | catalogue brands + `LOGO_FILES`; a brand without a logo file is set in type |
| 6 · Aswar | `Scenes.tsx › Aswar` | The Aswar stage, played by the scroll: focus pulls in, the logo lights, two cameras fly in, the line and its button arrive | `public/home-v2/hero/4-aswar_*` |
| 7 · Projects (`#solutions`) | `Scenes.tsx › Projects` | The projects photo opening like a lens; the button opens the project-quote form | `HomeV2.projects*` strings |
| 8 · Finale | `Scenes.tsx › Finale` | Red, the Z rising in, rings from a round WhatsApp button, the number | `src/site/contact.ts` |

`Showcase.tsx` puts them in order and adds two things that run over all of them: a
red line under the header that fills as the page is read, and (with a mouse) a ring
that trails the pointer.

The four ids are the ones the header and footer link to — keep them. `#categories`
is a marker just past the gate, so the link lands with the reel in front.

## Building blocks (`parts.tsx`, `ZMark.tsx`)

- `Marquee` — an endless band: children rendered twice, moved by one copy's width;
  speeds up with the page's scrolling, slows under the pointer, rests off screen.
- `SplitText` — text that rises in piece by piece (by letter in English, by word in
  Arabic, because Arabic letters join).
- `Magnetic` — a button that leans toward the mouse. `Arrow` — points where reading
  continues.
- `ZMark` / `Z_PATH` — the logo's Z. `public/site/logo.svg` is a tracing made of short
  straight strokes, which shows when the letter fills a screen; `Z_PATH` is the same
  outline with straight sides drawn straight and curves drawn as curves.

Strings: `Showcase` in `src/messages/{ar,en}.json` (the films and the projects block
reuse `HomeV2.*`). Layout: `Showcase.module.css` (+ `Opening.module.css`). The page
lives inside the shell's size container, so `cqw` is 1% of the page width — except
inside a poster, which is a size container of its own (sizes there are in the
poster's `cqw` / `cqh`, and its pictures have a wide and an upright layout).

## Motion

- **CSS** runs everything that simply plays: the films (generated), bands of light,
  floating pictures, rings, the opening curtain.
- **framer-motion** (`LazyMotion` + `m.*`) drives what follows the scroll or the
  mouse: the screen coming forward, the Z gate, the reel's travel and lean, the wall's
  angle, the Aswar scene, the lens, the bands' speed. An element framer moves gets no
  `transform` in the stylesheet (it would be overwritten); such elements are placed
  with `translate` or margins.
- **Lenis** (`src/site/SmoothScroll.tsx`) eases wheel scrolling on the whole
  storefront — mouse or trackpad only.
- Pinned scenes (reel, Aswar) are `position: sticky` stages inside a taller section;
  the section's extra height is the scrolling the scene takes.
- **"Reduce motion"**: no curtain, no Lenis, nothing pinned, no gate — the reel is a
  row scrolled by hand and every picture is simply in place.
- Off screen, scenes rest (the hall's animations pause, bands stop, the dust is not
  drawn).

## Changing things

- A film's link: `FILM_LINKS` in `Cinema.tsx`. The films themselves are generated
  from the design canvas (see `home-v2/README.md`).
- A poster's pictures or look: `POSTERS` in `Reel.tsx` (positions are the picture's
  centre in % of the poster, measured from the side reading starts on; `wide` and
  `tall` layouts). The order they pass in: `ORDER`.
- A brand's logo: add the file under `public/home-v2/brands` and a line in
  `LOGO_FILES` (`Scenes.tsx`).
- Wording: the `Showcase` strings, in both languages.
- Names, counts and products follow the catalogue by themselves.
- The Aswar line says the showroom is the Aswar dealer for Salah al-Din (the owner's
  statement); change or remove `Aswar` if that changes.

## What it replaced

`src/components/home-v2/` (the banner carousel home) is no longer rendered, but its
generated films and their motion (`generated/heroScenes.ts`, `generated/homeMotion.css`)
are what the cinema plays, and its pictures and a few strings are used here. A
one-file rollback to it is `src/pages/HomePage.tsx`.
