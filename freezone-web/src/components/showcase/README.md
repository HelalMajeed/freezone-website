# Home page (`src/components/showcase`)

The storefront home page (ASSUMPTIONS A-25 … A-28). Rendered by
`src/pages/HomePage.tsx` as a lazy chunk inside the storefront shell (`src/site`).

**The idea (fourth pass, A-28):** every block is a card that plays like a short
clip, by itself — the motion of the previous home's banners and "shop by section"
cards, which the owner pointed at ("how the cards are moving like a video"), taken to
the whole page. Nothing waits for the scroll to move it, and every card answers the
mouse or the finger. The FreeZone identity: white page, black `#0a0a0a`, red
`#c90000`, the logo's Z, Inter / Tajawal.

## The scenes, top to bottom

| Scene | File › component | What it shows | Data |
|---|---|---|---|
| Opening curtain | `Opening.tsx` | Black screen, the red Z, then a diagonal black-and-red split. Once per visit; covers the moment this chunk is still arriving | — |
| 1 · Cinema | `Cinema.tsx` | The whole first screen, under the header (A-31): the six brand films of the previous home, one at a time, every 3.8 s, shown larger than the page. Each film comes in with one of the six generated cuts, a zoom punch and a slight roll, a white flash, light streaks rushing across, a burst of sparks from the middle, and its name flying through, glowing in the film's own colour; while it plays, the camera moves over it and settles, a lens flare and then a glint cross the picture, and coloured light leaks in at the corners. The film's 3D layers turn with the mouse, so nearer things move more. Chapter marks like a video player, with the "Play the film" button; arrows, swipe and arrow keys change film. **On an upright phone or tablet** it plays like an upright video ad: the film nearly as tall as the screen, each film 5.6 s, the camera drifting and travelling across the products at full size, then pulling back so the brand's lettering lands whole and centred (the end card); a caption over the foot of the picture (number, the brand letter by letter, its line, a button: shop, ask for a quote or ask), no player bar (swipe to change film), and on every cut a shutter blink, glitch slices and light rays as well. A phone turned sideways keeps the band across the middle | films: `home-v2/generated/heroScenes.ts`; camera moves: `FILM_PAN`; each film's colour: `TINTS`; timing: `FILM_MS` / `FILM_MS_PHONE`; phone end card: `FILM_TEXT` (where each film's lettering is); caption: `HomeV2.heroTag1…6`, `FILM_ASK` |
| 2 · Sections (`#categories`) | `Cards.tsx › Sections` | The six "shop by section" cards of the previous home with their looping product scenes, larger. The card under the mouse leans, lights up and has the floor (the others step back); a red line along each card's bottom shows how far through its loop the clip is | scenes: `home-v2/generated/sectionScenes.ts`; cards and links: `SECTION_CARDS` |
| 3 · Now showing | `Cards.tsx › Reels` | One card for each of twelve sections (`REEL_ORDER`), each playing its own products one after another: the photo arrives with a pop inside a turning ring, with brand, name and price. The clip waits while the pointer is on the card; marks under it jump to a product, arrows and a sideways swipe step, a click opens the product | the catalogue; the owner's picks for laptops, routers and cameras: `PICKS` |
| 4 · Tapes | `Scenes.tsx › Tapes` | Two bands of lettering crossing | strings |
| 5 · Logos (`#brands`) | `Scenes.tsx › Logos` | Every brand as its logo, in two bands that never stop | catalogue brands + `LOGO_FILES`; a brand without a logo file is set in type |
| 6 · Wall (`#offers`) | `Scenes.tsx › Wall` | Product photos in three bands that never stop, seen at an angle, red stage lights wandering over them; the number of products counting up; the way to all of them | the catalogue |
| 7 · Aswar | `Scenes.tsx › Aswar` | The Aswar stage. It plays by itself each time it comes on screen: focus pulls in, the logo lights, two cameras fly in, the line and its button arrive | `public/home-v2/hero/4-aswar_*` |
| 8 · Projects (`#solutions`) | `Scenes.tsx › Projects` | The projects photo opening like a lens; one button opens the project-quote form, the other the projects page | `HomeV2.projects*` strings |
| 9 · Our work (`#works`) | `components/works/WorksDeck.tsx` | The software we built (OORR AI, PayWell, Radiant, OORR API, Quantum Minds, FreeZone, business systems) as a deck of screens turning in depth over a living network (`Constellation.tsx`). The screen in front plays its own little film (`WorkScreen.tsx`); the deck moves on every 6.2 s, waits under the pointer, and follows arrows, names, swipes and the arrow keys. Under it, a red band offers graduation projects to university students and leads to the projects page (A-32) | `components/works/works.ts`; `Works` strings; pictures in `public/works/` |
| 10 · Finale | `Scenes.tsx › Finale` | Red smoke that never stops moving (`Smoke.tsx`), the Z rising in, rings from a round WhatsApp button, the number | `src/site/contact.ts` |
| Cuts | `Scenes.tsx › Slash` | Before the dark scenes: a red bar and a black bar crossing the seam in opposite directions | — |

`Showcase.tsx` puts them in order and adds three things that run over all of them: a
red line under the header that fills as the page is read, (with a mouse) a ring that
trails the pointer, and **"Play the film"** (`useTape`): the button in the chapter bar
makes the page scroll itself from where it is to its end, about a third of a screen
a second. Anything the visitor does — wheel, touch, a key, a press anywhere but the
play/stop buttons — hands the page back at once; while it plays, a "Stop" button
hangs under the header.

The four ids are the ones the header and footer link to — keep them.

### How the cards are made

- **Section cards** are the previous home's cards unchanged in markup: the card gets
  the classes `fzh-card fzh-c-<key>`, and `home-v2/generated/homeMotion.css` runs the
  loop (each scene has its own length and start delay — `loop` / `wait` in
  `SECTION_CARDS` repeat them for the progress line).
- **Product reels** are hand-made in the same look. The catalogue's photos stand on
  white, so the whole stage of a reel card is laid onto the card with
  `mix-blend-mode: multiply` (the white takes the card's colour) and the photo is
  multiplied too (the Z and the ring show through it). Keep stacking contexts out
  from between the photo and the stage, or the white box comes back.
- A reel's products: `PICKS` where the owner chose them, else five spread evenly
  across the section. Only the sections listed in `REEL_ORDER` get a reel (the store has
  twenty sections since A-33); add a section's id there to give it one.
- **How the two card blocks play** (A-29): each opens when it first comes on screen —
  a red and then a black panel wipe off card after card while the cards settle into
  place (`useOpening`: `blockArmed` covers, `blockOn` plays). Then a highlight walks
  from card to card for as long as the page is open, lifting each in turn with a red
  outline and a glint of light (`.cardTour`; each card's place is `--i`, the number of
  cards `--n`); a mouse on the cards takes over from it. In a product reel every
  change is a cut — a black and a red bar cross the stage and the new product arrives
  one of four ways in turn (`CUTS`: slide, zoom, pop, flip) — and the price rolls from
  the last one to the new one (`RollPrice`). Behind each block's heading, its own title
  drifts by in big outlined letters (`parts.tsx › Backdrop`; also behind "Brands",
  whose number counts up).

## Building blocks (`parts.tsx`, `ZMark.tsx`)

- `Marquee` — an endless band: children rendered twice, moved by one copy's width;
  speeds up with the page's scrolling, slows under the pointer, rests off screen.
- `SplitText` — text that rises in piece by piece (by letter in English, by word in
  Arabic, because Arabic letters join).
- `Magnetic` — a button that leans toward the mouse. `Arrow` — points where reading
  continues.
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
  the endless bands (`Marquee`), floating pictures, the opening curtain.
- **framer-motion** (`LazyMotion` + `m.*`) drives what follows the mouse or the
  scroll: the screen turning and leaving, the wall's angle, the Aswar scene, the
  lens. An element framer moves gets no
  `transform` in the stylesheet (it would be overwritten); such elements are placed
  with `translate` or margins.
- Scrolling is the browser's own: the eased wheel scrolling (Lenis) was taken off
  to keep the site light (`src/site/SmoothScroll.tsx` says how to bring it back).
- Nothing is pinned: the page scrolls at its own length, and scenes play in time,
  not by scroll position (the lens of the projects photo is the one exception).
- **"Reduce motion"**: no curtain, no cuts, no "Play the film" — each film
  is shown whole and still, the section scenes and the reels do not play (a reel
  shows its first product; the marks and arrows still step), and every picture is
  simply in place.
- Off screen, scenes rest (the hall's animations pause, bands stop, the dust is not
  drawn).

### Keeping it fast (do not undo)

The page once ran some 300 animations at once and dropped to a few frames a second
on a phone. What keeps it smooth:

- **Off screen, nothing runs.** `useOffscreenPause` (`src/site/offscreen.ts`) marks
  blocks well off screen `data-off`, which pauses every CSS animation inside them;
  after the first layout, the blocks that keep their drawing inside their own box
  (`.cvOn` in `Showcase.module.css`) are skipped by the browser altogether
  (`content-visibility: auto`) until they come near. A new block that draws outside
  its box (like the bands, the slashes, Aswar) must stay off that list.
- **Move and fade; do not blur, mask or recolour on every frame.** Animate
  `transform` / `translate` / `scale` / `rotate` / `opacity` only. Blur, brightness,
  moving masks, clip paths, colours and widths make the browser repaint each frame.
  The hall's blurred light and floor are baked into pictures (`*_glow.webp`,
  `*_floor.webp`); the films' generated light sweeps, focus and dimming are
  re-drawn as moves and veils in `motionFast.css`, which loads after the generated
  `homeMotion.css`; films not playing are not drawn.
- **On an upright phone, keep memory small: no 3D, no filter or mask on anything
  big** (A-37). Safari draws a big flat layer only where it is on screen, but a
  layer in 3D, or with a filter or mask, it keeps whole at three times the screen's
  resolution — past a few hundred MB it closes the tab ("A problem repeatedly
  occurred", again on every reload). So on a phone: the films are flat
  (`Cinema.tsx › FILM_HTML_PHONE`: no `translateZ` planes or `preserve-3d`; the
  slow drift zooms without turning, `fzcKbFlat`), only the playing film is drawn
  (`.fzh-bn-off` is `display: none`), the light streaks and the films' edge masks
  are off, the camera drifts flat (`fzcHandheld`), the rays are screen-sized, the
  wall turns without tilting back (`Scenes.tsx › Wall`) and the Aswar set zooms
  without its blur. Desktop keeps all of it.
- **Read the scroll once a frame** (`onPageScroll`), never in a scroll event.
- **Card tilt and light** (`Cards.tsx › lean`) are set once a frame as registered,
  non-inherited properties, so the card's insides are not restyled on every move.

### How the banner's effects are made

- The films and their six cuts are generated (`home-v2/generated`); everything added
  here plays on top of them without changing them. Camera moves use the separate
  `scale`, `rotate` and `translate` properties, which add to the films' own
  `transform` animations instead of replacing them (`.filmPanOn`: the pan, the zoom
  punch and the roll; `.fzh-bn-img` / `fzh-shk*`: the turn with the mouse, from the
  `--mx` / `--my` variables `Cinema.tsx` sets).
- What plays over each film is one layer re-keyed on every cut (`.cutFx`): the flash,
  the streaks, the flying name, the lens flare and the glint, each a CSS animation
  with its own delay. Its colour is the film's (`--tint`, from `TINTS`).
- The sparks are drawn on the dust canvas (`Dust`), which is above the film.
- None of it with "reduce motion": the films are shown whole and still.

## The header on this page

`src/pages/HomePage.tsx` sets `data-fz-over` on `<html>` while the home page is
shown; `src/site/site.module.css` (`.header`) then makes the bar clear, with white
lettering and the white logo, for as long as the page is at its top and lies over
the opening scene. Once the page has moved, or with a header panel open, it is the
usual white bar. Every other page keeps the white bar.

## One thing not to undo

`FILM_HTML` in `Cinema.tsx` (and `SCENE_HTML` in `Cards.tsx`) wraps each generated
markup string **once**. React puts
`dangerouslySetInnerHTML` markup into the page again whenever it is handed a new
wrapper object, which rebuilt every film — and restarted all its movement — on every
redraw (a cut, the mouse entering the chapter bar). Keep the wrappers out of the
render.

## Changing things

- A film's link: `FILM_LINKS` in `Cinema.tsx`; where the camera starts and comes to
  rest over it: `FILM_PAN` (end on the side the film's lettering is on). The films themselves are generated
  from the design canvas (see `home-v2/README.md`).
- A section card's link or title: `SECTION_CARDS` in `Cards.tsx`; its scene is
  generated (see `home-v2/README.md`).
- Which products a reel plays: `PICKS` in `Cards.tsx`; the order of the reels:
  `REEL_ORDER`; how long a product stays: `REEL_MS` (and the same length in
  `.pcardPlaying .pcardMarkOn i`).
- A brand's logo: add the file under `public/home-v2/brands` and a line in
  `LOGO_FILES` (`Scenes.tsx`).
- Wording: the `Showcase` strings, in both languages.
- Names, counts and products follow the catalogue by themselves.
- The Aswar line says the showroom is the Aswar dealer for Salah al-Din (the owner's
  statement); change or remove `Aswar` if that changes.

## What it replaced

`src/components/home-v2/` (the banner carousel home) is no longer rendered, but its
generated films, section scenes and their motion (`generated/heroScenes.ts`,
`generated/sectionScenes.ts`, `generated/homeMotion.css`) are what the cinema and the
section cards play, and its pictures and strings (`HomeV2.*`) are used here. A
one-file rollback to it is `src/pages/HomePage.tsx`.
