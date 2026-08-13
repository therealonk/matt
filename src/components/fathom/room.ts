/*
 * The GALLERY — the one-point-perspective room the intro settles into, drawn.
 *
 * Not to be confused with the PORTFOLIO, the scrolling photo wall at /work
 * (components/aperture). This room is the intro's endpoint and the site's
 * navigation; it holds a handful of prints for life, not for browsing.
 *
 * Everything here is flat quads whose edges converge on a vanishing point:
 * walls, a recessed ceiling light, track rails, framed works receding into
 * the distance, and a floor that takes them all back. No photography, no 3D
 * library, nothing to load — the whole room is one SVG string, computed once
 * at module load because its geometry never depends on the viewport.
 *
 * The photographs are the exception. SVG's <image> only takes an affine
 * transform, so a rectangle can become a parallelogram but never a
 * trapezoid — and at this angle a frame's near edge is a third taller than
 * its far edge, which reads as broken. So each work's four corners are
 * solved into a homography and handed out as a CSS matrix3d for a real
 * <img> (see Gallery.tsx). The frame, its mat and its shadow stay in the
 * SVG and share those exact corners, so the two layers cannot drift apart.
 *
 * The lighting is the "grazing" scheme: a steep angle, a hot top edge on
 * each work, a hard fall to the bottom, and a dark room around it.
 */

import {
  ROOM_BACK,
  ROOM_BAYS,
  ROOM_DEPTH,
  ROOM_HANGS,
  ROOM_H,
  ROOM_MAT,
  ROOM_W,
  LIT,
  WORK_OVERSAMPLE,
} from "./tunables";

type Pt = [number, number];

const lerp = (a: Pt, b: Pt, t: number): Pt => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
];

const pts = (...p: Pt[]) => p.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ");

/**
 * The CSS transform that maps a `w`×`h` rectangle onto an arbitrary quad.
 *
 * Solves the eight unknowns of a plane homography, then packs them into the
 * column-major matrix3d CSS wants. The browser's own perspective divide does
 * the rest — which is the only way to land a rectangle on a trapezoid.
 *
 * The source rectangle is not arbitrary: it is the element the browser
 * rasterises before this transform touches it, so it has to be sized to the
 * quad. See `plate` below.
 */
function matrix3d(quad: Pt[], sw: number, sh: number): string {
  const src: Pt[] = [[0, 0], [sw, 0], [sw, sh], [0, sh]];
  const m: number[][] = [];
  for (let i = 0; i < 4; i++) {
    const [x, y] = src[i];
    const [u, v] = quad[i];
    m.push([x, y, 1, 0, 0, 0, -x * u, -y * u, u]);
    m.push([0, 0, 0, x, y, 1, -x * v, -y * v, v]);
  }
  // Gaussian elimination with partial pivoting
  for (let c = 0; c < 8; c++) {
    let piv = c;
    for (let r = c + 1; r < 8; r++)
      if (Math.abs(m[r][c]) > Math.abs(m[piv][c])) piv = r;
    [m[c], m[piv]] = [m[piv], m[c]];
    const d = m[c][c];
    for (let k = c; k <= 8; k++) m[c][k] /= d;
    for (let r = 0; r < 8; r++) {
      if (r === c) continue;
      const f = m[r][c];
      if (!f) continue;
      for (let k = c; k <= 8; k++) m[r][k] -= f * m[c][k];
    }
  }
  const [a, b, c0, d0, e, f, g, h] = m.map((row) => row[8]);
  const out = [a, d0, 0, g, b, e, 0, h, 0, 0, 1, 0, c0, f, 0, 1];
  return `matrix3d(${out.map((v) => v.toFixed(6)).join(",")})`;
}

export type Work = {
  /** transform for the photograph inside the mat opening */
  mIn: string;
  /** the element the transform maps from, in px */
  w: number;
  h: number;
  /** 0 near → 1 far, for atmospheric perspective */
  depth: number;
};

const dist = (a: Pt, b: Pt) => Math.hypot(a[0] - b[0], a[1] - b[1]);

/**
 * How big to build the element a photograph is warped from.
 *
 * A transform does not change how many pixels the browser rasterises: the
 * element is painted at its own CSS size and the matrix stretches that
 * bitmap. Mapped from a 100px square, the nearest work — 163×242 in room
 * units, and half again that on a retina screen — was being blown up around
 * eightfold, which is what "blurry" was. It was also being distorted: a
 * square crop stretched onto a portrait opening.
 *
 * So each work is built at its own opening's proportions (no stretch) and
 * at WORK_OVERSAMPLE times its room-unit size, since the room is itself
 * scaled to cover the viewport and then again by device pixel ratio. 2.5
 * lands the nearest work at ~600px, which is also about all the flight
 * derivative it is drawn from actually holds.
 */
function plate(quad: Pt[]): { w: number; h: number } {
  const w = (dist(quad[0], quad[1]) + dist(quad[3], quad[2])) / 2;
  const h = (dist(quad[0], quad[3]) + dist(quad[1], quad[2])) / 2;
  return {
    w: Math.round(w * WORK_OVERSAMPLE),
    h: Math.round(h * WORK_OVERSAMPLE),
  };
}

/** t: 0 near → 1 far · s: 0 left → 1 right · h: 0 floor → 1 ceiling. */
function makeRoom() {
  const [bx0, by0, bx1, by1] = ROOM_BACK;
  const nfl: Pt = [0, 0], nfr: Pt = [ROOM_W, 0];
  const nbl: Pt = [0, ROOM_H], nbr: Pt = [ROOM_W, ROOM_H];
  const ffl: Pt = [bx0, by0], ffr: Pt = [bx1, by0];
  const fbl: Pt = [bx0, by1], fbr: Pt = [bx1, by1];

  /** World depth → screen depth. Distance compresses as it recedes. */
  const d = (t: number) => (t * ROOM_DEPTH) / (1 + t * (ROOM_DEPTH - 1));

  const P = (t: number, s: number, h: number): Pt => {
    const u = d(t);
    const floor = lerp(lerp(nbl, fbl, u), lerp(nbr, fbr, u), s);
    const ceil = lerp(lerp(nfl, ffl, u), lerp(nfr, ffr, u), s);
    return lerp(floor, ceil, h);
  };
  const wall = (side: "l" | "r", t: number, h: number) =>
    P(t, side === "l" ? 0 : 1, h);

  const works: Work[] = [];
  const o: string[] = [];

  o.push(
    `<svg viewBox="0 0 ${ROOM_W} ${ROOM_H}" preserveAspectRatio="xMidYMid slice" ` +
      `xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false"><defs>` +
      `<linearGradient id="fmWl" x1="0" y1="0" x2="1" y2="0">` +
      `<stop offset="0" stop-color="var(--room-shadow)"/>` +
      `<stop offset="0.62" stop-color="var(--room-wall)"/>` +
      `<stop offset="1" stop-color="var(--room-lit)"/></linearGradient>` +
      `<linearGradient id="fmWr" x1="1" y1="0" x2="0" y2="0">` +
      `<stop offset="0" stop-color="var(--room-shadow)"/>` +
      `<stop offset="0.62" stop-color="var(--room-wall)"/>` +
      `<stop offset="1" stop-color="var(--room-lit)"/></linearGradient>` +
      `<linearGradient id="fmFl" x1="0" y1="0" x2="0" y2="1">` +
      `<stop offset="0" stop-color="var(--room-lit)"/>` +
      `<stop offset="0.30" stop-color="var(--room-floor)"/>` +
      `<stop offset="1" stop-color="var(--room-shadow)"/></linearGradient>` +
      `<linearGradient id="fmCl" x1="0" y1="1" x2="0" y2="0">` +
      `<stop offset="0" stop-color="var(--room-wall)"/>` +
      `<stop offset="1" stop-color="var(--room-shadow)"/></linearGradient>` +
      `<radialGradient id="fmSpot" cx="0.5" cy="0.10" r="0.78">` +
      `<stop offset="0" stop-color="#fff" stop-opacity="0.92"/>` +
      `<stop offset="0.26" stop-color="#fff" stop-opacity="0.54"/>` +
      `<stop offset="0.58" stop-color="#fff" stop-opacity="0.18"/>` +
      `<stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>` +
      `<radialGradient id="fmGlow" cx="0.5" cy="0.5" r="0.5">` +
      `<stop offset="0" stop-color="#fff" stop-opacity="0.95"/>` +
      `<stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>` +
      `<linearGradient id="fmWash" x1="0" y1="0" x2="0" y2="1">` +
      `<stop offset="0" stop-color="#fff" stop-opacity="0.85"/>` +
      `<stop offset="0.5" stop-color="#fff" stop-opacity="0.30"/>` +
      `<stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>` +
      `<linearGradient id="fmRefl" x1="0" y1="0" x2="0" y2="1">` +
      `<stop offset="0" stop-color="#000" stop-opacity="0.34"/>` +
      `<stop offset="1" stop-color="#000" stop-opacity="0"/></linearGradient>` +
      `<radialGradient id="fmVig" cx="0.5" cy="0.46" r="0.78">` +
      `<stop offset="0.38" stop-color="#000" stop-opacity="0"/>` +
      `<stop offset="1" stop-color="#000" stop-opacity="1"/></radialGradient>` +
      `<filter id="fmSoft" x="-30%" y="-30%" width="160%" height="160%">` +
      `<feGaussianBlur stdDeviation="17"/></filter>` +
      `<filter id="fmSoft2" x="-45%" y="-45%" width="190%" height="190%">` +
      `<feGaussianBlur stdDeviation="6"/></filter>` +
      `<clipPath id="fmL"><polygon points="${pts(nfl, ffl, fbl, nbl)}"/></clipPath>` +
      `<clipPath id="fmR"><polygon points="${pts(nfr, ffr, fbr, nbr)}"/></clipPath>` +
      `<clipPath id="fmC"><polygon points="${pts(nfl, ffl, ffr, nfr)}"/></clipPath>` +
      `<clipPath id="fmF"><polygon points="${pts(nbl, fbl, fbr, nbr)}"/></clipPath>` +
      `</defs>`
  );

  // ---- surfaces ----
  o.push(`<polygon points="${pts(nfl, ffl, ffr, nfr)}" fill="url(#fmCl)"/>`);
  o.push(`<polygon points="${pts(nbl, fbl, fbr, nbr)}" fill="url(#fmFl)"/>`);
  o.push(`<polygon points="${pts(nfl, ffl, fbl, nbl)}" fill="url(#fmWl)"/>`);
  o.push(`<polygon points="${pts(nfr, ffr, fbr, nbr)}" fill="url(#fmWr)"/>`);
  o.push(
    `<rect x="${bx0}" y="${by0}" width="${bx1 - bx0}" height="${by1 - by0}" fill="var(--room-lit)"/>`
  );

  // ---- the ceiling light, and what it throws back ----
  const [st0, st1, ss0, ss1] = [0.08, 0.82, 0.29, 0.71];
  const cove = [P(st0, ss0, 1), P(st0, ss1, 1), P(st1, ss1, 1), P(st1, ss0, 1)];
  const coveIn = [
    P(st0 + 0.03, ss0 + 0.028, 1), P(st0 + 0.03, ss1 - 0.028, 1),
    P(st1 - 0.025, ss1 - 0.028, 1), P(st1 - 0.025, ss0 + 0.028, 1),
  ];
  o.push(
    `<g clip-path="url(#fmC)">` +
      `<polygon points="${pts(...cove)}" fill="var(--room-lit)"/>` +
      `<polygon points="${pts(...cove)}" fill="none" stroke="#fff" stroke-width="8" opacity="0.9"/>` +
      `<polygon points="${pts(...coveIn)}" fill="#fff" opacity="${LIT.panel}"/>` +
      `<polygon points="${pts(...cove)}" fill="#fff" filter="url(#fmSoft)" opacity="${LIT.bloom}"/>` +
      `</g>`
  );
  o.push(
    `<ellipse cx="${ROOM_W / 2}" cy="${by0}" rx="${(ROOM_W * 0.52).toFixed(0)}" ` +
      `ry="${(ROOM_H * 0.46).toFixed(0)}" fill="url(#fmGlow)" opacity="${LIT.spill}"/>`
  );

  // ---- the track rails ----
  for (const s of [0.155, 0.845]) {
    const a = P(0.015, s, 1);
    const b = P(0.97, s, 1);
    o.push(
      `<line x1="${a[0].toFixed(1)}" y1="${a[1].toFixed(1)}" x2="${b[0].toFixed(1)}" ` +
        `y2="${b[1].toFixed(1)}" stroke="#1e1e1c" stroke-width="1.8" opacity="0.42"/>`
    );
  }

  // ---- the walls: a fixture and a work per bay ----
  const bases: { a: Pt; b: Pt; topY: number }[] = [];
  for (const side of ["l", "r"] as const) {
    const g: string[] = [`<g clip-path="url(#fm${side.toUpperCase()})">`];
    const wq = [wall(side, 0, 1), wall(side, 1, 1), wall(side, 1, 0), wall(side, 0, 0)];
    g.push(`<polygon points="${pts(...wq)}" fill="url(#fmWash)" opacity="${LIT.wash}"/>`);

    ROOM_BAYS.forEach(([t0b, t1b], i) => {
      const mid = (t0b + t1b) / 2;
      const depth = d(mid);
      const k = Math.max(0.18, 1 - depth);

      const fx = P(mid, side === "l" ? 0.155 : 0.845, 1);
      g.push(
        `<g opacity="${LIT.fixture}">` +
          `<rect x="${(fx[0] - 1.5 * k).toFixed(1)}" y="${fx[1].toFixed(1)}" ` +
          `width="${(3 * k).toFixed(1)}" height="${(9 * k).toFixed(1)}" fill="#1e1e1c"/>` +
          `<ellipse cx="${fx[0].toFixed(1)}" cy="${(fx[1] + 11 * k).toFixed(1)}" ` +
          `rx="${(6 * k).toFixed(1)}" ry="${(4.4 * k).toFixed(1)}" fill="#232321"/></g>`
      );

      const top = wall(side, mid, 1);
      const bot = wall(side, mid, 0);
      const hgt = bot[1] - top[1];
      g.push(
        `<ellipse cx="${top[0].toFixed(1)}" cy="${(top[1] + hgt * 0.3).toFixed(1)}" ` +
          `rx="${Math.max(44, 190 * k).toFixed(1)}" ry="${Math.max(80, 330 * k).toFixed(1)}" ` +
          `fill="url(#fmSpot)" filter="url(#fmSoft)" opacity="${LIT.spot}"/>`
      );

      const [h0, h1] = ROOM_HANGS[i];
      const a = t0b + (t1b - t0b) * 0.12;
      const b = t1b - (t1b - t0b) * 0.12;
      const outer = [wall(side, a, h1), wall(side, b, h1), wall(side, b, h0), wall(side, a, h0)];
      const ia = a + (b - a) * ROOM_MAT;
      const ib = b - (b - a) * ROOM_MAT;
      const ih0 = h0 + (h1 - h0) * ROOM_MAT;
      const ih1 = h1 - (h1 - h0) * ROOM_MAT;
      const inner = [wall(side, ia, ih1), wall(side, ib, ih1), wall(side, ib, ih0), wall(side, ia, ih0)];

      g.push(
        `<polygon points="${pts(...outer)}" fill="#000" opacity="0.16" ` +
          `filter="url(#fmSoft2)" transform="translate(0,8)"/>`
      );
      g.push(
        `<polygon points="${pts(...outer)}" fill="#fff" stroke="var(--room-line)" stroke-width="1.1"/>`
      );

      const p = plate(inner);
      works.push({ mIn: matrix3d(inner, p.w, p.h), ...p, depth: +depth.toFixed(4) });
      bases.push({ a: wall(side, a, 0), b: wall(side, b, 0), topY: wall(side, a, h0)[1] });
    });

    const b0 = wall(side, 0, 0.034);
    const b1 = wall(side, 1, 0.034);
    const f0 = wall(side, 0, 0);
    const f1 = wall(side, 1, 0);
    g.push(`<polygon points="${pts(b0, b1, f1, f0)}" fill="var(--room-shadow)" opacity="0.5"/>`);
    // a doorway standing open at the far end
    const nq = [wall(side, 0.94, 0.62), wall(side, 1, 0.62), wall(side, 1, 0), wall(side, 0.94, 0)];
    g.push(`<polygon points="${pts(...nq)}" fill="var(--room-shadow)"/>`);
    g.push(`</g>`);
    o.push(g.join(""));
  }

  // ---- the floor: the works taken back, and the light standing on it ----
  const fg: string[] = [`<g clip-path="url(#fmF)">`];
  for (const { a, b, topY } of bases) {
    const drop = (a[1] - topY) * 0.95;
    const q: Pt[] = [
      a, b,
      [b[0] + (b[0] - a[0]) * 0.04, b[1] + drop],
      [a[0] - (b[0] - a[0]) * 0.04, a[1] + drop],
    ];
    fg.push(
      `<polygon points="${pts(...q)}" fill="url(#fmRefl)" filter="url(#fmSoft2)" opacity="${LIT.reflect}"/>`
    );
  }
  for (const [t0b, t1b] of ROOM_BAYS) {
    for (const s of [0.03, 0.97]) {
      const p = P((t0b + t1b) / 2, s, 0);
      const k = Math.max(0.2, 1 - d((t0b + t1b) / 2));
      fg.push(
        `<ellipse cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" rx="${(200 * k).toFixed(0)}" ` +
          `ry="${(86 * k).toFixed(0)}" fill="url(#fmGlow)" opacity="${LIT.floor}"/>`
      );
    }
  }
  const cx = (bx0 + bx1) / 2;
  fg.push(
    `<ellipse cx="${cx}" cy="${by1}" rx="${((bx1 - bx0) * 1.3).toFixed(0)}" ` +
      `ry="${((ROOM_H - by1) * 0.6).toFixed(0)}" fill="url(#fmGlow)" opacity="0.7"/>`
  );
  fg.push(`<rect x="0" y="${by1}" width="${ROOM_W}" height="${ROOM_H - by1}" fill="#fff" opacity="0.08"/>`);
  fg.push(`</g>`);
  o.push(fg.join(""));

  // ---- the air in the room, and its edges ----
  o.push(
    `<ellipse cx="${cx}" cy="${(by0 + by1) / 2}" rx="${((bx1 - bx0) * 1.8).toFixed(0)}" ` +
      `ry="${((by1 - by0) * 1.5).toFixed(0)}" fill="url(#fmGlow)" opacity="${LIT.haze}"/>`
  );
  o.push(`<rect width="${ROOM_W}" height="${ROOM_H}" fill="url(#fmVig)" opacity="${LIT.vignette}"/>`);
  o.push(`</svg>`);

  return { svg: o.join(""), works };
}

/** Computed once: the room never changes shape, only its scale on screen. */
export const ATRIUM = makeRoom();
