/*
 * Shoot types and photo URLs — shared by server and client.
 *
 * The catalogue itself lives in Dropbox and is built by
 * src/lib/dropbox/manifest.ts (server only). This module holds just the
 * shapes and the URL helpers, so client components can import it freely.
 *
 * Photo URLs are keyed by the Dropbox `rev` (its version id). That makes
 * every URL immutable: edit a photo in Dropbox and the rev changes, the
 * URL changes, and caches update by themselves — no purging.
 */

import { encodePath } from "@/lib/photo-path";

export { encodePath, decodePath } from "@/lib/photo-path";

export type CameraData = {
  body: string;
  lens: string;
  focalLength: string;
  aperture: string;
  shutter: string;
  iso: string;
};

export type ShootPhoto = {
  /** File name as it appears in Dropbox. */
  name: string;
  /** Dropbox path (lower-cased), inside the app folder. */
  path: string;
  /** Dropbox version id. */
  rev: string;
  size: number;
  /** Read from the photo's EXIF; absent when it carries none. */
  camera?: CameraData;
};

export type Shoot = {
  id: string;
  title: string;
  category: string;
  description: string;
  location: string;
  year: number | null;
  /** photos[0] is the cover shown on the wall. */
  photos: ShootPhoto[];
  /** Files that couldn't be used, for the audit script. */
  skipped: { name: string; reason: string }[];
};

const derivativeUrl = (kind: "wall" | "flight", photo: ShootPhoto) =>
  `/api/photo/${kind}/${photo.rev}/${encodePath(photo.path)}`;

/**
 * Wall-sized photo (~1150px): as much detail as a gallery frame can show.
 */
export const wallPhotoUrl = (photo: ShootPhoto) => derivativeUrl("wall", photo);

/** Wall-sized cover: the frame a shoot shows on the wall. */
export const wallUrl = (shoot: Shoot) => wallPhotoUrl(shoot.photos[0]);

/**
 * Flight-sized photo (~576px): what the landing's cards load. A card is
 * 130px wide on screen half the time and wider than 600px only 4% of it,
 * so the wall derivative would be several times more image than it can
 * show — and there are fourteen of them on the front door.
 */
export const flightPhotoUrl = (photo: ShootPhoto) =>
  derivativeUrl("flight", photo);

/** Full-quality original: what the detail view shows. Never resized. */
export const photoUrl = (shoot: Shoot, photo: ShootPhoto) =>
  `/api/photo/full/${photo.rev}/${encodePath(photo.path)}`;

/** The cover at full quality — the detail view's first frame. */
export const coverUrl = (shoot: Shoot) => photoUrl(shoot, shoot.photos[0]);
