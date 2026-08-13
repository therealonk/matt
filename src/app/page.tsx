/*
 * Landing — the site's front door: the INTRO, and the GALLERY it ends in.
 *
 * A camera flight through the catalogue (fathom.md, plus the arrival in
 * components/fathom) that the visitor pushes through by scrolling. It
 * decelerates as they go and settles into a drawn gallery room carrying
 * the studio name, contact details and the on-ramp to the work. The
 * PORTFOLIO — the scrolling wall of the whole catalogue — stays where it
 * is, on /work.
 */

import Fathom from "@/components/fathom/Fathom";
import { IMAGE_CAP } from "@/components/fathom/tunables";
import { flightPhotoUrl, type Shoot } from "@/content/shoots";
import { getShoots } from "@/lib/dropbox/manifest";

/* Same five-minute Dropbox cadence as the portfolio. */
export const dynamic = "force-dynamic";

/**
 * The intro's photographs: every shoot's cover first, then every shoot's
 * second photo, and so on. A visitor therefore meets the catalogue's best
 * frames before anyone's outtakes, and one very deep shoot cannot crowd out
 * the rest. Capped at IMAGE_CAP so the field always holds a reserve to
 * rotate in without repeating itself on screen.
 */
function flightPhotos(shoots: Shoot[]): string[] {
  const urls: string[] = [];
  const deepest = Math.max(0, ...shoots.map((s) => s.photos.length));
  for (let round = 0; round < deepest && urls.length < IMAGE_CAP; round++) {
    for (const shoot of shoots) {
      const photo = shoot.photos[round];
      if (!photo) continue;
      urls.push(flightPhotoUrl(photo));
      if (urls.length >= IMAGE_CAP) break;
    }
  }
  return urls;
}

export default async function LandingPage() {
  const { shoots } = await getShoots();
  return (
    <main>
      <Fathom photos={flightPhotos(shoots)} />
    </main>
  );
}
