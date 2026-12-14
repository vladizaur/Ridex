// The photos the adventure look uses, resized by the Astro build (astro:assets) into webp at a few widths.
// `pic` gives a ready img (src, srcset, sizes, width, height); `later` gives the same as data-src / data-srcset,
// for the terrain scenes that src/motion/ride.ts fills only when a visitor reaches for the switch.
import { getImage } from 'astro:assets';
import type { ImageMetadata } from 'astro';
import welcome from '../assets/photos/welcome.jpeg';
import valleyRoad from '../assets/photos/valley-road.jpeg';
import cornering from '../assets/photos/cornering.jpg';
import tourRoad from '../assets/photos/tour-road.jpg';
import campBriefing from '../assets/photos/camp-briefing.jpg';
import circuitPits from '../assets/photos/circuit-pits.jpg';
import summit from '../assets/photos/summit.jpeg';
import campTrail from '../assets/photos/camp-trail.jpg';
import badgeTour from '../assets/badges/on-road-tour-guide.png';
import badgeOff from '../assets/badges/off-road-instructor.png';
import badgeSafety from '../assets/badges/safety-instructor.png';

export const photo = { welcome, valleyRoad, cornering, tourRoad, campBriefing, circuitPits, summit, campTrail };

export const badges = [
  { src: badgeTour, alt: 'BMW Motorrad On Road Tour Guide' },
  { src: badgeOff, alt: 'BMW Motorrad Off Road Instructor' },
  { src: badgeSafety, alt: 'BMW Motorrad Safety Instructor' },
];

// What each course shows: its hero (a wide photo), its card photo and the card's alt text.
export const courseArt: Record<string, { hero: ImageMetadata; card: ImageMetadata; alt: string }> = {
  'off-road-camp': { hero: campTrail, card: campBriefing, alt: 'Cursanți RideX Off-Road Camp la briefing, în câmp' },
  'cornering-experience': { hero: cornering, card: circuitPits, alt: 'Motociclete pe circuit, la boxe' },
  'classic-tour': { hero: tourRoad, card: summit, alt: 'Motociclist lângă motocicletă, pe vârf de munte, deasupra norilor' },
  'ridex-transylvania-tour': { hero: valleyRoad, card: valleyRoad, alt: 'Motociclist pe un drum de pământ deasupra văii' },
};

const steps = [480, 720, 960, 1280, 1600, 1920];
const widthsFor = (src: ImageMetadata, max: number) => {
  const top = Math.min(src.width, max);
  return [...steps.filter((w) => w < top), top];
};

export async function pic(src: ImageMetadata, sizes: string, max = 1920, quality = 70) {
  const widths = widthsFor(src, max);
  const w = widths[widths.length - 1];
  const img = await getImage({ src, width: w, widths, sizes, format: 'webp', quality });
  return { src: img.src, srcset: img.srcSet.attribute, sizes, width: w, height: Math.round((w * src.height) / src.width) };
}

const BLANK = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';

export async function later(src: ImageMetadata, sizes: string, max = 1920, quality = 70) {
  const p = await pic(src, sizes, max, quality);
  // a 1x1 blank keeps a src on the tag (valid HTML, nothing fetched) until the scene asks for the real one
  return { src: BLANK, 'data-src': p.src, 'data-srcset': p.srcset, sizes, width: p.width, height: p.height };
}
