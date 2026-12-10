# Home page (`src/components/showcase`)

The storefront home page (ASSUMPTIONS A-25, reworked in A-26 and A-27): a page built
like a short film that the scroll plays — or that plays itself ("Play the film"). Pictures carry it; words are kept to names,
numbers and buttons. Rendered by `src/pages/HomePage.tsx` as a lazy chunk inside the
storefront shell (`src/site`).

The owner asked for the feel of a motion-design showcase site he linked, in the
FreeZone identity (white, black `#0a0a0a`, red `#c90000`, the logo's Z,
Inter / Tajawal), with the motion of the previous home's hero banners — "like a
video", big backgrounds, pictures instead of text. Nothing from the reference —
code, wording or pictures — is used.

The page is dressed as **footage from a FreeZone camera** (the showroom sells
cameras): a viewfinder with a red recording light and a running clock lies over the
opening scene and over the projects photo, the whole page is dark, and the header is
dark with the white logo while this page is shown (see "The header" below).

## The scenes, top to bottom

| Scene | File › component | What it shows | Data |
|---|---|---|---|
| Opening curtain | `Opening.tsx` | Black screen, the red Z, then a diagonal black-and-red split. Once per visit; covers the moment this chunk is still arriving | — |
| 1 · Cinema | `Cinema.tsx` | The whole first screen, under the header: one of the six brand films at a time, shown larger than the screen with the camera moving over it and coming to rest on its lettering; the film's set, blurred, lights the hall and is mirrored on the floor; dust in the light; a viewfinder (recording light, clock, camera number); the screen turns slightly toward the mouse; chapter marks like a video player, with the "Play the film" button | films: `home-v2/generated/heroScenes.ts`; where each camera move starts and ends: `FILM_PAN` |
| 2 · Z gate + reel (`#categories`) | `Reel.tsx` | A red screen with the Z cut out; scrolling, the screen goes through the Z into a dark gallery — the store's sections as lit posters that travel sideways while the page scrolls down. A poster leans toward the mouse and its picture never sits quite still | section names and counts from the catalogue; pictures: `POSTERS` |
| 3 · Tapes | `Scenes.tsx › Tapes` | Two bands of lettering crossing, red and white on the dark | strings |
| 4 · Wall (`#offers`) | `Scenes.tsx › Wall` | Product photos in three bands that never stop, seen at an angle, two red stage lights wandering over them; the number of products counting up; the way to all of them | the catalogue |
| 5 · Logos (`#brands`) | `Scenes.tsx › Logos` | Every brand as its logo, in two bands | catalogue brands + `LOGO_FILES`; a brand without a logo file is set in type |
| 6 · Aswar | `Scenes.tsx › Aswar` | The Aswar stage, played by the scroll: focus pulls in, the logo lights, two cameras fly in, the line and its button arrive | `public/home-v2/hero/4-aswar_*` |
| 7 · Projects (`#solutions`) | `Scenes.tsx › Projects` | The projects photo opening like a lens and shown as a camera's view (viewfinder, fine lines, a target that keeps searching); the button opens the project-quote form | `HomeV2.projects*` strings |
| 8 · Finale | `Scenes.tsx › Finale` | Red smoke that never stops moving (`Smoke.tsx`), the Z rising in, rings from a round WhatsApp button, the number | `src/site/contact.ts` |
| Cuts | `Scenes.tsx › Slash` | Between scenes: a red bar and a black bar crossing the seam in opposite directions as it passes up the screen | — |

`Showcase.tsx` puts them in order and adds three things that run over all of them: a
red line under the header that fills as the page is read, (with a mouse) a ring that
trails the pointer, and **"Play the film"** (`useTape`): the button in the chapter bar
makes the page scroll itself from where it is to its end, about a third of a screen
a second, so every scene plays in turn like a video. Anything the visitor does —
wheel, touch, a key, a press anywhere but the play/stop buttons — hands the page
back at once; while it plays, a "Stop" button hangs under the header.

The four ids are the ones the header and footer link to — keep them. `#categories`
is a marker just past the gate, so the link lands with the reel in front.

## Building blocks (`parts.tsx`, `ZMark.tsx`)

- `Marquee` — an endless band: children rendered twice, moved by one copy's width;
  speeds up with the page's scrolling, slows under the pointer, rests off screen.
- `SplitText` — text that rises in piece by piece (by letter in English, by word in
  Arabic, because Arabic letters join).
- `Magnetic` — a button that leans toward the mouse. `Arrow` — points where reading
  continues.
- `Viewfinder` / `Timecode` — the camera's marks: four corners, the recording light
  with a clock running at 25 frames a second, the camera's number. Decoration, in
  Latin letters like a real viewfinder, hidden from assistive tech.
- `Smoke.tsx` — a moving background drawn by the graphics card (WebGL): smoke
  drifting between two colours, at a third of the screen's size, only while on
  screen; one still frame with "reduce motion"; nothing where WebGL is missing (the
  section's own colour shows).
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
- **"Reduce motion"**: no curtain, no Lenis, nothing pinned, no gate, no cuts, no
  "Play the film" — the reel is a row scrolled by hand, each film is shown whole and
  still, and every picture is simply in place.
- Off screen, scenes rest (the hall's animations pause, bands stop, the dust is not
  drawn).

## The header on this page

`src/pages/HomePage.tsx` sets `data-fz-over` on `<html>` while the home page is
shown; `src/site/site.module.css` (`.header`) then makes the bar dark with the white
logo — clear over the opening scene while the page is at its top, dark glass once it
has moved. With a header panel open the bar is the usual white one. Every other page
keeps the white bar.

## One thing not to undo

`FILM_HTML` in `Cinema.tsx` wraps each film's markup **once**. React puts
`dangerouslySetInnerHTML` markup into the page again whenever it is handed a new
wrapper object, which rebuilt every film — and restarted all its movement — on every
redraw (a cut, the mouse entering the chapter bar). Keep the wrappers out of the
render.

## Changing things

- A film's link: `FILM_LINKS` in `Cinema.tsx`; where the camera starts and comes to
  rest over it: `FILM_PAN` (end on the side the film's lettering is on). The films themselves are generated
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
