/*
 * The intro's anchor grid (fathom.md §6) — where in the frame a card is
 * allowed to sit.
 *
 * Positions are stratified rather than random: the frame is divided into
 * deliberately more cells than there are cards (~2.6×), each card owns one
 * and jitters inside it. Cards therefore stay spread instead of clumping,
 * and recycled cards draw from many more positions than there are cards, so
 * the scatter keeps changing instead of cycling through the same few spots.
 */

import { ANCHOR_X, ANCHOR_Y, JITTER, MOBILE_BREAKPOINT, POOL } from "./tunables";

export type Grid = { cols: number; rows: number; cells: number };

export const isMobile = (vw: number) => vw < MOBILE_BREAKPOINT;

/**
 * Cells adapt to the viewport's aspect — a portrait phone gets more rows and
 * fewer columns, so the scatter still fills the frame.
 */
export function buildGrid(vw: number, vh: number): Grid {
  const target = Math.max(POOL + 6, Math.round(POOL * 2.6));
  const cols = Math.max(3, Math.round(Math.sqrt(target * (vw / vh))));
  const rows = Math.max(3, Math.ceil(target / cols));
  return { cols, rows, cells: cols * rows };
}

/** A screen anchor (px, relative to the frame's centre) inside cell `c`. */
export function anchorInCell(c: number, grid: Grid, vw: number, vh: number) {
  const col = c % grid.cols;
  const row = Math.floor(c / grid.cols) % grid.rows;
  const cx = ((col + 0.5) / grid.cols) * 2 - 1; // cell centre in [-1, 1]
  const cy = ((row + 0.5) / grid.rows) * 2 - 1;
  const jx = (Math.random() * 2 - 1) * (1 / grid.cols) * JITTER;
  const jy = (Math.random() * 2 - 1) * (1 / grid.rows) * JITTER;
  const nx = Math.min(1, Math.max(-1, cx + jx));
  const ny = Math.min(1, Math.max(-1, cy + jy));
  return { px: nx * vw * ANCHOR_X, py: ny * vh * ANCHOR_Y };
}

/**
 * How far a cell sits from the frame's centre. Recycling samples two free
 * cells and keeps the farther one, so respawns bias toward the outer frame
 * instead of clumping in the middle.
 */
export function cellRadius(c: number, grid: Grid): number {
  const col = c % grid.cols;
  const row = Math.floor(c / grid.cols) % grid.rows;
  const cx = ((col + 0.5) / grid.cols) * 2 - 1;
  const cy = ((row + 0.5) / grid.rows) * 2 - 1;
  return Math.hypot(cx, cy);
}
