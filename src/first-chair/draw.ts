// Paints the mountain. It reads the game and never changes it.
import { GRADES, LIFTS } from './data.ts';
import { NIGHT_SECONDS, OPEN, type Game, type Guest } from './sim.ts';
import { LIMITS, clamp, rng, type Pt } from './terrain.ts';

const INK = '#241a5a', HILL1 = '#3b2c8c', HILL2 = '#6a55d6', HILL3 = '#b9adff', PALE = '#e9e5ff', CORAL = '#ff5a36';
const COATS = [CORAL, '#5540c9', '#c2408f', '#f2a71b', '#1f9e8f', '#241a5a'];
export const GRADE_COLORS = ['#1c8a58', '#2f6be0', '#17112f', '#17112f'];

const TINTS = [[94, 201, 140, 165], [104, 152, 255, 165], [92, 74, 158, 185], [30, 21, 68, 205]];

export interface Plan { kind: 'lift' | 'trail' | 'hut'; type?: string; pts: Pt[]; ok: boolean; grade?: number; hover?: Pt; }
export interface Pick { kind: 'lift' | 'trail' | 'hut' | 'guest'; id: number; }
interface Tree { x: number; y: number; s: number; v: number; }

export class Painter {
  g: Game;
  cv: HTMLCanvasElement;
  c: CanvasRenderingContext2D;
  back = document.createElement('canvas');
  w = 0; h = 0; dpr = 1;
  x = 0; y = 0; zoom = 1; // the world point in the middle of the screen, and screen pixels per unit
  private shade!: HTMLCanvasElement;
  private pitch!: HTMLCanvasElement;
  private ridge!: Path2D;
  private skyline!: Path2D;
  private trees: Tree[] = [];
  private live: Tree[] = [];
  private sprites: HTMLCanvasElement[] = [];
  private dirty = true;
  private flakes: number[][] = Array.from({ length: 260 }, () => [Math.random(), Math.random(), 0.4 + Math.random() * 0.6]);
  private stars: number[][];
  private snowy = -1;
  private far!: Path2D[];
  top = 0; bottom = 0; // space the page's own bars take up

  constructor(cv: HTMLCanvasElement, g: Game) {
    this.cv = cv; this.c = cv.getContext('2d')!; this.g = g;
    const r = rng(9);
    this.stars = Array.from({ length: 130 }, () => [r(), r() * 0.6, 0.6 + r() * 1.3]);
    this.setGame(g);
  }

  setGame(g: Game) {
    this.g = g;
    const { land } = g, { w, h } = land.shape, r = rng(land.shape.seed + 1);
    this.shade = document.createElement('canvas'); this.pitch = document.createElement('canvas');
    const cell = 6, cw = Math.ceil(w / cell), ch = Math.ceil(h / cell);
    for (const cv of [this.shade, this.pitch]) { cv.width = cw; cv.height = ch; }
    const a = this.shade.getContext('2d')!.createImageData(cw, ch), b = this.pitch.getContext('2d')!.createImageData(cw, ch);
    for (let j = 0; j < ch; j++) {
      for (let i = 0; i < cw; i++) {
        const x = i * cell, y = j * cell, k = (j * cw + i) * 4, treeline = land.treeline(x);
        const light = clamp(0.5 + (land.relief(x + 9, y) - land.relief(x - 9, y)) * 2.6 - (land.relief(x, y + 9) - land.relief(x, y - 9)) * 0.9, 0, 1);
        const woods = clamp((y - treeline) / 60 + 0.5, 0, 1) * clamp((land.baseY - y) / 30, 0, 1);
        // High snow runs from lavender to white. The forest floor is a step darker, so cut trails stand out.
        const lo = [196 - 34 * woods, 186 - 38 * woods, 245 - 12 * woods], hi = [253 - 46 * woods, 252 - 52 * woods, 255 - 3 * woods];
        for (let q = 0; q < 3; q++) a.data[k + q] = lo[q] + (hi[q] - lo[q]) * light;
        a.data[k + 3] = 255;
        // Soft edges between the bands, so the overlay does not look like pixels.
        const p = land.steep(x, y), tint = [...TINTS[0]];
        LIMITS.forEach((l, n) => { const t = clamp((p - l) / 0.03 + 0.5, 0, 1); for (let q = 0; q < 4; q++) tint[q] += (TINTS[n + 1][q] - tint[q]) * t; });
        for (let q = 0; q < 4; q++) b.data[k + q] = tint[q];
      }
    }
    this.shade.getContext('2d')!.putImageData(a, 0, 0); this.pitch.getContext('2d')!.putImageData(b, 0, 0);
    this.ridge = new Path2D(); this.ridge.moveTo(0, h); this.skyline = new Path2D();
    for (let x = 0; x <= w; x += 6) { this.ridge.lineTo(x, land.ridge(x)); this.skyline.lineTo(x, land.ridge(x)); }
    this.ridge.lineTo(w, h); this.ridge.closePath();
    this.far = [0, 1].map((n) => {
      const p = new Path2D(), s = land.shape.seed + n * 3;
      p.moveTo(-3000, h);
      for (let x = -3000; x <= w + 3000; x += 40) p.lineTo(x, land.baseY - (n ? 210 : 330) - Math.sin(x / 310 + s) * 70 - Math.sin(x / 137 + s * 2) * 32 - Math.sin(x / 53 + s) * 8);
      p.lineTo(w + 3000, h); p.closePath();
      return p;
    });
    this.trees = [];
    for (let y = land.top; y < land.baseY + 6; y += 15) {
      for (let x = 14; x < w; x += 17) {
        const tx = x + (r() - 0.5) * 17, ty = y + (r() - 0.5) * 15, line = land.treeline(tx);
        const thick = clamp((ty - line) / 110, 0, 1) * (land.meadow(tx, ty) ? 0.25 : 1) * (land.steep(tx, ty) > 1.15 ? 0.55 : 1);
        if (r() < thick * 0.88 && ty > land.ridge(tx) + 8) this.trees.push({ x: tx, y: ty, s: 0.75 + r() * 0.55, v: Math.floor(r() * 3) });
      }
    }
    this.trees.sort((p, q) => p.y - q.y);
    this.changed();
    this.home();
  }

  /** Call after building or removing something. */
  changed() {
    const { s } = this.g, grid = new Set<number>(), at = (x: number, y: number) => Math.round(x / 8) * 10000 + Math.round(y / 8);
    const clear = (x: number, y: number, r: number) => { for (let i = -r; i <= r; i += 8) for (let j = -r; j <= r; j += 8) if (i * i + j * j <= r * r + 20) grid.add(at(x + i, y + j)); };
    for (const t of s.trails) t.pts.forEach(([x, y]) => clear(x, y, t.width / 2 + 4));
    for (const l of s.lifts) { const n = Math.ceil(Math.hypot(l.b[0] - l.a[0], l.b[1] - l.a[1]) / 8); for (let i = 0; i <= n; i++) clear(l.a[0] + ((l.b[0] - l.a[0]) * i) / n, l.a[1] + ((l.b[1] - l.a[1]) * i) / n, 9); clear(l.a[0], l.a[1], 26); clear(l.b[0], l.b[1], 22); }
    for (const h of s.huts) clear(h.at[0], h.at[1] - 6, 24);
    this.live = this.trees.filter((t) => !grid.has(at(t.x, t.y)));
    this.dirty = true;
  }

  resize(w: number, h: number) {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (this.w === w && this.h === h && this.dpr === dpr) return;
    this.w = w; this.h = h; this.dpr = dpr;
    for (const cv of [this.cv, this.back]) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
    this.dirty = true; this.sprites = [];
    this.move(0, 0);
  }
  home() {
    const { land } = this.g;
    this.zoom = clamp(Math.max(this.w / land.shape.w, (this.h - this.top - this.bottom) / 760), this.least, 3);
    this.x = land.village; this.y = land.baseY + 70 - (this.h / 2 - this.bottom) / this.zoom;
    this.move(0, 0);
  }
  /** For the title screen: the whole mountain, in the space to the right of `left`. */
  scene(left: number) {
    const { land } = this.g, { w, h } = land.shape, room = this.w - left;
    this.zoom = Math.max((this.h * 0.8) / (h - land.top), room / w, 0.2);
    this.x = land.village - left / 2 / this.zoom; this.y = h - 30 - this.h / 2 / this.zoom;
    this.dirty = true;
  }
  get least() { const { w, h } = this.g.land.shape; return Math.min(this.w / w, (this.h - this.top - this.bottom) / (h - this.g.land.top + 130)) || 0.2; }
  move(dx: number, dy: number) {
    const { w, h } = this.g.land.shape, half = this.w / 2 / this.zoom, z = this.zoom;
    this.x = half * 2 >= w ? w / 2 : clamp(this.x - dx / z, half, w - half);
    const lo = this.g.land.top - 110 + (this.h / 2 - this.top) / z, hi = h - 24 - (this.h / 2 - this.bottom) / z;
    this.y = lo >= hi ? hi : clamp(this.y - dy / z, lo, hi);
    this.dirty = true;
  }
  zoomAt(factor: number, sx: number, sy: number) {
    const before = this.world(sx, sy);
    this.zoom = clamp(this.zoom * factor, this.least, 3.2);
    const after = this.world(sx, sy);
    this.x += before[0] - after[0]; this.y += before[1] - after[1];
    this.move(0, 0);
  }
  /** `covered` is how much of the bottom of the view a panel is hiding. */
  lookAt([x, y]: Pt, covered = 0) { this.x = x; this.y = y; this.move(0, 0); if (covered) { this.y += covered / 2 / this.zoom; this.dirty = true; } }
  world(sx: number, sy: number): Pt { return [(sx - this.w / 2) / this.zoom + this.x, (sy - this.h / 2) / this.zoom + this.y]; }
  screen([x, y]: Pt): Pt { return [(x - this.x) * this.zoom + this.w / 2, (y - this.y) * this.zoom + this.h / 2]; }
  private use(c: CanvasRenderingContext2D) { const k = this.dpr * this.zoom; c.setTransform(k, 0, 0, k, this.dpr * (this.w / 2 - this.x * this.zoom), this.dpr * (this.h / 2 - this.y * this.zoom)); }

  private makeTrees(snow: number) {
    const size = Math.ceil(27 * this.zoom * this.dpr);
    this.sprites = [0, 1, 2].map((v) => {
      const cv = document.createElement('canvas'); cv.width = cv.height = Math.max(3, size);
      const c = cv.getContext('2d')!, u = cv.width / 27;
      c.scale(u, u);
      const dark = [INK, '#2d2170', '#33277c'][v], lit = [HILL1, '#4a39a3', '#5342b0'][v];
      c.fillStyle = 'rgb(36 26 90 / .22)'; c.beginPath(); c.ellipse(15, 24.5, 7, 1.8, 0, 0, 7); c.fill();
      for (const [top, bottom, half] of [[11, 24.5, 6.6], [6, 17, 5.2], [1.5, 11, 3.7]]) {
        c.fillStyle = dark; c.beginPath(); c.moveTo(13.5, top); c.lineTo(13.5 + half, bottom); c.lineTo(13.5 - half, bottom); c.fill();
        c.fillStyle = lit; c.beginPath(); c.moveTo(13.5, top); c.lineTo(13.5, bottom); c.lineTo(13.5 - half, bottom); c.fill();
        if (snow) { c.fillStyle = `rgb(255 255 255 / ${0.55 * snow})`; c.beginPath(); c.moveTo(13.5, top); c.lineTo(13.5 + half * 0.32, top + 3.6); c.lineTo(13.5 - half * 0.62, top + 5.4); c.fill(); }
      }
      return cv;
    });
  }

  private line(c: CanvasRenderingContext2D, pts: Pt[]) {
    c.beginPath(); c.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length - 1; i++) c.quadraticCurveTo(pts[i][0], pts[i][1], (pts[i][0] + pts[i + 1][0]) / 2, (pts[i][1] + pts[i + 1][1]) / 2);
    const e = pts[pts.length - 1]; c.lineTo(e[0], e[1]);
  }

  /** Mountain, trails and trees: only redrawn when the view or the resort changes. */
  private paintBack(showPitch: boolean) {
    const c = this.back.getContext('2d')!, { g } = this, { land, s } = g, { w, h } = land.shape;
    const snow = clamp(g.now.snow / 12, 0, 1);
    if (!this.sprites.length || Math.abs(this.sprites[0].width - Math.ceil(27 * this.zoom * this.dpr)) > 0 || this.snowy !== snow) { this.snowy = snow; this.makeTrees(snow); }
    c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, this.back.width, this.back.height);
    this.use(c);
    const [x0, y0] = this.world(0, 0), [x1, y1] = this.world(this.w, this.h);
    c.fillStyle = '#d3cbff'; c.fill(this.far[0]); c.fillStyle = '#bfb4fb'; c.fill(this.far[1]);
    c.fillStyle = '#ece9ff'; c.fillRect(x0 - 5, land.baseY - 4, x1 - x0 + 10, h + 400);
    c.save(); c.clip(this.ridge); c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'high';
    c.drawImage(this.shade, 0, 0, w, h);
    if (showPitch) c.drawImage(this.pitch, 0, 0, w, h);
    c.fillStyle = '#ece9ff'; c.beginPath(); c.ellipse(land.village, land.baseY + 80, w * 0.62, 92, 0, 0, 7); c.fill();
    c.restore();
    c.strokeStyle = '#ffffff'; c.lineWidth = 3; c.stroke(this.skyline);

    c.lineCap = 'round'; c.lineJoin = 'round';
    for (const l of s.lifts) { c.strokeStyle = 'rgb(255 255 255 / .5)'; c.lineWidth = 15; c.beginPath(); c.moveTo(...l.a); c.lineTo(...l.b); c.stroke(); }
    for (const t of s.trails) { this.line(c, t.pts); c.strokeStyle = 'rgb(59 44 140 / .28)'; c.lineWidth = t.width + 5; c.stroke(); }
    for (const t of s.trails) {
      const thin = clamp((44 - t.depth) / 34, 0, 1), shut = !!g.shut(t);
      this.line(c, t.pts); c.strokeStyle = shut ? '#d9d3f3' : '#ffffff'; c.lineWidth = t.width; c.stroke();
      if (thin > 0) { c.strokeStyle = `rgb(150 116 92 / ${0.62 * thin})`; c.lineWidth = t.width * 0.8; c.setLineDash([3, 30 - thin * 14]); c.stroke(); c.setLineDash([]); }
      if (t.ice > 0.35) { c.strokeStyle = `rgb(150 190 255 / ${t.ice * 0.4})`; c.lineWidth = t.width * 0.5; c.stroke(); }
      // Corduroy where it was groomed, moguls where it was not.
      if (this.zoom > 0.55 && !shut) {
        if (t.groom > 0.75) { c.strokeStyle = 'rgb(106 85 214 / .13)'; c.lineWidth = 0.7; for (let k = -2; k <= 2; k++) { c.beginPath(); t.pts.forEach(([x, y], i) => { const n = t.pts[Math.min(i + 1, t.pts.length - 1)], m = t.pts[Math.max(0, i - 1)], d = Math.hypot(n[0] - m[0], n[1] - m[1]) || 1, o = (k * t.width) / 6; c.lineTo(x - ((n[1] - m[1]) / d) * o, y + ((n[0] - m[0]) / d) * o); }); c.stroke(); } }
        else if (t.groom < 0.45) { c.fillStyle = 'rgb(106 85 214 / .2)'; for (let i = 2; i < t.pts.length - 1; i++) for (const o of [-0.28, 0, 0.28]) { const [x, y] = t.pts[i]; c.beginPath(); c.ellipse(x + o * t.width + (i % 2) * 4, y + (o ? 3 : 0), 3.2, 1.5, 0, 0, 7); c.fill(); } }
      }
      if (t.guns) for (let i = 4; i < t.pts.length; i += 14) { const [x, y] = t.pts[i], sx = x + t.width / 2 + 3; c.strokeStyle = HILL1; c.lineWidth = 1.6; c.beginPath(); c.moveTo(sx, y); c.lineTo(sx, y - 9); c.lineTo(sx - 5, y - 12); c.stroke(); }
    }
    const size = 27;
    c.globalAlpha = showPitch ? 0.4 : 1;
    for (const t of this.live) {
      if (t.x < x0 - 20 || t.x > x1 + 20 || t.y < y0 - 10 || t.y > y1 + 30) continue;
      const k = size * t.s; c.drawImage(this.sprites[t.v], t.x - k / 2, t.y - k * 0.9, k, k);
    }
    c.globalAlpha = 1;
    this.village(c);
    for (const hut of s.huts) this.house(c, hut.at[0], hut.at[1], 17 + hut.size * 9, 11 + hut.size * 4, HILL1, hut.size + 1);
    for (const l of s.lifts) this.towers(c, l.a, l.b, l.type);
    this.dirty = false;
  }

  private windows: Pt[] = [];
  private house(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, wall: string, panes: number) {
    c.fillStyle = 'rgb(36 26 90 / .16)'; c.beginPath(); c.ellipse(x + 3, y + 0.5, w * 0.62, 2.6, 0, 0, 7); c.fill();
    c.fillStyle = wall; c.fillRect(x - w / 2, y - h, w, h);
    c.fillStyle = INK; c.beginPath(); c.moveTo(x - w / 2 - 3, y - h + 1); c.lineTo(x, y - h - w * 0.36); c.lineTo(x + w / 2 + 3, y - h + 1); c.fill();
    c.strokeStyle = '#ffffff'; c.lineWidth = 2.6; c.beginPath(); c.moveTo(x - w / 2 - 3, y - h); c.lineTo(x, y - h - w * 0.36 - 1); c.lineTo(x + w / 2 + 3, y - h); c.stroke();
    c.fillStyle = '#ffd9a0';
    for (let i = 0; i < panes; i++) { const px = x + (i - (panes - 1) / 2) * (w / (panes + 0.3)); c.fillRect(px - 1.8, y - h * 0.68, 3.6, 4); this.windows.push([px, y - h * 0.5]); }
  }
  private village(c: CanvasRenderingContext2D) {
    this.windows = [];
    const { g } = this, x = g.land.village, y = g.land.baseY + 10, n = (id: string) => g.has(id);
    this.house(c, x, y, 58, 18, HILL2, 5);
    c.fillStyle = CORAL; c.beginPath(); c.moveTo(x, y - 60); c.lineTo(x + 13, y - 56); c.lineTo(x, y - 52); c.fill();
    c.strokeStyle = INK; c.lineWidth = 1.4; c.beginPath(); c.moveTo(x, y - 60); c.lineTo(x, y - 37); c.stroke();
    if (n('rental')) this.house(c, x + 66, y + 2, 26 + n('rental') * 5, 13, HILL1, 2 + n('rental'));
    if (n('school')) this.house(c, x - 64, y + 2, 26 + n('school') * 5, 13, '#7b67e0', 2 + n('school'));
    if (n('patrol')) { this.house(c, x + 118, y + 1, 24 + n('patrol') * 3, 12, '#ffffff', 1); c.fillStyle = CORAL; c.fillRect(x + 116.6, y - 8, 7, 2.6); c.fillRect(x + 118.8, y - 10.2, 2.6, 7); }
    if (n('garage')) this.house(c, x - 122, y + 1, 32 + n('garage') * 5, 14, '#4a39a3', 2);
    if (n('workshop')) this.house(c, x + 168, y + 2, 28 + n('workshop') * 5, 13, HILL2, 2);
    if (n('guns')) { this.house(c, x - 184, y, 24, 12, HILL1, 1); for (let i = 0; i < n('guns'); i++) { c.fillStyle = HILL3; c.fillRect(x - 214 - i * 13, y - 15, 10, 15); c.fillStyle = '#fff'; c.fillRect(x - 215 - i * 13, y - 17, 12, 3); } }
    if (n('office')) this.house(c, x + 222, y + 1, 24 + n('office') * 3, 15 + n('office') * 3, '#7b67e0', 2);
    for (let i = 0; i < n('hotel'); i++) {
      const hx = x + 296 + i * 54, tall = 34 + (i % 2) * 14 + n('hotel') * 4;
      this.house(c, hx, y + 1, 46, tall, i % 2 ? HILL1 : '#5342b0', 4);
      c.fillStyle = '#ffd9a0'; for (let r = 1; r < tall / 10 - 1; r++) for (let k = 0; k < 4; k++) if ((r * 7 + k * 5 + i) % 4) c.fillRect(hx - 17 + k * 10.6, y - r * 10, 3.6, 4);
    }
  }
  /** The parking lot fills up with the day. */
  private cars(c: CanvasRenderingContext2D) {
    const { g } = this, x = g.land.village, y = g.land.baseY + 10, n = (id: string) => g.has(id);
    const cars = Math.min(26 + n('park') * 26, Math.ceil(g.s.onHill / 5)), per = 13 + n('park') * 6;
    c.fillStyle = '#d5cdf8'; c.beginPath(); c.roundRect(x - per * 7 - 8, y + 47, per * 14 + 16, 34, 6); c.fill();
    for (let i = 0; i < cars; i++) { const cx = x - per * 7 + (i % per) * 14 + 2, cy = y + 52 + Math.floor(i / per) * 9; c.fillStyle = COATS[(i * 7) % 6]; c.beginPath(); c.roundRect(cx, cy, 10, 5, 2); c.fill(); }
  }
  private towers(c: CanvasRenderingContext2D, a: Pt, b: Pt, type: string) {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]), rope = type === 'rope', n = Math.max(1, Math.round(len / (rope ? 60 : 105))), up = rope ? 5 : 15;
    c.strokeStyle = INK; c.lineWidth = rope ? 1.4 : 2.2;
    for (let i = 0; i <= n; i++) { const x = a[0] + ((b[0] - a[0]) * i) / n, y = a[1] + ((b[1] - a[1]) * i) / n; c.beginPath(); c.moveTo(x, y); c.lineTo(x, y - up); if (!rope) { c.moveTo(x - 6, y - up); c.lineTo(x + 6, y - up); } c.stroke(); }
    if (rope) { c.lineWidth = 0.8; c.beginPath(); c.moveTo(a[0], a[1] - up); c.lineTo(b[0], b[1] - up); c.stroke(); return; }
    c.lineWidth = 0.9;
    for (const o of [-5, 5]) { c.beginPath(); c.moveTo(a[0] + o, a[1] - up); c.lineTo(b[0] + o, b[1] - up); c.stroke(); }
    const big = type === 'gondola' ? 1.5 : type === 'six' ? 1.25 : 1;
    for (const [p, k] of [[a, 1], [b, 0.85]] as [Pt, number][]) {
      c.fillStyle = HILL1; c.beginPath(); c.roundRect(p[0] - 12 * big * k, p[1] - 21, 24 * big * k, 11, 4); c.fill();
      c.fillStyle = '#fff'; c.beginPath(); c.roundRect(p[0] - 12 * big * k, p[1] - 23, 24 * big * k, 4, 2); c.fill();
    }
  }

  private badge(c: CanvasRenderingContext2D, x: number, y: number, grade: number, r: number) {
    c.fillStyle = '#fff'; c.beginPath(); c.arc(x, y, r * 1.55, 0, 7); c.fill();
    c.fillStyle = GRADE_COLORS[grade]; c.beginPath();
    const dia = (dx: number, k: number) => { c.moveTo(x + dx, y - k); c.lineTo(x + dx + k * 0.72, y); c.lineTo(x + dx, y + k); c.lineTo(x + dx - k * 0.72, y); c.closePath(); };
    if (grade === 0) c.arc(x, y, r, 0, 7); else if (grade === 1) c.rect(x - r * 0.85, y - r * 0.85, r * 1.7, r * 1.7); else if (grade === 2) dia(0, r * 1.25); else { dia(-r * 0.6, r); dia(r * 0.6, r); }
    c.fill();
  }

  /** How dark it is, from 0 to 1. */
  get dark() { const { s } = this.g; if (s.phase === 'night') { const n = s.night / NIGHT_SECONDS; return n < 0.12 ? 0.75 + n * 2 : n > 0.8 ? clamp((1 - n) * 5, 0, 1) * 0.99 : 0.99; } return clamp((s.hour - 15.4) / 2.2, 0, 0.75) + clamp((OPEN + 0.25 - s.hour) * 0.4, 0, 0.1); }

  frame(time: number, plan: Plan | null, picked: Pick | null) {
    const { c, g } = this, { s, land } = g, z = this.zoom, night = s.phase === 'night', dark = this.dark, W = this.w, H = this.h;
    if (this.dirty) this.paintBack(plan?.kind === 'trail');
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    const mix = (a: number[], b: number[], t: number) => `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * t)).join(' ')})`;
    const grey = g.now.sun ? 0 : 0.5, sky = c.createLinearGradient(0, 0, 0, H * 0.75);
    sky.addColorStop(0, mix(mix([146, 132, 240], [178, 172, 214], grey).match(/\d+/g)!.map(Number), [22, 15, 60], dark)); sky.addColorStop(1, mix([233, 229, 255], dark < 0.8 ? [214, 120, 130] : [59, 44, 140], Math.min(1, dark * 1.1)));
    c.fillStyle = sky; c.fillRect(0, 0, W, H);
    if (dark > 0.4) { c.fillStyle = '#fff'; for (const [x, y, r] of this.stars) { c.globalAlpha = (dark - 0.4) * (0.6 + 0.4 * Math.sin(time * 1.4 + x * 90)); c.beginPath(); c.arc(x * W, y * H, r, 0, 7); c.fill(); } c.globalAlpha = 1; }
    if (g.now.sun && !night) { const u = (s.hour - OPEN) / 7.5; c.fillStyle = dark > 0.15 ? '#ffd0b8' : '#fff7e6'; c.beginPath(); c.arc(W * (0.12 + u * 0.76), this.top + 46 + (u - 0.45) ** 2 * 190, 21, 0, 7); c.fill(); }
    c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(this.back, 0, 0);
    this.use(c);

    if (picked && picked.kind !== 'guest') this.halo(c, picked);
    for (const r of g.lifts) {
      const t = LIFTS[r.l.type], gap = t.speed * t.every, dx = (r.l.b[0] - r.l.a[0]) / r.len, dy = (r.l.b[1] - r.l.a[1]) / r.len, off = r.dist % gap, cabin = r.l.type === 'gondola', drop = r.l.type === 'rope' ? 5 : 15;
      if (r.l.type === 'rope') continue;
      c.fillStyle = cabin ? CORAL : INK;
      for (let d = off; d < r.len; d += gap) for (const [o, e] of [[-5, d], [5, r.len - d]]) {
        const x = r.l.a[0] + dx * e + o, y = r.l.a[1] + dy * e - drop;
        if (cabin) { c.beginPath(); c.roundRect(x - 4, y + 2, 8, 7.5, 2); c.fill(); } else { c.fillRect(x - 0.4, y, 0.8, 5); c.fillRect(x - 1 - t.seats * 0.55, y + 5, 2 + t.seats * 1.1, 1.5); }
      }
    }
    this.people(c, picked);
    this.cars(c);
    this.lights(c, dark, night ? this.groomers(c) : []);
    if (night && g.has('guns')) this.spray(c, time);

    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.weather(c, time);
    this.signs(c, plan);
    if (plan) { this.use(c); this.plan(c, plan, z); }
  }

  private halo(c: CanvasRenderingContext2D, p: Pick) {
    const { s } = this.g;
    c.strokeStyle = CORAL; c.lineWidth = 3.4 / Math.max(0.6, this.zoom); c.lineCap = 'round';
    if (p.kind === 'lift') { const l = s.lifts.find((x) => x.id === p.id); if (l) { c.beginPath(); c.moveTo(l.a[0] - 9, l.a[1]); c.lineTo(l.b[0] - 9, l.b[1]); c.moveTo(l.a[0] + 9, l.a[1]); c.lineTo(l.b[0] + 9, l.b[1]); c.stroke(); } }
    if (p.kind === 'trail') { const t = s.trails.find((x) => x.id === p.id); if (t) { this.line(c, t.pts); c.globalAlpha = 0.35; c.lineWidth = t.width; c.stroke(); c.globalAlpha = 1; } }
    if (p.kind === 'hut') { const h = s.huts.find((x) => x.id === p.id); if (h) { c.beginPath(); c.arc(h.at[0], h.at[1] - 9, 27 + h.size * 6, 0, 7); c.stroke(); } }
  }

  private people(c: CanvasRenderingContext2D, picked: Pick | null) {
    const { g } = this, k = Math.max(1.2, 1.15 / this.zoom), [x0, y0] = this.world(-10, -10), [x1, y1] = this.world(this.w + 10, this.h + 20);
    const seen: Guest[][] = COATS.map(() => []), hurt: Guest[] = [];
    c.strokeStyle = INK; c.lineWidth = 1.3 * k; c.lineCap = 'round'; c.beginPath();
    for (const q of g.guests) {
      if (q.st === 'hut' || q.x < x0 || q.x > x1 || q.y < y0 || q.y > y1) continue;
      let { x, y } = q;
      if (q.st === 'ride') {
        const t = LIFTS[q.lr!.l.type];
        if (q.lr!.l.type === 'gondola') continue;
        if (q.lr!.l.type === 'rope') y += 0; else { x += (q.dir > 0 ? -5 : 5) + (q.seat - (t.seats - 1) / 2) * 1.9; y -= 7.5; }
      }
      q.sx = x; q.sy = y; seen[q.coat].push(q);
      if (q.st === 'fall') { hurt.push(q); continue; }
      if (q.st === 'ski') { const lean = Math.cos(q.d / (13 + q.a * 5) + q.phase) * 1.6 * k; c.moveTo(x - lean - 2.6 * k, y + 0.6 * k - lean * 0.3); c.lineTo(x - lean + 2.6 * k, y + 0.6 * k + lean * 0.3); c.moveTo(x, y); c.lineTo(x + lean * 0.5, y - 3 * k); }
      else { c.moveTo(x, y); c.lineTo(x, y - 3 * k); }
    }
    c.stroke();
    seen.forEach((list, i) => {
      c.fillStyle = COATS[i]; c.beginPath();
      for (const q of list) { c.moveTo(q.sx! + 1.7 * k, q.sy! - 3.6 * k); c.ellipse(q.sx!, q.sy! - 3.6 * k, 1.7 * k, 2.1 * k, 0, 0, 7); }
      c.fill();
    });
    c.fillStyle = '#f6c9a8'; c.beginPath();
    for (const list of seen) for (const q of list) { c.moveTo(q.sx! + 1.15 * k, q.sy! - 6.6 * k); c.arc(q.sx!, q.sy! - 6.6 * k, 1.15 * k, 0, 7); }
    c.fill();
    for (const q of hurt) { c.fillStyle = '#fff'; c.beginPath(); c.arc(q.x, q.y - 13 * k, 4.4 * k, 0, 7); c.fill(); c.fillStyle = CORAL; c.fillRect(q.x - 3 * k, q.y - 14 * k, 6 * k, 2 * k); c.fillRect(q.x - 1 * k, q.y - 16 * k, 2 * k, 6 * k); }
    if (picked?.kind === 'guest') { const q = g.guests.find((o) => o.id === picked.id); if (q) { c.strokeStyle = CORAL; c.lineWidth = 2 * k; c.beginPath(); c.arc(q.sx ?? q.x, (q.sy ?? q.y) - 4 * k, 9 * k, 0, 7); c.stroke(); } }
  }

  /** Returns where their headlights are. */
  private groomers(c: CanvasRenderingContext2D): Pt[] {
    const { s } = this.g, u = clamp((s.night / NIGHT_SECONDS - 0.12) / 0.72, 0, 1);
    const lamps: Pt[] = [];
    if (u <= 0 || u >= 1) return lamps;
    for (const t of s.trails) {
      if (!t.care || !t.open) continue;
      const i = Math.floor((1 - u) * (t.pts.length - 1)), [x, y] = t.pts[i];
      c.fillStyle = CORAL; c.beginPath(); c.roundRect(x - 7, y - 9, 14, 7, 2); c.fill();
      c.fillStyle = INK; c.beginPath(); c.roundRect(x - 8.5, y - 3, 17, 4, 2); c.fill();
      lamps.push([x, y - 12]);
    }
    return lamps;
  }
  private spray(c: CanvasRenderingContext2D, time: number) {
    c.fillStyle = 'rgb(255 255 255 / .55)';
    for (const t of this.g.s.trails) if (t.guns) for (let i = 4; i < t.pts.length; i += 14) for (let k = 0; k < 5; k++) { const u = (time * 0.9 + k / 5 + i * 0.13) % 1, [x, y] = t.pts[i]; c.beginPath(); c.arc(x + t.width / 2 - 2 - u * t.width * 0.8, y - 12 - Math.sin(u * 3) * 8 + u * 14, 1 + u * 4, 0, 7); c.fill(); }
  }
  private lights(c: CanvasRenderingContext2D, dark: number, lamps: Pt[]) {
    if (dark > 0.02) {
      c.setTransform(1, 0, 0, 1, 0, 0); c.globalCompositeOperation = 'multiply';
      c.fillStyle = `rgb(${Math.round(255 - 190 * dark)} ${Math.round(255 - 200 * dark)} ${Math.round(255 - 105 * dark)})`; c.fillRect(0, 0, this.cv.width, this.cv.height);
      c.globalCompositeOperation = 'lighter'; this.use(c);
      const glow = (x: number, y: number, r: number, a: number, rgb = '255 190 110') => { const q = c.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, `rgb(${rgb} / ${a})`); q.addColorStop(1, `rgb(${rgb} / 0)`); c.fillStyle = q; c.fillRect(x - r, y - r, r * 2, r * 2); };
      const [x0, y0] = this.world(-30, -30), [x1, y1] = this.world(this.w + 30, this.h + 30), on = (x: number, y: number) => x > x0 && x < x1 && y > y0 && y < y1;
      for (const [x, y] of [...this.windows, ...lamps]) if (on(x, y)) glow(x, y, 17, 0.5 * dark);
      if (this.g.has('lights')) { const lit = new Set<number>(); for (const t of this.g.s.trails) if (t.open) for (let i = 3; i < t.pts.length; i += 5) { const [x, y] = t.pts[i], spot = Math.round(x / 44) * 1000 + Math.round(y / 44); if (lit.has(spot)) continue; lit.add(spot); if (on(x, y)) glow(x, y, 50, 0.34 * dark, '225 215 255'); } }
      c.globalCompositeOperation = 'source-over';
    }
    this.use(c);
  }
  private weather(c: CanvasRenderingContext2D, time: number) {
    const { g } = this, w = g.s.phase === 'night' && g.s.night > NIGHT_SECONDS * 0.3 ? g.s.weather[1] ?? g.now : g.now;
    const wet = w.snow || w.rain, n = Math.min(this.flakes.length, Math.round(wet * 9));
    if (!wet) return;
    const drift = 14 + w.wind * 2.2;
    if (w.rain) { c.strokeStyle = 'rgb(233 229 255 / .55)'; c.lineWidth = 1.2; c.beginPath(); for (let i = 0; i < n; i++) { const [a, b, r] = this.flakes[i], x = (a * this.w + time * drift) % this.w, y = (b * this.h + time * 620 * r) % this.h; c.moveTo(x, y); c.lineTo(x - 2, y - 11 * r); } c.stroke(); return; }
    c.fillStyle = 'rgb(255 255 255 / .9)'; c.beginPath();
    for (let i = 0; i < n; i++) { const [a, b, r] = this.flakes[i], x = (a * this.w + time * drift * r + Math.sin(time + i) * 12) % this.w, y = (b * this.h + time * 62 * r) % this.h; c.moveTo(x + r * 2.2, y); c.arc(x, y, r * 2.2, 0, 7); }
    c.fill();
  }

  /** Trail signs and lift names, always the same size on screen. */
  private signs(c: CanvasRenderingContext2D, plan: Plan | null) {
    const { s } = this.g, words = this.zoom > 0.72;
    c.textBaseline = 'middle'; c.lineJoin = 'round';
    const boxes: number[][] = [];
    const label = (text: string, x: number, y: number, size = 12) => {
      c.font = `600 ${size}px "Figtree Variable", system-ui, sans-serif`;
      const w = c.measureText(text).width;
      if (boxes.some(([a, b, q]) => Math.abs(b - y) < 15 && x < a + q && a < x + w)) return;
      boxes.push([x, y, w]);
      c.strokeStyle = '#ffffff'; c.lineWidth = 4; c.strokeText(text, x, y); c.fillStyle = INK; c.fillText(text, x, y);
    };
    for (const t of s.trails) {
      const [x, y] = this.screen(t.pts[Math.floor(t.pts.length * (0.3 + ((t.id * 0.17) % 0.4)))]);
      if (x < -20 || y < 0 || x > this.w + 20 || y > this.h) continue;
      const r = clamp(this.zoom * 7, 3.4, 7), why = this.g.shut(t), rt = this.g.trailBy(t.id);
      this.badge(c, x, y, t.grade, r);
      if (why || !rt?.linked || !rt?.ends) { c.strokeStyle = CORAL; c.lineWidth = 2.2; c.beginPath(); c.arc(x, y, r * 1.9, 0, 7); c.moveTo(x - r * 1.35, y + r * 1.35); c.lineTo(x + r * 1.35, y - r * 1.35); c.stroke(); }
      if (words) label(t.name, x + r * 2.2, y);
    }
    for (const r of this.g.lifts) {
      const [x, y] = this.screen([r.l.b[0], r.l.b[1] - 32]);
      if (words) { c.font = '600 12px "Figtree Variable"'; label(r.l.name, x - c.measureText(r.l.name).width / 2, y); }
      const off = r.l.broken ? 'Broken' : r.hold && s.phase === 'open' ? 'Wind hold' : !r.l.open ? 'Closed' : '', long = this.g.waitAt(r) > 8;
      if (off || long) {
        const [ax, ay] = this.screen([r.l.a[0], r.l.a[1] - 36]), text = off || 'Long line'; c.font = '700 11px "Figtree Variable", sans-serif';
        const w = c.measureText(text).width + 14; c.fillStyle = CORAL; c.beginPath(); c.roundRect(ax - w / 2, ay - 9, w, 18, 9); c.fill(); c.fillStyle = INK; c.fillText(text, ax - w / 2 + 7, ay + 0.5);
      }
    }
    if (words && !plan) for (const h of s.huts) { const [x, y] = this.screen([h.at[0], h.at[1] + 10]); c.font = '600 12px "Figtree Variable"'; label(h.name, x - c.measureText(h.name).width / 2, y); }
  }

  private plan(c: CanvasRenderingContext2D, plan: Plan, z: number) {
    const { g } = this, k = 1 / z;
    const ring = (p: Pt, r: number, color = CORAL) => { c.strokeStyle = '#fff'; c.lineWidth = 6 * k; c.beginPath(); c.arc(p[0], p[1], r, 0, 7); c.stroke(); c.strokeStyle = color; c.lineWidth = 3 * k; c.stroke(); };
    if (plan.kind === 'trail' && !plan.pts.length) for (const r of g.lifts) ring(r.l.b, Math.max(16, 13 * k));
    if (plan.kind === 'lift' && !plan.pts.length) { c.strokeStyle = CORAL; c.lineWidth = 3 * k; c.setLineDash([9 * k, 8 * k]); c.beginPath(); c.moveTo(60, g.land.baseY - 12); c.lineTo(g.land.shape.w - 60, g.land.baseY - 12); c.stroke(); c.setLineDash([]); for (const t of g.s.trails) { const e = t.pts[t.pts.length - 1]; if (!g.onStrip(e)) ring(e, 13 * k); } }
    if (plan.kind === 'lift' && plan.pts.length) {
      const [a, b] = plan.pts; ring(a, 9 * k, INK);
      if (b) { c.strokeStyle = '#fff'; c.lineWidth = 7 * k; c.lineCap = 'round'; c.beginPath(); c.moveTo(...a); c.lineTo(...b); c.stroke(); c.strokeStyle = plan.ok ? INK : CORAL; c.lineWidth = 3.5 * k; c.stroke(); ring(b, 9 * k, plan.ok ? INK : CORAL); }
    }
    if (plan.kind === 'trail' && plan.pts.length > 1) { this.line(c, plan.pts); c.lineCap = 'round'; c.strokeStyle = 'rgb(255 255 255 / .9)'; c.lineWidth = 34; c.stroke(); c.strokeStyle = plan.ok ? GRADE_COLORS[plan.grade ?? 0] : CORAL; c.lineWidth = 4 * k; c.stroke(); ring(plan.pts[plan.pts.length - 1], 9 * k, plan.ok ? GRADE_COLORS[plan.grade ?? 0] : CORAL); }
    if (plan.kind === 'hut' && plan.pts.length) { const [p] = plan.pts; ring(p, 24, plan.ok ? INK : CORAL); this.house(c, p[0], p[1] + 6, 17, 11, HILL1, 1); this.windows.pop(); }
  }
}
export const gradeName = (n: number) => GRADES[n];
