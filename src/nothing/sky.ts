// Random skies, and an honest search for a shape inside them. No DOM in here.
export const W = 1400;
export const H = 620;
export const STARS = 90;
export const SKIES = 100;
export const BLIND = 10;
export const MIN_SCALE = 0.7;
export const MAX_SCALE = 1.4;
const SLACK = 0.06; // how far off a star may sit, as a share of the shape's longest span

export interface Star { x: number; y: number; size: number }
export type Sky = Star[];

export function hash(text: string) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** mulberry32: small, seedable, and good enough to scatter stars. */
export function rng(seed: string) {
  let a = hash(seed);
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Uniform positions, nothing nudged apart. The clumps are what chance looks like. */
export function makeSky(seed: string): Sky {
  const r = rng(seed);
  return Array.from({ length: STARS }, () => ({ x: r() * W, y: r() * H, size: 1.6 + 3.6 * r() ** 3 }));
}

const dist = (a: Star, b: Star) => Math.hypot(a.x - b.x, a.y - b.y);

/**
 * Looks for `shape` in `sky` at any angle and at 0.7 to 1.4 times its size (no mirror images).
 * Lays the shape's two farthest stars on every ordered pair in the sky, then checks that each
 * remaining star has a different star near enough. Returns the closest fit as star numbers in the
 * order of `shape`, or null. With `any`, stops at the first fit.
 */
export function findShape(shape: Star[], sky: Sky, any = false): number[] | null {
  let a = 0, b = 1, span = 0;
  for (let i = 0; i < shape.length; i++)
    for (let j = i + 1; j < shape.length; j++) {
      const d = dist(shape[i], shape[j]);
      if (d > span) [a, b, span] = [i, j, d];
    }
  if (!span) return null;
  // Every star in coordinates where a is (0, 0) and b is (1, 0).
  const ux = (shape[b].x - shape[a].x) / span ** 2, uy = (shape[b].y - shape[a].y) / span ** 2;
  const rest = shape
    .map((s, k) => ({ k, dx: s.x - shape[a].x, dy: s.y - shape[a].y }))
    .filter(({ k }) => k !== a && k !== b)
    .map(({ k, dx, dy }) => ({ k, u: dx * ux + dy * uy, v: dy * ux - dx * uy }));

  let best: number[] | null = null, bestError = SLACK;
  for (let i = 0; i < sky.length; i++)
    for (let j = 0; j < sky.length; j++) {
      const vx = sky[j].x - sky[i].x, vy = sky[j].y - sky[i].y;
      const length = Math.hypot(vx, vy);
      if (i === j || length < span * MIN_SCALE || length > span * MAX_SCALE) continue;
      const fit: number[] = [];
      fit[a] = i;
      fit[b] = j;
      const used = new Set([i, j]);
      let worst = 0;
      for (const { k, u, v } of rest) {
        const x = sky[i].x + u * vx - v * vy, y = sky[i].y + u * vy + v * vx;
        let near = -1, nearest = bestError * length;
        for (let s = 0; s < sky.length; s++) {
          const ex = sky[s].x - x, ey = sky[s].y - y;
          if (ex < nearest && ex > -nearest && ey < nearest && ey > -nearest && !used.has(s)) {
            const d = Math.hypot(ex, ey);
            if (d < nearest) [near, nearest] = [s, d];
          }
        }
        if (near < 0) { worst = Infinity; break; }
        used.add(near);
        fit[k] = near;
        worst = Math.max(worst, nearest / length);
      }
      if (worst < bestError || (!rest.length && !best)) {
        best = fit;
        bestError = worst;
        if (any) return best;
      }
    }
  return best;
}

/** `count` stars joined without looking: wander from a random star to one of its six nearest. */
export function blindShape(sky: Sky, count: number, random: () => number): Star[] {
  const picked = [sky[Math.floor(random() * sky.length)]];
  while (picked.length < Math.min(count, sky.length)) {
    const from = picked[picked.length - 1];
    const near = sky.filter((s) => !picked.includes(s)).sort((p, q) => dist(p, from) - dist(q, from)).slice(0, 6);
    picked.push(near[Math.floor(random() * near.length)]);
  }
  return picked;
}

/** Links between consecutive clicks, each counted once. */
export function links(clicks: number[]): [number, number][] {
  const seen = new Map<string, [number, number]>();
  for (let i = 1; i < clicks.length; i++) {
    const pair: [number, number] = [Math.min(clicks[i - 1], clicks[i]), Math.max(clicks[i - 1], clicks[i])];
    if (pair[0] !== pair[1]) seen.set(pair.join(), pair);
  }
  return [...seen.values()];
}

export type Kind = 'line' | 'tall' | 'wide' | 'three' | 'four' | 'ring' | 'tail' | 'fork' | 'web';

/** What sort of thing was drawn, judged only by its geometry. */
export function kindOf(sky: Sky, clicks: number[]): Kind {
  const edges = links(clicks);
  const stars = [...new Set(clicks)];
  const degree = (s: number) => edges.filter((e) => e.includes(s)).length;
  const loops = edges.length - stars.length + 1;
  const most = Math.max(...stars.map(degree));
  if (loops > 1) return 'web';
  if (loops === 1) return most > 2 ? 'tail' : stars.length === 3 ? 'three' : stars.length === 4 ? 'four' : 'ring';
  if (most > 2) return 'fork';
  const ends = stars.filter((s) => degree(s) === 1);
  const length = edges.reduce((sum, [p, q]) => sum + dist(sky[p], sky[q]), 0);
  if (dist(sky[ends[0]], sky[ends[1]]) / length > 0.94) return 'line';
  const xs = stars.map((s) => sky[s].x), ys = stars.map((s) => sky[s].y);
  return Math.max(...ys) - Math.min(...ys) > Math.max(...xs) - Math.min(...xs) ? 'tall' : 'wide';
}
