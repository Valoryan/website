// The field guide: which constellations this visitor has found. No DOM in here.
import { STARS, hash, kindOf, makeSky, type Kind, type Sky } from './sky';
import { myths } from './myths';

export const MOST = 40;

/** A find is the date of its sky and the stars in the order they were joined: 2026-12-24.3-14-22 */
export interface Find { name: string; day: string; sky: Sky; clicks: number[] }

/** What to draw to get each kind. The page lists them in this order. */
export const hints: Record<Kind, string> = {
  line: 'Nearly a straight line',
  tall: 'A bent path, taller than it is wide',
  wide: 'A bent path, wider than it is tall',
  three: 'A closed loop of three stars',
  four: 'A closed loop of four stars',
  ring: 'A closed loop of five or more',
  tail: 'One loop with something hanging off it',
  fork: 'A path that branches, with no loops',
  web: 'Two loops or more',
};
export const TOTAL = Object.values(myths).flat().length;

/** The same stars joined the same way always get the same name. */
export function mythOf(sky: Sky, clicks: number[]): [string, string] {
  const options = myths[kindOf(sky, clicks)];
  return options[hash([...new Set(clicks)].sort((a, b) => a - b).join()) % options.length];
}

export const code = (day: string, clicks: number[]) => `${day}.${clicks.join('-')}`;

/** Reads a find back from its code, or returns null for anything that is not one. */
export function read(text: string): Find | null {
  const [, day, list] = text.match(/^(\d{4}-\d\d-\d\d)\.(\d+(?:-\d+)+)$/) ?? [];
  if (!day || Number.isNaN(Date.parse(day))) return null;
  const clicks = list.split('-').map(Number);
  if (clicks.length > MOST || clicks.some((c) => c >= STARS) || new Set(clicks).size < 3) return null;
  const sky = makeSky(day);
  return { name: mythOf(sky, clicks)[0], day, sky, clicks };
}

export type Guide = Map<string, Find>;
const PAIR = ['The Door', 'The Key'];

/** The Key’s story says it and the Door are never up on the same night. True, until someone finds both. */
export const opened = (guide: Guide) => {
  const [door, key] = PAIR.map((name) => guide.get(name));
  return !!door && !!key && door.day === key.day;
};

/** Keeps the latest find under each name, except that a Door and Key found together are kept for good. */
export function add(guide: Guide, find: Find) {
  if (!(PAIR.includes(find.name) && opened(guide))) guide.set(find.name, find);
}

export function load(saved: string | null): Guide {
  const guide: Guide = new Map();
  for (const text of (saved ?? '').split(' ')) {
    const find = read(text);
    if (find) add(guide, find);
  }
  return guide;
}
export const save = (guide: Guide) => [...guide.values()].map((f) => code(f.day, f.clicks)).join(' ');
