# Aperture — Photographer Portfolio Site

A Next.js (App Router) site built around two pieces of motion.

**Three names, used consistently throughout the code and worth learning
first**, because two of them are rooms and one of them is a wall:

| Name | What it is | Where it lives |
|---|---|---|
| the **intro** | the landing's camera flight through the catalogue, which the visitor scrolls to a stop | `src/components/fathom` (after `fathom.md`, the spec it implements) |
| the **gallery** | the drawn one-point-perspective room the intro settles into, carrying the name, contact details and navigation | `src/components/fathom/room.ts` + `Gallery.tsx` |
| the **portfolio** | the curated three-column photo wall of the whole catalogue at `/work`, with ambient auto-scroll, a velocity-driven lens-bow and a zoom-to-editorial-split detail view | `src/components/aperture` (after `aperture.md`) |

The two directory names are the specs they implement, not the features;
the features are the three above.

```bash
npm install
npm run dev      # http://localhost:3000
npm run build    # production build
```

## Pages

| Route | What it is |
|---|---|
| `/` | Landing — the **intro**, and the **gallery** it ends in. Scrolling pushes the flight forward; it decelerates, the paper covers it, and the drawn room builds around the name, contact and "See our work". Narrow screens get the light without the room. Once flown, it is not flown again for the rest of the visit. |
| `/work` | The **portfolio** wall. Click any frame to open its shoot. |
| `/services`, `/about`, `/contact` | Styled stubs sharing the site's type/theme via `PageShell`. |

Navigation: the corner **wordmark** (top-left) returns home; **Menu**
(top-right) opens a fullscreen menu. The browser back button also works —
pages are real routes.

## Where to change things

| You want to… | Edit |
|---|---|
| Studio name, contact info, nav links, inquiry types | `src/content/site.ts` |
| Shoots, photos, camera data | the customer's Dropbox — see below |
| Dropbox folder path, cache window | `src/lib/dropbox/manifest.ts` |
| Any portfolio motion/layout constant (spec-pinned) | `src/components/aperture/tunables.ts` |
| Portfolio slot composition | `DESKTOP_SLOTS` in `tunables.ts` |
| The intro's flight, the settle's sequence, the gallery | `src/components/fathom/tunables.ts` |
| Theme colors | tokens at the top of `src/app/globals.css` |
| Fonts | `src/app/layout.tsx` (`next/font`) |

## Photos live in Dropbox

There is nothing to upload to this repo and no build step for images. The
customer manages the catalogue entirely from their own Dropbox:

```
Dropbox / Apps / MK8 / Shoots /
   01 Golden Hour Terrace /
      shoot.txt              ← optional metadata
      DSC_0142.jpg           ← the cover
      terrace wide.jpg
   02 Harbor Fog /
      harbor-01.jpg          ← no shoot.txt: first file is the cover
```

- **Add a shoot** — make a folder, drop photos in.
- **Edit one** — rename, add or remove files.
- **Delete one** — delete the folder.
- **Order the wall** — the number prefix (`01`, `02`, …) sorts the shoots
  and is stripped from the displayed title. A folder named
  `north-light-portraits` displays as "North Light Portraits".
- Changes appear on the site within about **five minutes**.

File names, types and sizes are unrestricted. Anything a browser can render
(`.jpg`, `.png`, `.webp`, `.avif`, `.gif`, spaces in names) works; anything
else is reported by the audit rather than silently ignored.

### shoot.txt (optional)

Plain `Key: value` lines. Every one is optional, unknown keys are ignored,
`#` starts a comment, and a missing file just means the defaults apply:

```
Category: Editorial
Location: Los Angeles
Year: 2026
Cover: DSC_0142.jpg
Description: A rooftop editorial shot in the last twenty minutes of light.
Order: DSC_0142.jpg, terrace wide.jpg
```

Keys are matched loosely — `Focal Length`, `focal length` and `focallength`
are the same key, and `Year: March 2026` parses to 2026.

**Camera details are read from each photo's own EXIF**, so nobody types
them. `shoot.txt` can override any field if the EXIF is wrong or missing.

### How photos reach the browser

| | Portfolio cover | Intro card | Detail view |
|---|---|---|---|
| Source | Dropbox's thumbnailer (~1150px) | the same, at ~576px | the untouched original |
| Served by | `/api/photo/wall/…` (proxied) | `/api/photo/flight/…` (proxied) | `/api/photo/full/…` (redirect) |
| Cached | immutably, keyed by Dropbox `rev` | immutably | 1 hour |

The intro gets its own size because its cards are small: measured over a
steady flight, a card is 130px wide on screen half the time and wider than
600px only 4% of it, so the portfolio derivative would be several times more
image than a card can show — fourteen times over, on the front door. (That
tier is still called `flight` in the URL: it is a public path and every
cached response is keyed by it.)

The gallery hangs **the same URLs** on its walls. By the time the settle
reaches them the browser has them decoded and cached, so the room costs no
network at all — and its largest print is about 270px wide on screen, well
inside what that derivative carries.

URLs carry the file's Dropbox `rev`, so they are immutable: replace a photo
and its URL changes, which busts every cache by itself. Originals are
redirected rather than proxied, which keeps large files off Vercel's 4.5 MB
response cap and off its bandwidth allowance. If Dropbox refuses to
thumbnail a cover — it declines anything over 20 MB, which is exactly what
a straight-from-camera JPEG looks like — the site resizes it instead.

If Dropbox is unreachable, the last good catalogue keeps serving rather
than the portfolio going blank.

### Troubleshooting the connection

```bash
npm run dropbox:check
```

Inspects the three credentials for the invisible paste damage that causes
most failures (stray whitespace, wrapping quotes, an access token pasted
where the refresh token goes), then does a real token refresh and lists the
shoots folder. It never prints a secret — only each value's length and
first three characters.

It also names the right variable when Dropbox refuses:
`invalid_client` means the **app key/secret pair** failed and the refresh
token was never read; `invalid_grant` means the pair was fine and the
**refresh token** is bad. The site's own logs make the same distinction.

### Checking what's in there

```bash
npm run shoots:audit                              # against `npm run dev`
AUDIT_TOKEN=… npm run shoots:audit -- <site-url>  # against the deployed site
```

Reports files that were skipped and why, covers that will crop on the wall,
photos big enough to slow a phone down, and shoots with no `shoot.txt`. It
reads `/api/shoots/audit`, so the answers come from the same code that
builds the catalogue. That endpoint needs `SHOOTS_AUDIT_TOKEN` in production
because it lists file names.

## Contact form

`/contact` shows the direct details, then an inquiry form: name and email
required, phone optional, inquiry type, and a required comment. Submissions
POST to `/api/contact`, which emails the studio and sends the visitor a
confirmation. Nothing is stored — the inbox is the record.

**Setup.** Copy `.env.example` to `.env.local` and add a
[Resend](https://resend.com) API key (their free tier covers a studio's
volume many times over):

```bash
RESEND_API_KEY=re_...
CONTACT_TO=mk8mediateam@gmail.com          # defaults to SITE.contact.email
CONTACT_FROM="MK8 Media <hello@yourdomain>" # must be a verified sender
```

Without a key, `npm run dev` **dry-runs**: submissions are logged to the
server console and the form reports success, so the whole flow is testable
with no mail account. A production build without a key returns a clear
"not connected — email us directly" message rather than pretending to
send. `CONTACT_DRY_RUN=true` forces log-only mode anywhere (handy for a
demo).

**Inquiry types** come from `SITE.inquiryTypes` — add, rename or reorder
them there and the form, the validator and the notification email all
follow. The **last entry is the fallback**: nothing looks pre-selected,
but an untouched submit sends that value (currently `other`).

**How submissions are handled**

- **Validated twice** — `src/lib/contact.ts` is imported by both the form
  and the route, so a hand-crafted POST faces the same rules as the UI.
- **Bot screening** — an off-screen honeypot plus a fill-timing check.
  Both answer `200 OK` so bots can't learn they were caught; discards are
  logged with the reason. The honeypot is deliberately *not* named
  `company`, which browser autofill would fill, silently killing real
  inquiries.
- **Two-tier rate limiting** — 30 requests / 10 min per IP, and separately
  5 actual sends. Split on purpose: someone mistyping their email five
  times isn't locked out, only real sends spend the strict budget. State
  is in-process (see `src/lib/rate-limit.ts` for the scaling note).
- **Failure is visible** — a failed send keeps the form filled and offers
  the direct address. A submission is never silently swallowed. The
  visitor's confirmation is best-effort: if it bounces, their inquiry
  still counts as sent.
- **Reply-To is the visitor**, so replying from the inbox reaches them.
- **PII discipline** — only these five fields, no analytics on the
  message body, no database, and a short "we only use these details to
  reply to you" note by the submit button.

## Architecture

```
src/
  content/            site.ts (config) · shoots.ts (types + photo URLs)
  lib/
    dropbox/          api.ts (auth + calls) · parse.ts (folder & shoot.txt
                      conventions) · manifest.ts (catalogue + 5-min cache)
                      · exif.ts (camera data) · audit.ts (health check)
    contact.ts        shared form validation · contact-emails.ts
    rate-limit.ts · photo-path.ts
  components/
    aperture/         the PORTFOLIO (/work), self-contained
      tunables.ts     every magic number from the spec, one file
      layout.ts       buildSlots — desktop slots + mobile masonry
      Aperture.tsx    the wall: single rAF engine (scroll, spin, curl,
                      balloon, wrap/cull, entrance rise)
      EdgeFade.tsx    top/bottom gradient fade into the theme background
      ShootDetail.tsx zoom to editorial split + arrows/dots shoot nav,
                      late image loading + neighbour prefetch
    fathom/           the INTRO and the GALLERY it ends in, self-contained
      tunables.ts     fathom.md's constants, plus the arrival and the room
      layout.ts       the anchor grid cards scatter across
      Fathom.tsx      the intro: single rAF engine (dolly, recycling, the
                      deceleration, and the settle it ends at)
      room.ts         the gallery, drawn: one SVG string plus a matrix3d
                      per work, computed once — its shape never changes
      Gallery.tsx     that room, with the photographs warped onto its walls
    site/             Chrome (wordmark + fullscreen menu) · PageShell
                      · ContactForm · GalleryEmpty
  app/                routes; globals.css holds the theme tokens
    api/photo/…       the only path photos take to the browser
    api/shoots/audit  catalogue health check
```

Design decisions of note:

- **The portfolio freezes while a detail is open** (the engine skips its tick),
  so the zoom's origin rectangle stays valid and the close animation lands
  exactly back in place.
- **Shoot photos load late**: only covers load with the portfolio; opening
  a shoot loads the current photo and prefetches its neighbours as you
  navigate.
- **`/` and `/work` render per request**, backed by a five-minute shared
  cache of the Dropbox catalogue — so Dropbox is swept once per window for
  the whole site rather than once per visitor, and edits appear without a
  redeploy.
- **The intro is finite.** fathom.md flies forever; here forward
  scroll fills a budget and the field's motion is scaled by
  1 − smoothstep(progress), so the flight decelerates under the visitor's
  hand and stops. Only the gesture fills that budget — the ambient glide
  never does, or the page would arrive on its own — and arrival is one-way.
- **The gallery is drawn, and its photographs are not.** The room is flat
  SVG quads converging on a vanishing point. The works cannot be: SVG's
  `<image>` only takes an affine transform, so a rectangle can become a
  parallelogram but never a trapezoid, and at this angle a frame's near edge
  is a third taller than its far edge. Each work's four corners are solved
  into a homography and handed to a real `<img>` as a CSS `matrix3d`; the
  frame and its shadow stay in the SVG sharing those corners, so the layers
  cannot drift apart.
- **The settle is sequenced, not overlapped.** The paper covers the intro
  first, the flight then leaves the compositing stack, and only then does the
  gallery build. Measured, cross-fading the room over cards still moving beneath
  it cost 33.4ms a frame against 16.7ms — 137 of 139 frames over 20ms — and
  it was neither the SVG filters nor the photographs. Sequenced, every stage
  of the settle holds 60fps.
- **Narrow screens get the light, not the room.** A one-point perspective
  needs width: measured on a 390px viewport the room renders 1500px wide, so
  a phone sees 26% of it and not one of the eight works lands in frame. Below
  the mobile breakpoint the landing settles onto a lit field instead, and the
  room is never built.
- **The landing's resting state is the arrived state.** The navigation is
  ordinary server-rendered markup on the settled field; the engine rewinds
  to the start of the flight in a layout effect. Without JavaScript, or with
  reduced motion, the front door is simply already open.
- **The settle scrim is not blurred.** It carried a `backdrop-filter` until
  measurement put the settle at 50.1ms per frame against 16.7ms without it,
  with the radius making no difference — the price is recompositing a
  full-screen backdrop every frame while the field behind it still moves.
  The same trap as the portfolio's edge fade, for the same reason.
- **The gallery's prints are built at the size they are seen at.** A
  transform stretches a bitmap rather than re-rastering it, so a print
  mapped from a 100px square onto a 163×242 opening was being blown up
  eightfold on a retina screen — and squeezed out of shape besides. Each
  work is now built at its own opening's proportions and 2.5× its size
  (`WORK_OVERSAMPLE`).
- **The intro plays once per visit.** Every route away from the landing
  comes back to it, and each return remounts the engine; arrival is
  recorded in `sessionStorage`, so a return within the same tab rests in
  the gallery instead of re-flying the catalogue. Closing the tab resets
  it — a cookie would outlast the visit, which is a different decision.
- **Reduced motion** is respected everywhere: no intro flight, no entrance
  rise, flat portfolio (no bow), instant zoom, no menu/overlay animation
  dependencies.
- The word-drum loader from the original spec was deliberately replaced by
  the landing route (`/`); the portfolio's entrance rise plays on mounting
  `/work` instead.

## Deviations from `aperture.md` (agreed)

- No word-drum loader — the landing page at `/` is the front door.
- Photos are organized as **shoots** (cover + set) instead of a flat list
  of 14; the editorial split gains arrows/dots navigation and a per-photo
  camera panel.
- Photos live in the customer's Dropbox instead of the repo; the catalogue
  is built from folder conventions plus an optional `shoot.txt`, and camera
  data comes from EXIF.
- The edges fade rather than blur. The spec's stacked `backdrop-filter`
  slabs measured as ~95% of the portfolio's frame time — a backdrop-filter
  re-blurs the moving wall behind it every frame. A gradient to the theme
  background is composited once and costs nothing, taking the wall from
  16 fps to the display's ceiling on a software rasteriser. Frames now stay
  sharp and dissolve into the ground rather than softening into it. The
  reach is larger to suit the different effect (160px against the spec's
  ~61px). Dials live in `tunables.ts` as `EDGE_FADE_*`.

The theme is white-first in every scheme. The tokens the portfolio and the
inner pages read are the ones the gallery is built from, so the whole site
stands on one ground; there is no `prefers-color-scheme` override. The
intro's own stage stays pure black, per `fathom.md` §2.

Everything else — layout slots, motion constants, bow/balloon math, edge
zoom geometry, fonts, theme tokens — follows the spec's pinned
values (`tunables.ts`).
