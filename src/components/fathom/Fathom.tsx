"use client";

/*
 * The INTRO — the landing's camera flight, and the gallery it arrives in.
 *
 * Three pieces of this site have names, and they are easy to confuse:
 *   · the INTRO     — this file: the flight through the catalogue at `/`
 *   · the GALLERY   — the drawn room the intro settles into (room.ts,
 *                     Gallery.tsx), which carries the site's navigation
 *   · the PORTFOLIO — the scrolling photo wall at `/work`
 *                     (components/aperture), a separate page entirely
 * The directory is still called `fathom` after the spec it implements
 * (fathom.md); the thing it builds is the intro.
 *
 * fathom.md §§2–8 build an endless forward dolly through a deep field of
 * suspended photographs on a pure-black stage. That flight is reproduced
 * here as written: one rAF loop owns the depth of every card, CSS
 * perspective does the projection and the occlusion, GSAP owns only the
 * grow-ins and the reveal.
 *
 * The landing needs somewhere to land, so the flight is no longer endless.
 * Forward scroll fills an arrival budget (ARRIVE_BUDGET) and the field's
 * motion is scaled by 1 − smoothstep(progress): pushing forward makes the
 * whole flight decelerate under the visitor's hand and settle to a dead
 * stop. Only the gesture fills the budget — the ambient auto-glide never
 * does, or the page would arrive on its own. Arrival is one-way, and it is
 * remembered for the visit (see INTRO_SEEN) so coming back does not charge
 * the same toll twice.
 *
 * At the stop the paper washes in over the frozen flight, the gallery
 * builds over the paper, and the navigation resolves around the wordmark —
 * which is pinned in the centre from the first frame and never moves.
 *
 * Cards are created imperatively and recycled, never server-rendered. The
 * navigation is ordinary markup, so it is in the HTML for crawlers, and the
 * page's resting state is the ARRIVED state: a visitor whose JavaScript
 * never runs, or who asked for reduced motion, simply gets the landing
 * already arrived at. The engine rewinds to the start of the flight in a
 * layout effect, before the first paint.
 */

import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import Link from "next/link";
import gsap from "gsap";
import { SITE } from "@/content/site";
import Gallery from "./Gallery";
import {
  anchorInCell,
  buildGrid,
  cellRadius,
  isMobile,
  type Grid,
} from "./layout";
import {
  ARRIVED_AT,
  ARRIVE_BUDGET,
  AUTO_DZ,
  DECODE_CAP_MS,
  DRIFT,
  ENTER_DURATION,
  ENTER_FADE_FROM,
  ENTER_FADE_TO,
  ENTRY_DURATION,
  ENTRY_EASE,
  ENTRY_STAGGER,
  FIELD_DIM,
  HINT_DELAY_MS,
  HINT_UNTIL,
  MARK_DIP,
  MARK_MIX_FROM,
  MARK_MIX_TO,
  MOBILE_SCALE,
  NAV_FROM,
  NAV_TO,
  ROOM_FROM,
  ROOM_TO,
  PERSP,
  POOL,
  RECENT_IMAGES,
  RECYCLE_DURATION,
  SCROLL_EASE,
  SCROLL_SCALE,
  SCROLL_SETTLED,
  SHAPES,
  SPAN,
  STAGE,
  STAGE_DIM,
  STAGE_INK,
  TITLE_FADE_MS,
  WHEEL_LINE_PX,
  WHEEL_PAGE_FRAC,
  WORLD_REVEAL_DURATION,
  WORLD_REVEAL_Z,
  WASH_TO,
  ZFAR,
  ZNEAR,
} from "./tunables";

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (t: number) => t * t * (3 - 2 * t);
/** 0 below `a`, 1 above `b`, smoothed between — the arrival's sub-ramps. */
const ramp = (t: number, a: number, b: number) =>
  smooth(clamp01((t - a) / (b - a)));

/** A wheel notch in pixels, whatever units the browser chose to report. */
const wheelPixels = (e: WheelEvent, vh: number) => {
  if (e.deltaMode === 1) return e.deltaY * WHEEL_LINE_PX;
  if (e.deltaMode === 2) return e.deltaY * vh * WHEEL_PAGE_FRAC;
  return e.deltaY;
};

type Card = {
  el: HTMLDivElement;
  face: HTMLDivElement;
  /** depth in px — negative is far, positive is past the lens */
  tz: number;
  /** screen anchor in px, relative to the frame's centre */
  px: number;
  py: number;
  w: number;
  h: number;
  photo: number;
  cell: number;
  /** the one-shot grow-in; 1 at rest */
  entry: number;
};

/**
 * The arrived state, which is also what SSR renders.
 *
 * The field itself is not named here: the site's tokens are white-first in
 * every theme (globals.css), so the paper the intro settles onto and the
 * gallery's surfaces are already the ones the rest of the site is built
 * from. Only the stage is the intro's own — pure black, per fathom.md §2.
 */
const SETTLED_VARS = {
  "--nav": "1",
  "--room": "1",
  "--mark-mix": "1",
  "--stage-ink": STAGE_INK,
  "--stage-dim": STAGE_DIM,
  "--mark-ink":
    "color-mix(in srgb, var(--stage-ink), var(--foreground) calc(var(--mark-mix) * 100%))",
} as CSSProperties;

/*
 * What a narrow screen gets instead of the room: the light of a gallery
 * with none of its architecture. A one-point perspective needs width, and a
 * phone crops it away to nothing — so rather than ship a room nobody can
 * see, the light stays and the walls go.
 */
const FLAT_LIGHT =
  "radial-gradient(120% 62% at 50% -12%, rgba(255,255,255,0.92) 0%," +
  " rgba(255,255,255,0.5) 38%, rgba(255,255,255,0) 72%)," +
  " linear-gradient(180deg, var(--room-lit) 0%, var(--room-wall) 52%," +
  " var(--room-floor) 100%)";

/*
 * Flying it once is an arrival; flying it again is a toll.
 *
 * Every route away from the landing comes back to it — the browser's Back
 * button, the wordmark, the portfolio's exit — and each return remounts this
 * component from scratch. So the fact that a visitor has already pushed
 * through is remembered for the length of their visit, and a return lands
 * them in the gallery the intro ends at, already arrived.
 *
 * sessionStorage is the right shelf for it: per tab, cleared when the tab
 * closes, and — unlike an in-memory flag — it survives a reload or a deep
 * link typed into the same tab. A cookie would outlast the visit, which
 * means someone who comes back next week never sees the front door again;
 * that is a decision to make deliberately rather than by accident, and it
 * is one line to change here if that is wanted. Writing it can throw in
 * private modes, where the honest answer is simply to fly it again.
 */
const INTRO_SEEN = "mk8:intro-seen";

const introSeen = () => {
  try {
    return sessionStorage.getItem(INTRO_SEEN) === "1";
  } catch {
    return false;
  }
};

const rememberIntro = () => {
  try {
    sessionStorage.setItem(INTRO_SEEN, "1");
  } catch {
    /* storage unavailable — the intro simply plays again */
  }
};

/**
 * Rows hold their space from the first frame, so the name never shifts as
 * the rest of the navigation resolves around it. Interactivity is not set
 * here: pointer-events inherits, so the container gates the whole block.
 */
const ROW: CSSProperties = {
  opacity: "var(--nav)",
  transform: "translateY(calc((1 - var(--nav)) * 12px))",
  filter: "blur(calc((1 - var(--nav)) * 7px))",
};

export default function Fathom({
  photos,
}: {
  /** Flight-sized photo URLs, already ordered and capped by the page. */
  photos: string[];
}) {
  const photosRef = useRef(photos);
  photosRef.current = photos;

  const sectionRef = useRef<HTMLElement | null>(null);
  const sceneRef = useRef<HTMLDivElement | null>(null);
  const worldRef = useRef<HTMLDivElement | null>(null);
  const fieldRef = useRef<HTMLDivElement | null>(null);
  const veilRef = useRef<HTMLDivElement | null>(null);
  const navRef = useRef<HTMLDivElement | null>(null);
  const markRef = useRef<HTMLHeadingElement | null>(null);
  const hintRef = useRef<HTMLDivElement | null>(null);
  const enterRef = useRef<HTMLButtonElement | null>(null);
  const meterRef = useRef<HTMLDivElement | null>(null);

  const [surface, setSurface] = useState<"none" | "room" | "flat">("none");
  const cards = useRef<Card[]>([]);
  const grid = useRef<Grid>({ cols: 3, rows: 3, cells: 9 });
  const dims = useRef({ vw: 0, vh: 0 });
  const recent = useRef<number[]>([]);
  const world = useRef({ z: 0 });

  // motion + arrival state (§7, and the arrival described above)
  const advance = useRef(0);
  const targetAdvance = useRef(0);
  const travel = useRef(0);
  const arrived = useRef(false);
  const hintOn = useRef(false);
  const paused = useRef({ offscreen: false, hidden: false });
  const running = useRef(false);
  /** Runs the arrival for the visitor — the "Enter" shortcut, and focus. */
  const enter = useRef<() => void>(() => {});

  // ---- rewind to the start of the flight, before the first paint ----
  useLayoutEffect(() => {
    const section = sectionRef.current;
    const field = fieldRef.current;
    const veil = veilRef.current;
    const nav = navRef.current;
    const mark = markRef.current;
    const enterEl = enterRef.current;
    if (!section || !field || !veil || !nav || !mark) return;

    /* A one-point perspective needs width. Measured on a 390px viewport the
       room renders 1500px wide, so a phone sees 26% of it and not one of the
       eight works lands in frame — the idea is absent, not merely degraded.
       Narrow screens get the light instead, and none of the room's weight.
       Chosen for every visitor, reduced motion included: the room is where
       the landing rests, not something it animates. */
    setSurface(
      !photosRef.current.length || isMobile(window.innerWidth) ? "flat" : "room"
    );

    /* Returning within the same visit: stay where the intro left them.
       Returning at all means they already arrived — the navigation is not
       live until then — so the resting state IS what they last saw. */
    if (introSeen()) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (!photosRef.current.length) return;

    running.current = true;
    section.style.setProperty("--nav", "0");
    section.style.setProperty("--room", "0");
    section.style.setProperty("--mark-mix", "0");
    nav.style.pointerEvents = "none";
    veil.style.opacity = "0";
    field.style.visibility = "hidden"; // until the photos decode (§8.1)
    mark.style.color = "transparent"; // the wordmark fades up on reveal
    if (enterEl) enterEl.style.display = "block";
  }, []);

  // ---- the engine ----
  useEffect(() => {
    if (!running.current) return;
    const section = sectionRef.current;
    const scene = sceneRef.current;
    const worldEl = worldRef.current;
    const field = fieldRef.current;
    const veil = veilRef.current;
    const nav = navRef.current;
    const mark = markRef.current;
    const meter = meterRef.current;
    const hint = hintRef.current;
    const enterEl = enterRef.current;
    if (!section || !scene || !worldEl || !field || !veil || !nav || !mark || !meter)
      return;

    const urls = photosRef.current;
    /* Never more cards than distinct photos: the recycler's no-repeat rule
       needs a reserve, and a small Dropbox should not show doubles. */
    const pool = Math.min(POOL, urls.length);
    let raf = 0;
    let revealed = false;

    const measure = () => {
      dims.current = { vw: section.clientWidth, vh: section.clientHeight };
      grid.current = buildGrid(dims.current.vw, dims.current.vh);
    };
    measure();

    // ---- cards ----
    const dress = (c: Card, cell: number) => {
      const { vw, vh } = dims.current;
      c.cell = cell;
      const a = anchorInCell(cell, grid.current, vw, vh);
      c.px = a.px;
      c.py = a.py;
      const shape = SHAPES[(Math.random() * SHAPES.length) | 0];
      const m = isMobile(vw) ? MOBILE_SCALE : 1;
      c.w = shape[0] * m;
      c.h = shape[1] * m;
      c.el.style.width = `${c.w}px`;
      c.el.style.height = `${c.h}px`;
      c.el.style.marginLeft = `${-c.w / 2}px`;
      c.el.style.marginTop = `${-c.h / 2}px`;
    };

    const setPhoto = (c: Card, index: number) => {
      c.photo = index;
      c.face.style.backgroundImage = `url("${urls[index]}")`;
    };

    /* A fresh photo AND a fresh position, then grow it in (§6). */
    const recycle = (c: Card) => {
      const used = new Set<number>();
      for (const o of cards.current) if (o !== c) used.add(o.photo);
      const free: number[] = [];
      for (let i = 0; i < urls.length; i++) if (!used.has(i)) free.push(i);

      if (free.length) {
        // prefer a photo that is neither this card's nor recently retired,
        // so the set rotates evenly instead of cycling the same few
        const fresh = free.filter(
          (i) => i !== c.photo && !recent.current.includes(i)
        );
        const from = fresh.length ? fresh : free;
        recent.current.push(c.photo);
        while (recent.current.length > RECENT_IMAGES) recent.current.shift();
        setPhoto(c, from[(Math.random() * from.length) | 0]);
      } else {
        // no reserve (as many cards as photos): duplicate the one whose copy
        // is farthest in depth, so the two never share the readable near-zone
        let best = c.photo;
        let bestGap = -1;
        for (const o of cards.current) {
          if (o === c) continue;
          const gap = Math.abs(o.tz - c.tz);
          if (gap > bestGap) {
            bestGap = gap;
            best = o.photo;
          }
        }
        setPhoto(c, best);
      }

      // a free cell, biased outward: sample two, keep the farther out
      const taken = new Set<number>();
      for (const o of cards.current) taken.add(o.cell);
      const open: number[] = [];
      for (let i = 0; i < grid.current.cells; i++)
        if (!taken.has(i)) open.push(i);
      if (open.length) {
        const a = open[(Math.random() * open.length) | 0];
        const b = open[(Math.random() * open.length) | 0];
        dress(
          c,
          cellRadius(a, grid.current) >= cellRadius(b, grid.current) ? a : b
        );
      }

      c.entry = 0;
      gsap.to(c, {
        entry: 1,
        duration: RECYCLE_DURATION,
        ease: ENTRY_EASE,
        overwrite: true,
      });
    };

    /* Seed one card per depth band, so there is always something at every
       distance — a continuous stream rather than a wave, then a gap. */
    for (let i = 0; i < pool; i++) {
      const el = document.createElement("div");
      el.style.cssText =
        "position:absolute;left:50%;top:50%;transform-origin:50% 50%;" +
        "transform-style:preserve-3d;will-change:transform;pointer-events:none";
      /* Only the front face: the spec's back carries a note for an optional
         flip, which this build leaves at 0° — the portfolio owns the detail
         view, so a second face per card would be dead DOM. */
      const face = document.createElement("div");
      face.style.cssText =
        "position:absolute;inset:0;overflow:hidden;background-size:cover;" +
        "background-position:center;backface-visibility:hidden;" +
        "-webkit-backface-visibility:hidden;" +
        "box-shadow:0 34px 66px -26px rgba(0,0,0,0.7)," +
        "0 10px 24px -14px rgba(0,0,0,0.55)," +
        "inset 0 0 0 1px rgba(255,255,255,0.1)";
      el.appendChild(face);
      field.appendChild(el);

      const c: Card = {
        el,
        face,
        tz: ZFAR + ((i + Math.random()) / pool) * SPAN,
        px: 0,
        py: 0,
        w: 0,
        h: 0,
        photo: 0,
        cell: 0,
        entry: 0,
      };
      setPhoto(c, i % urls.length);
      dress(c, Math.floor(((i + 0.5) * grid.current.cells) / pool));
      cards.current.push(c);
    }

    // ---- projection (§5) ----
    const project = (c: Card) => {
      const sc = PERSP / (PERSP - c.tz);
      const drift = 1 + DRIFT * (sc - 1); // fans outward as it nears
      const x = (c.px * drift) / sc; // pre-divide: the anchor stays pinned
      const y = (c.py * drift) / sc;
      c.el.style.transform = `translate3d(${x}px, ${y}px, ${c.tz}px) scale(${c.entry})`;
    };
    for (const c of cards.current) project(c);

    // ---- everything the arrival owns ----
    let wasArrived = false;
    let fieldHidden = false;
    const paintArrival = (p: number, wash: number) => {
      const navReveal = ramp(p, NAV_FROM, NAV_TO);
      section.style.setProperty("--nav", navReveal.toFixed(4));
      section.style.setProperty(
        "--room",
        ramp(p, ROOM_FROM, ROOM_TO).toFixed(4)
      );
      section.style.setProperty(
        "--mark-mix",
        ramp(wash, MARK_MIX_FROM, MARK_MIX_TO).toFixed(4)
      );
      // the name recedes through the ink crossing, then comes back up
      const crossing = smooth(clamp01(1 - Math.abs(wash - 0.5) * 2));
      mark.style.opacity = (1 - MARK_DIP * crossing).toFixed(3);
      veil.style.opacity = (wash * FIELD_DIM).toFixed(3);

      worldEl.style.transform = `translateZ(${world.current.z.toFixed(1)}px)`;

      // the meter has nothing left to report once the navigation lands
      meter.style.width = `${(p * 100).toFixed(2)}%`;
      meter.style.opacity = (0.5 * (1 - navReveal)).toFixed(3);
      if (enterEl) {
        const gone = ramp(p, ENTER_FADE_FROM, ENTER_FADE_TO);
        enterEl.style.opacity = (1 - gone).toFixed(3);
        enterEl.style.pointerEvents = gone > 0.9 ? "none" : "auto";
      }
      if (hint) {
        hint.style.opacity = hintOn.current && p < HINT_UNTIL ? "1" : "0";
      }

      const now = p >= ARRIVED_AT;
      if (now !== wasArrived) {
        wasArrived = now;
        arrived.current = now;
        nav.style.pointerEvents = now ? "auto" : "none";
        if (now) rememberIntro();
      }
    };

    // ---- the frame loop (§7) ----
    const tick = () => {
      raf = requestAnimationFrame(tick);
      if (paused.current.offscreen || paused.current.hidden) return;

      let step = 0;
      const dist = targetAdvance.current - advance.current;
      if (Math.abs(dist) < SCROLL_SETTLED) {
        // settled — reset so an endless scroll never drifts to huge floats
        advance.current = 0;
        targetAdvance.current = 0;
      } else {
        step = dist * SCROLL_EASE;
        advance.current += step;
      }

      /* The budget only ever fills, and only from a forward gesture: the
         arrival is one-way, so scrolling back cannot close the leaves. */
      if (step > 0 && travel.current < ARRIVE_BUDGET) {
        travel.current = Math.min(ARRIVE_BUDGET, travel.current + step);
      }
      const p = travel.current / ARRIVE_BUDGET;
      /* The paper covers the flight over the first stretch of the push, and
         the flight's halt is tied to it: they finish together. */
      const wash = ramp(p, 0, WASH_TO);

      /* Once the paper is opaque the flight is invisible, so it comes out of
         the compositing stack entirely rather than being blended under the
         gallery every frame — which is what made the settle expensive. */
      const covered = wash >= 1;
      if (covered !== fieldHidden) {
        fieldHidden = covered;
        field.style.display = covered ? "none" : "";
      }

      if (!covered) {
        const dz = (AUTO_DZ + step) * (1 - wash);
        for (const c of cards.current) {
          c.tz += dz;
          // a `while` so one very fast step across more than a span still lands
          while (c.tz > ZNEAR) {
            c.tz -= SPAN;
            recycle(c);
          }
          while (c.tz < ZFAR) {
            c.tz += SPAN;
            recycle(c);
          }
          project(c);
        }
      }
      paintArrival(p, wash);
    };

    // ---- inputs (§7) ----
    const onWheel = (e: WheelEvent) => {
      e.preventDefault(); // this gesture drives the flight, not the page
      targetAdvance.current +=
        wheelPixels(e, dims.current.vh || window.innerHeight) * SCROLL_SCALE;
    };
    let touchY = 0;
    const onTouchStart = (e: TouchEvent) => {
      touchY = e.touches[0].clientY;
    };
    const onTouchMove = (e: TouchEvent) => {
      const y = e.touches[0].clientY;
      targetAdvance.current += (touchY - y) * SCROLL_SCALE; // finger up = forward
      touchY = y;
      e.preventDefault();
    };
    scene.addEventListener("wheel", onWheel, { passive: false });
    scene.addEventListener("touchstart", onTouchStart, { passive: true });
    scene.addEventListener("touchmove", onTouchMove, { passive: false });

    /* Runs the arrival on the visitor's behalf: the "Enter" shortcut, and
       anyone who tabs into the navigation instead of scrolling to it. */
    enter.current = () => {
      if (travel.current >= ARRIVE_BUDGET) return;
      gsap.to(travel, {
        current: ARRIVE_BUDGET,
        duration: ENTER_DURATION,
        ease: "power3.out",
        overwrite: true,
      });
    };

    // ---- entrance (§8) ----
    const reveal = () => {
      if (revealed) return;
      revealed = true;
      field.style.visibility = "visible";
      mark.style.color = "var(--mark-ink)"; // fades up over TITLE_FADE_MS

      const order = cards.current.map((_, i) => i);
      for (let i = order.length - 1; i > 0; i--) {
        const j = (Math.random() * (i + 1)) | 0;
        [order[i], order[j]] = [order[j], order[i]];
      }
      order.forEach((ci, n) => {
        gsap.to(cards.current[ci], {
          entry: 1,
          duration: ENTRY_DURATION,
          delay: n * ENTRY_STAGGER,
          ease: ENTRY_EASE,
        });
      });

      world.current.z = WORLD_REVEAL_Z; // the field eases forward from depth
      gsap.to(world.current, {
        z: 0,
        duration: WORLD_REVEAL_DURATION,
        ease: "power2.out",
      });
    };

    /* Reveal as soon as the photographs that are actually ON SCREEN have
       decoded. The reserve beyond the pool is invisible until something
       recycles, so blocking the field on it only delays the front door —
       and letting it load at low priority keeps it out of the way of the
       fourteen the reveal is waiting for. */
    let left = pool;
    const decoded = () => {
      if (--left <= 0) reveal();
    };
    urls.forEach((url, i) => {
      const onScreen = i < pool;
      const img = new Image();
      img.setAttribute("fetchpriority", onScreen ? "high" : "low");
      img.src = url;
      if (!onScreen) return;
      if (img.decode) img.decode().then(decoded, decoded);
      else {
        img.onload = decoded;
        img.onerror = decoded;
      }
    });
    const capId = window.setTimeout(reveal, DECODE_CAP_MS); // §8.1 safety cap
    const hintId = window.setTimeout(() => {
      hintOn.current = true;
    }, HINT_DELAY_MS);
    /* Once the fade-up has run, the wordmark's ink has to track the ground
       under it frame by frame — leaving the transition on would make it lag
       2.6s behind the settle and read as grey on grey the whole way down. */
    const markId = window.setTimeout(() => {
      mark.style.transition = "none";
    }, TITLE_FADE_MS + DECODE_CAP_MS);

    raf = requestAnimationFrame(tick);

    // ---- resize, and pausing when unseen (§11, §14) ----
    const onResize = () => {
      const { vw, vh } = dims.current;
      // ignore vh-only jitter from a mobile URL bar
      if (
        section.clientWidth === vw &&
        Math.abs(section.clientHeight - vh) < 200
      )
        return;
      measure();
    };
    window.addEventListener("resize", onResize);

    const io = new IntersectionObserver(
      ([entry]) => {
        paused.current.offscreen = !entry.isIntersecting;
      },
      { threshold: 0 }
    );
    io.observe(section);
    const onVisibility = () => {
      paused.current.hidden = document.hidden;
    };
    document.addEventListener("visibilitychange", onVisibility);

    const pool_ = cards.current; // captured for cleanup
    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(capId);
      window.clearTimeout(hintId);
      window.clearTimeout(markId);
      scene.removeEventListener("wheel", onWheel);
      scene.removeEventListener("touchstart", onTouchStart);
      scene.removeEventListener("touchmove", onTouchMove);
      window.removeEventListener("resize", onResize);
      document.removeEventListener("visibilitychange", onVisibility);
      io.disconnect();
      gsap.killTweensOf(world.current);
      gsap.killTweensOf(travel);
      for (const c of pool_) {
        gsap.killTweensOf(c);
        c.el.remove();
      }
      cards.current = [];
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const links = SITE.nav.filter((l) => l.href !== "/work");

  return (
    <section
      ref={sectionRef}
      className="relative h-screen w-full select-none overflow-hidden"
      style={{ ...SETTLED_VARS, background: STAGE, touchAction: "none" }}
    >
      <div ref={sceneRef} className="absolute inset-0 overflow-hidden">
        {/* the 3D stage — z-position, not DOM order, decides what occludes */}
        <div
          aria-hidden
          className="absolute inset-0"
          style={{ perspective: `${PERSP}px`, perspectiveOrigin: "50% 50%" }}
        >
          <div
            ref={worldRef}
            className="absolute inset-0"
            style={{
              transformStyle: "preserve-3d",
              transformOrigin: "50% 50%",
            }}
          >
            <div
              ref={fieldRef}
              className="absolute inset-0"
              style={{ transformStyle: "preserve-3d" }}
            />
          </div>
        </div>

        {/* the settle: the theme field washing in over the frozen flight */}
        <div
          ref={veilRef}
          aria-hidden
          className="pointer-events-none absolute inset-0 z-10"
          style={{
            background: "rgb(var(--background-rgb))",
            opacity: FIELD_DIM,
          }}
        />

        {/* the gallery, building over the paper once it has covered the flight */}
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 z-[15]"
          style={{ opacity: "var(--room)" }}
        >
          {surface === "room" && <Gallery photos={photos} />}
          {surface === "flat" && (
            <div className="absolute inset-0" style={{ background: FLAT_LIGHT }} />
          )}
        </div>

        {/* the navigation, resolving around a wordmark that never moves */}
        <div
          ref={navRef}
          className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-[clamp(20px,4vh,40px)] px-[6vw] text-center"
          style={{ pointerEvents: "auto" }}
          onFocusCapture={() => {
            if (!arrived.current) enter.current();
          }}
        >
          <div className="eyebrow mono-tight !tracking-[0.28em]" style={ROW}>
            {SITE.tagline}
          </div>
          <h1
            ref={markRef}
            className="display"
            style={{
              /* in the gallery the name is vinyl on the far wall, so it is
                 sized to that wall rather than to the viewport */
              fontSize:
                surface === "room"
                  ? "clamp(38px, 7.4vw, 106px)"
                  : "clamp(56px, 12vw, 168px)",
              color: "var(--mark-ink)",
              transition: `color ${TITLE_FADE_MS}ms ease-out`,
            }}
          >
            {SITE.name}
          </h1>
          <div
            className="mono-tight flex flex-wrap items-center justify-center gap-x-7 gap-y-2.5 text-[13px] max-md:flex-col"
            style={{ ...ROW, color: "var(--dim)" }}
          >
            <a
              href={`mailto:${SITE.contact.email}`}
              className="border-b border-transparent transition-colors hover:border-current hover:text-[var(--foreground)]"
            >
              {SITE.contact.email}
            </a>
            <a
              href={`tel:${SITE.contact.phone.replace(/[^+\d]/g, "")}`}
              className="border-b border-transparent transition-colors hover:border-current hover:text-[var(--foreground)]"
            >
              {SITE.contact.phone}
            </a>
            <span>{SITE.contact.location}</span>
          </div>
          {/*
           * The ink is set explicitly, and in a class rather than inline.
           * Explicitly, because `color` inherits its COMPUTED value: the
           * body resolves --foreground before this section overrides it, so
           * anything here that does not name a colour inherits the body's —
           * near-white, and invisible once the paper has washed in. In a
           * class, because an inline colour outranks :hover.
           */}
          <Link
            href="/work"
            className="mono-tight mt-[clamp(4px,1.5vh,16px)] border px-9 py-4 text-[13px] uppercase !tracking-[0.18em] text-[var(--dim)] transition-colors hover:bg-[var(--foreground)] hover:text-[var(--background)]"
            style={{ ...ROW, borderColor: "var(--foreground)", borderRadius: 2 }}
          >
            See our work
          </Link>
          <nav
            className="mono-tight flex gap-8 text-[12px] uppercase !tracking-[0.14em]"
            style={ROW}
          >
            {links.map((l) => (
              <Link
                key={l.href}
                href={l.href}
                className="text-[var(--dim)] transition-colors hover:text-[var(--foreground)]"
              >
                {l.label}
              </Link>
            ))}
          </nav>
        </div>
      </div>

      {/* chrome: the push hint, the shortcut past it, and how far you are */}
      <div
        ref={hintRef}
        aria-hidden
        className="eyebrow pointer-events-none absolute inset-x-0 bottom-[clamp(58px,9vh,86px)] z-30 text-center opacity-0 !text-[var(--stage-dim)] transition-opacity duration-700"
      >
        Scroll to push through
      </div>
      <button
        ref={enterRef}
        type="button"
        onClick={() => enter.current()}
        className="eyebrow absolute bottom-[clamp(22px,3.4vh,34px)] left-1/2 z-30 hidden -translate-x-1/2 cursor-pointer px-2.5 py-2 !tracking-[0.2em] !text-[var(--stage-dim)] transition-colors hover:!text-[var(--stage-ink)]"
      >
        Enter →
      </button>
      <div
        ref={meterRef}
        aria-hidden
        className="pointer-events-none absolute bottom-0 left-0 z-30 h-px w-0"
        style={{ background: "var(--mark-ink)", opacity: 0 }}
      />
    </section>
  );
}
