/*
 * Every magic number from fathom.md, in one file, plus the landing's own
 * arrival. Section references point back to the spec.
 *
 * Fathom as written is an endless flight. The landing needs it to END —
 * at a navigation tool — so §16's constants are joined here by an arrival
 * budget and the deceleration that rides on it. Everything under "the
 * arrival" is ours; everything above it is the spec's.
 */

// §5 — the 3D projection
export const PERSP = 1080; // CSS perspective on the stage
export const ZFAR = -2450; // far spawn depth
export const ZNEAR = 760; // near recycle threshold
export const SPAN = ZNEAR - ZFAR; // 3210
export const DRIFT = 0.6; // outward fan factor as cards near the lens

// §3, §6 — the card pool
export const POOL = 14; // cards on screen
export const IMAGE_CAP = 21; // photos drawn from Dropbox (keep ≥ POOL)
export const MOBILE_SCALE = 0.64; // card size multiplier under the breakpoint
export const MOBILE_BREAKPOINT = 768;

/** The 7 base card shapes (px, desktop) — one is picked at every respawn. */
export const SHAPES: readonly (readonly [number, number])[] = [
  [284, 284],
  [300, 300],
  [258, 258],
  [232, 320],
  [214, 300],
  [340, 214],
  [322, 202],
];

// §6 — the anchor grid
export const ANCHOR_X = 0.64; // horizontal anchor spread (± fraction of width)
export const ANCHOR_Y = 0.6; // vertical anchor spread (± fraction of height)
export const JITTER = 1.05; // wander within a grid cell
export const RECENT_IMAGES = 2; // retired photos held back on recycle

// §7 — the motion model
export const AUTO_DZ = 2.4; // px/frame baseline forward glide
export const SCROLL_SCALE = 3.2; // dolly px per wheel/drag px
export const SCROLL_EASE = 0.14; // scroll smoothing lerp
export const SCROLL_SETTLED = 0.08; // below this the accumulators reset

/*
 * Wheel events do not agree on units across browsers, and SCROLL_SCALE is
 * tuned for pixels. Firefox on Windows and Linux reports a notch as 3 LINES
 * rather than ~100 pixels; some configurations report pages. These convert a
 * notch into roughly what Chrome would have sent — the same correction the
 * gallery carries, and a no-op wherever pixels are already reported.
 */
export const WHEEL_LINE_PX = 40; // a 3-line Firefox notch ≈ 120px
export const WHEEL_PAGE_FRAC = 1; // one "page" = one viewport height

// §8 — on-load entrance
export const ENTRY_DURATION = 0.9;
export const ENTRY_STAGGER = 0.06;
export const ENTRY_EASE = "back.out(1.4)";
export const RECYCLE_DURATION = 0.7; // the same grow-in, on respawn
export const WORLD_REVEAL_Z = -700; // the field eases forward from here
export const WORLD_REVEAL_DURATION = 1.8;
export const DECODE_CAP_MS = 1200; // reveal on decode OR this cap
export const TITLE_FADE_MS = 2600; // wordmark colour fade (CSS transition)

// §2 — the stage. Pure black in every theme, per the spec.
export const STAGE = "#000000";
export const STAGE_INK = "#f2efe9";
export const STAGE_DIM = "rgba(242, 239, 233, 0.52)";

/* ------------------------------------------------------------------ *
 *  The arrival — the one engine change the landing adds to fathom.    *
 * ------------------------------------------------------------------ */

/**
 * How much pushing it takes to arrive. A "flick" is one 100px wheel notch,
 * which the dolly multiplies by SCROLL_SCALE — so this is 10 notches of
 * forward scroll. Only the visitor's gesture fills the budget; the ambient
 * auto-glide never does, or the page would arrive on its own.
 */
export const ARRIVE_FLICKS = 10;
export const WHEEL_NOTCH_PX = 100;
export const ARRIVE_BUDGET = ARRIVE_FLICKS * WHEEL_NOTCH_PX * SCROLL_SCALE;

/** Past this the navigation is live and the flight is over. */
export const ARRIVED_AT = 0.92;

/*
 * The settle scrim: the theme field, fully covering the frozen flight.
 *
 * It used to carry backdrop-filter: blur(14px) saturate(0.9). Measured on a
 * production build, that tripled frame time for the whole settle — 50.1ms
 * median against 16.7ms without it, 195 of 199 frames over 20ms. The radius
 * was irrelevant (4px cost the same as 14px): the price is copying and
 * recompositing a full-screen backdrop every frame while the field behind
 * it is still moving. It is the same trap the gallery's edge fade hit, for
 * the same reason. And at FIELD_DIM 1 the scrim ends fully opaque, so the
 * blur was only ever visible during the crossing.
 */
export const FIELD_DIM = 1;

/** The composed still's tilt (§13), eased in as the flight stops. */
export const TILT_FROM = 0.55;
export const TILT_X = 2;
export const TILT_Y = -3;

/** Progress window over which the navigation resolves around the name. */
export const NAV_FROM = 0.68;
export const NAV_TO = 1;

/*
 * The wordmark's ink has to travel from the stage's near-white to the
 * settled field's near-black while the ground underneath it travels the
 * other way. Crossed head-on the two meet as grey on grey and the name
 * disappears mid-settle, so the mark recedes through the crossing and the
 * ink is switched at the bottom of that dip, where it cannot be seen
 * happening. It returns to full strength on the light field.
 */
export const MARK_MIX_FROM = 0.45;
export const MARK_MIX_TO = 0.55;
export const MARK_DIP = 0.7;

/** The "Enter" shortcut steps aside once the visitor is clearly pushing. */
export const ENTER_FADE_FROM = 0.15;
export const ENTER_FADE_TO = 0.5;
export const ENTER_DURATION = 1.2; // seconds to run the arrival for them

/** The scroll hint: shown once the field has settled, gone on first push. */
export const HINT_DELAY_MS = 2200;
export const HINT_UNTIL = 0.06;
