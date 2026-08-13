"use client";

/*
 * The GALLERY layer: the drawn room the intro settles into, and the
 * photographs hung in it.
 *
 * The room itself is one SVG string built in room.ts and injected as-is —
 * it is our own generated markup with nothing user-supplied in it, and
 * rebuilding several hundred quads as JSX would gain nothing.
 *
 * The photographs cannot live in that SVG (see room.ts), so they are real
 * <img> elements warped onto their wall corners by a matrix3d homography.
 * They sit in a wrapper carrying the same "slice" mapping the SVG uses —
 * scale to cover, centred — so the two layers stay locked together at every
 * viewport size.
 *
 * They are the SAME urls the intro's flight is already showing. By the
 * time the settle reaches the walls the browser has them decoded and
 * cached, so the gallery costs no network at all.
 */

import { useEffect, useRef, type CSSProperties } from "react";
import { ATRIUM } from "./room";
import { ROOM_H, ROOM_W } from "./tunables";

export default function Gallery({ photos }: { photos: string[] }) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const worksRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const host = hostRef.current;
    const works = worksRef.current;
    if (!host || !works) return;

    /* The SVG is sliced to cover; the photographs must be mapped the same. */
    const fit = () => {
      const w = host.clientWidth;
      const h = host.clientHeight;
      if (!w || !h) return;
      const k = Math.max(w / ROOM_W, h / ROOM_H);
      works.style.transform =
        `translate(${((w - ROOM_W * k) / 2).toFixed(2)}px, ` +
        `${((h - ROOM_H * k) / 2).toFixed(2)}px) scale(${k.toFixed(5)})`;
    };
    fit();

    const ro = new ResizeObserver(fit);
    ro.observe(host);
    return () => ro.disconnect();
  }, []);

  return (
    <div ref={hostRef} className="absolute inset-0">
      <div
        className="absolute inset-0 [&>svg]:block [&>svg]:h-full [&>svg]:w-full"
        dangerouslySetInnerHTML={{ __html: ATRIUM.svg }}
      />
      <div ref={worksRef} className="fathom-works">
        {ATRIUM.works.map((work, i) => (
          <div
            key={i}
            className="fathom-work"
            style={
              {
                width: work.w,
                height: work.h,
                transform: work.mIn,
                "--d": work.depth,
              } as CSSProperties
            }
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={photos[i % photos.length]} alt="" decoding="async" draggable={false} />
            <i className="lit" />
            <i className="haze" />
          </div>
        ))}
      </div>
    </div>
  );
}
