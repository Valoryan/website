// The mountain, seen face on like a trail map: x runs across it, y runs down it. One unit is about a yard.
export type Pt = [number, number];
export interface Peak { x: number; top: number; r: number; }
export interface Shape { w: number; h: number; seed: number; steep: number; peaks: Peak[]; }

export const STRIP = 50; // how far above the base line still counts as the village

export const rng = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
export const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

const hash = (x: number, y: number, seed: number) => {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
const ease = (t: number) => t * t * (3 - 2 * t);
const noise = (x: number, y: number, seed: number) => {
  const i = Math.floor(x), j = Math.floor(y), u = ease(x - i), v = ease(y - j);
  const top = hash(i, j, seed) * (1 - u) + hash(i + 1, j, seed) * u;
  const low = hash(i, j + 1, seed) * (1 - u) + hash(i + 1, j + 1, seed) * u;
  return top * (1 - v) + low * v;
};

export class Terrain {
  shape: Shape;
  baseY: number;
  top: number;
  village: number;
  constructor(shape: Shape) {
    this.shape = shape;
    this.baseY = shape.h - 130;
    this.top = Math.min(...shape.peaks.map((p) => p.top));
    this.village = shape.w * 0.5;
  }
  /** Height of the skyline at x. */
  ridge(x: number) {
    const { peaks, seed } = this.shape;
    let up = 0;
    for (const p of peaks) {
      const d = Math.min(1, Math.abs(x - p.x) / p.r);
      const rise = (this.baseY - p.top) * (1 - d) ** 1.15 * (1 + 0.35 * d);
      up = Math.max(up, rise) + Math.min(up, rise) * 0.12;
    }
    const rough = (noise(x / 120, 3, seed) - 0.5) * 70 + (noise(x / 34, 9, seed) - 0.5) * 20;
    const edge = ease(clamp(Math.min(x, this.shape.w - x) / 260, 0, 1)); // both sides run down to the valley floor
    return clamp(this.baseY - (up + rough * Math.min(1, up / 220)) * edge, this.top - 30, this.baseY - 6);
  }
  /** 0 at the village, 1 at the highest peak. */
  alt(y: number) { return clamp((this.baseY - y) / (this.baseY - this.top), 0, 1); }
  /** Pitch if you ski straight down here. */
  steep(x: number, y: number) {
    const { seed, steep } = this.shape;
    const n = noise(x / 330, y / 260, seed + 5) * 0.7 + noise(x / 140, y / 120, seed + 6) * 0.3;
    return clamp(steep * (0.5 + 0.5 * this.alt(y) + (n - 0.5) * 1.15), 0.26, 1.6);
  }
  /** Bumps used only for shading. */
  relief(x: number, y: number) {
    const s = this.shape.seed;
    return noise(x / 210 + y / 900, y / 420, s + 11) * 1.5 + noise(x / 80, y / 170, s + 12) * 0.5 + noise(x / 30, y / 46, s + 13) * 0.1;
  }
  treeline(x: number) { return this.top + (this.baseY - this.top) * (0.17 + (noise(x / 160, 1, this.shape.seed + 20) - 0.5) * 0.16); }
  /** Bare meadows in the forest. */
  meadow(x: number, y: number) { return noise(x / 170, y / 130, this.shape.seed + 30) > 0.76; }
  inside([x, y]: Pt, margin = 8) { return x > 30 && x < this.shape.w - 30 && y >= this.ridge(x) + margin && y <= this.baseY + 24; }
}

export const dist = (a: Pt, b: Pt) => Math.hypot(a[0] - b[0], a[1] - b[1]);
export const lengthOf = (pts: Pt[]) => pts.reduce((sum, p, i) => (i ? sum + dist(pts[i - 1], p) : 0), 0);

/** Evenly spaced points along a line, close to `gap` apart. */
export const resample = (pts: Pt[], gap: number): Pt[] => {
  const total = lengthOf(pts), n = Math.max(1, Math.round(total / gap)), step = total / n;
  const out: Pt[] = [pts[0]];
  let i = 1, from = pts[0], left = step;
  while (out.length < n && i < pts.length) {
    const d = dist(from, pts[i]);
    if (d < left) { left -= d; from = pts[i++]; continue; }
    const t = left / d;
    from = [from[0] + (pts[i][0] - from[0]) * t, from[1] + (pts[i][1] - from[1]) * t];
    out.push(from);
    left = step;
  }
  out.push(pts[pts.length - 1]);
  return out;
};

/** A hand-drawn line made smooth, always heading downhill. */
export const smooth = (raw: Pt[]): Pt[] => {
  let pts = resample(raw, 12);
  for (let pass = 0; pass < 4; pass++) {
    pts = pts.map((p, i) => (i === 0 || i === pts.length - 1 ? p
      : [(pts[i - 1][0] + 2 * p[0] + pts[i + 1][0]) / 4, (pts[i - 1][1] + 2 * p[1] + pts[i + 1][1]) / 4]));
  }
  pts = resample(pts, 10);
  for (let i = 1; i < pts.length; i++) pts[i] = [pts[i][0], Math.max(pts[i][1], pts[i - 1][1] + 0.1)];
  return pts.map(([x, y]) => [Math.round(x * 10) / 10, Math.round(y * 10) / 10]);
};

/** How hard a trail is: the pitch of its steepest third, counting only how directly it heads downhill. */
export const pitchOf = (t: Terrain, pts: Pt[]) => {
  const pitches: number[] = [];
  for (let i = 1; i < pts.length; i++) {
    const a = pts[Math.max(0, i - 3)], b = pts[Math.min(pts.length - 1, i + 2)];
    pitches.push(t.steep(pts[i][0], pts[i][1]) * clamp((b[1] - a[1]) / (dist(a, b) || 1), 0, 1));
  }
  pitches.sort((a, b) => b - a);
  const n = Math.max(1, Math.round(pitches.length / 3));
  return pitches.slice(0, n).reduce((s, p) => s + p, 0) / n;
};
export const LIMITS = [0.44, 0.68, 0.95];
export const gradeOf = (pitch: number) => LIMITS.filter((l) => pitch >= l).length;
