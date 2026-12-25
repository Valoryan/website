// Everything that happens on the mountain. Nothing here draws or touches the page, so it can run on its own.
import { Terrain, STRIP, clamp, dist, gradeOf, lengthOf, pitchOf, resample, rng, smooth, type Pt } from './terrain.ts';
import { ABILITY, BEDS, BUILDINGS, DAYS, EVENTS, GRADES, GROOM, HUTS, HUT_NAMES, LIFTS, LIFT_NAMES, MOUNTAINS, PARKING, PEOPLE, PERKS, TRAIL_NAMES, wild, type Happening, type Mountain } from './data.ts';

export interface Lift { id: number; type: string; name: string; a: Pt; b: Pt; open: boolean; broken: number; rides: number; }
export interface Trail { id: number; name: string; pts: Pt[]; grade: number; open: boolean; width: number; depth: number; groom: number; fresh: number; ice: number; care: boolean; guns: boolean; runs: number; }
export interface Hut { id: number; name: string; at: Pt; size: number; visits: number; }
export interface Weather { temp: number; snow: number; rain: number; wind: number; sun: boolean; }
export interface Goal { kind: string; arg?: number; target: number; text: string; cash: number; }
export type Ledger = Record<string, number>;
export interface State {
  v: number; mountain: string; seed: number; cash: number; loan: number; rating: number; xp: number; level: number;
  perks: Record<string, number>; picks: number; offer: string[]; season: number; day: number; hour: number; phase: 'open' | 'night'; night: number;
  lifts: Lift[]; trails: Trail[]; huts: Hut[]; built: Record<string, number>; ticket: number; weather: Weather[]; pack: number;
  mods: { kind: string; mult: number; days: number }[]; goals: Goal[]; medals: boolean[]; next: number; red: number; dog: boolean; lastEvent: number; seen: string[];
  today: Ledger; year: Ledger; came: number; due: number; onHill: number; yesterday: number; best: number; total: number; streak: number; quietDays: number;
  scores: number[]; waits: number[]; thoughts: Record<string, number>; past: Record<string, number>; report: { wait: number; score: number; profit: number; guests: number }; started: boolean;
}

export interface Link { d: number; kind: 'trail' | 'lift' | 'village' | 'hut'; tr?: TrailRt; lr?: LiftRt; hut?: Hut; d2: number; }
export interface TrailRt { t: Trail; len: number; n: number; exits: Link[]; best: number[][]; home: number[][]; on: number; fun: number[]; linked: boolean; ends: boolean; }
export interface LiftRt { l: Lift; len: number; queue: Guest[]; dist: number; riders: number; hold: boolean; strip: boolean; hub: LiftRt[]; top: { tr: TrailRt; d: number }[]; up: number[]; down: number[]; }
export interface Guest {
  id: number; a: number; st: 'walk' | 'queue' | 'ride' | 'ski' | 'hut' | 'fall'; x: number; y: number; to: Pt; then: string;
  lr?: LiftRt; tr?: TrailRt; hut?: Hut | null; d: number; dir: number; seat: number; phase: number; wait: number; timer: number; energy: number; leave: number; mode: 'play' | 'home';
  fun: number; far: number; runs: number; waited: number; scares: number; ate: boolean; seen: Map<number, number>; spot: number; sx?: number; sy?: number; coat: number; say: string; next: number; seg: number; last: number;
}

export const OPEN = 9, DAY_SECONDS = 110, NIGHT_SECONDS = 11, RATE = 7 / DAY_SECONDS;
const HOLIDAY = [5, 6, 13]; // the busiest days of a season
const MATCH = [[1, 0.2, -1.2, -2], [0.62, 1, 0.25, -1], [0.3, 0.8, 1, 0.55], [0.08, 0.5, 0.95, 1.15]];
const pick = <T>(list: T[]): T => list[Math.floor(Math.random() * list.length)];
const emptyLedger = (): Ledger => ({ tickets: 0, food: 0, shops: 0, hotel: 0, goals: 0, other: 0, lifts: 0, snow: 0, village: 0, interest: 0, building: 0 });

export class Game {
  s: State;
  m: Mountain;
  land: Terrain;
  guests: Guest[] = [];
  lifts: LiftRt[] = [];
  trails: TrailRt[] = [];
  clock = 0;
  private seated = new Map<Hut | null, number>(); // people inside each hut, and in the village (null)
  private revalue = 0;
  private uid = 1;
  private spawnBack = 0;
  /** The page listens here. */
  say: (text: string, about?: string) => void = () => {};
  ask: (card: Happening) => void = () => {};
  ended: (year: Ledger, season: number) => void = () => {};
  chime: (kind: string) => void = () => {};
  saved: () => void = () => {};

  constructor(state: State) {
    this.s = state;
    this.m = state.mountain === 'wild' ? wild(state.seed) : MOUNTAINS.find((m) => m.id === state.mountain)!;
    this.land = new Terrain(this.m);
    this.spawnBack = state.onHill;
    this.link();
    if (!state.weather.length) for (let i = 0; i < 5; i++) state.weather.push(this.forecast(i));
    if (!state.goals.length) this.fillGoals();
  }

  static fresh(mountain: Mountain): Game {
    const s: State = {
      v: 1, mountain: mountain.id, seed: mountain.seed, cash: mountain.cash, loan: 0, rating: 2.6, xp: 0, level: 1, perks: {}, picks: 0, offer: [],
      season: 1, day: 0, hour: OPEN, phase: 'open', night: 0, lifts: [], trails: [], huts: [], built: {}, ticket: 34, weather: [], pack: mountain.pack,
      mods: [], goals: [], medals: [false, false, false], next: 1, red: 0, dog: false, lastEvent: 0, seen: [], today: emptyLedger(), year: emptyLedger(),
      came: 0, due: 0, onHill: 0, yesterday: 0, best: 0, total: 0, streak: 0, quietDays: 0, scores: [], waits: [], thoughts: {}, past: {}, report: { wait: 0, score: 0, profit: 0, guests: 0 }, started: false,
    };
    const g = new Game(s);
    if (mountain.starter) {
      const x = g.land.village - 30, y = g.land.baseY - 14;
      s.lifts.push({ id: s.next++, type: 'double', name: 'Old Faithful', a: [x, y], b: [x - 90, y - 440], open: true, broken: 0, rides: 0 });
      g.link();
    }
    return g;
  }

  // ---- Small helpers

  has(id: string) { return this.s.built[id] ?? 0; }
  perk(id: string) { return this.s.perks[id] ?? 0; }
  modOf(kind: string) { return this.s.mods.reduce((m, x) => (x.kind === kind ? m * x.mult : m), 1); }
  mod(kind: string, mult: number, days: number) { this.s.mods.push({ kind, mult, days }); }
  chill(by: number, days: number) { for (let i = 0; i < days; i++) this.s.weather[i] = { ...this.s.weather[i], temp: this.s.weather[i].temp + by, rain: 0 }; }
  bump(by: number) { this.s.rating = clamp(this.s.rating + by, 0.3, 5); }
  earn(kind: string, amount: number) { this.s.cash += amount; this.s.today[kind] += amount; this.s.year[kind] += amount; }
  charge(kind: string, amount: number) { this.s.cash -= amount; this.s.today[kind] += amount; this.s.year[kind] += amount; }
  get close() { return 16 + this.has('lights') * 2; }
  get now() { return this.s.weather[0]; }
  tempAt(y: number, w = this.now) { return w.temp + 1.5 - this.land.alt(y) * 4.5; }
  windAt(y: number, w = this.now) { return w.wind * (0.65 + 0.6 * this.land.alt(y)); }
  windLimit(l: Lift) { return LIFTS[l.type].wind + this.perk('wind') * 6; }
  liftBy(id: number) { return this.lifts.find((l) => l.l.id === id); }
  trailBy(id: number) { return this.trails.find((t) => t.t.id === id); }
  onStrip(p: Pt) { return p[1] > this.land.baseY - STRIP; }
  running(r: LiftRt) { return r.l.open && !r.l.broken && !r.hold && this.s.phase === 'open' && this.s.hour < this.close; }
  perSecond(l: Lift) { const t = LIFTS[l.type]; return (t.seats / t.every) * (1 + this.perk('quick') * 0.1); }
  /** Seconds a new arrival would wait. */
  waitAt(r: LiftRt) { return r.queue.length / this.perSecond(r.l); }
  /** Why a trail is shut, or an empty string if it is open. */
  shut(t: Trail) {
    if (!t.open) return 'Closed by you';
    if (t.depth < 12) return 'Not enough snow';
    if (t.grade >= 2 && this.now.snow >= 24 && this.s.hour < OPEN + 5 / (1 + this.has('patrol')) && this.s.phase === 'open') return 'Patrol is checking for avalanches';
    return '';
  }
  quality(t: Trail, a: number) {
    const cover = clamp((t.depth - 12) / 38, 0.35, 1);
    const smoothness = a < 2 ? 0.5 + 0.5 * t.groom : 0.66 + 0.3 * t.groom;
    const powder = Math.min(0.32, t.fresh * 0.014) * (a >= 2 ? 1.1 + (t.grade >= 2 ? this.perk('glades') * 0.5 : 0) : 0.2);
    return clamp(cover * 0.45 + 0.55 * smoothness + powder - t.ice * 0.34, 0.05, 1.25);
  }
  crowd(r: TrailRt) { return clamp((r.on / ((r.len * r.t.width) / 1500) - 1) * 0.3, 0, 0.6); }
  rate(r: TrailRt, a: number) {
    const base = MATCH[a][r.t.grade];
    if (base <= 0) return base;
    let f = base * this.quality(r.t, a) * (1 - this.crowd(r)) * (1 + this.perk('wax') * 0.05) * this.modOf('joy');
    if (a === 0) f *= 1 + this.has('school') * 0.06 + this.perk('kids') * 0.07;
    return f;
  }
  get openTrails() { return this.trails.filter((r) => !this.shut(r.t) && r.linked); }
  get reach() { return this.openTrails.reduce((s, r) => s + Math.min(1.6, r.len / 600), 0); }
  /** What guests think a day here is worth. */
  get fair() { return Math.round((30 + 14 * Math.log2(1 + this.reach * 0.4) + this.has('school') * 1.5 + Math.min(6, this.s.huts.length * 1.2)) * (0.42 + this.s.rating * 0.2) * (1 + this.perk('value') * 0.06)); }
  get upkeep() {
    const lifts = this.s.lifts.reduce((s, l) => s + (l.open ? LIFTS[l.type].upkeep : LIFTS[l.type].upkeep * 0.3), 0) * 0.85 ** this.perk('thrift') * this.modOf('upkeep');
    const village = 260 + this.s.came * 9 + Object.entries(this.s.built).reduce((s, [id, n]) => s + BUILDINGS[id].upkeep * n * (0.6 + 0.4 * n), 0) + this.s.huts.reduce((s, h) => s + HUTS[h.size].upkeep, 0)
      + this.trails.reduce((s, r) => s + (r.t.open ? r.len * 0.22 : 0), 0);
    return { lifts, village, interest: this.s.loan * 0.006 * (this.perk('bank') ? 0.5 : 1) };
  }
  get credit() { return Math.round((30000 + this.s.level * 20000) * (this.perk('bank') ? 1.5 : 1)); }
  static profit(l: Ledger) { return l.tickets + l.food + l.shops + l.hotel + l.goals + l.other - l.lifts - l.snow - l.village - l.interest; }

  // ---- How everything joins up

  link() {
    const { lifts, trails, huts } = this.s, old = new Map(this.lifts.map((r) => [r.l.id, r]));
    this.trails = trails.map((t) => ({ t, len: (t.pts.length - 1) * (lengthOf(t.pts) / (t.pts.length - 1)), n: t.pts.length, exits: [], best: [[], [], [], []], home: [[], [], [], []], on: 0, fun: [0, 0, 0, 0], linked: false, ends: false }));
    this.lifts = lifts.map((l) => {
      const was = old.get(l.id);
      return { l, len: dist(l.a, l.b), queue: was?.queue ?? [], dist: was?.dist ?? 0, riders: 0, hold: was?.hold ?? false, strip: this.onStrip(l.a), hub: [], top: [], up: [0, 0, 0, 0], down: [9, 9, 9, 9] };
    });
    for (const r of this.lifts) {
      r.hub = this.lifts.filter((o) => o === r || (o.strip && r.strip) || dist(o.l.a, r.l.a) < 130);
      for (const tr of this.trails) {
        const hit = this.near(tr, r.l.b, 58, 0, 0.93);
        if (hit) { r.top.push({ tr, d: hit }); tr.linked = true; } else if (dist(tr.t.pts[0], r.l.b) <= 62) { r.top.push({ tr, d: 0 }); tr.linked = true; }
      }
    }
    for (const tr of this.trails) {
      const end = tr.t.pts[tr.n - 1], start = tr.t.pts[0];
      if (this.onStrip(end)) tr.exits.push({ d: tr.len, kind: 'village', d2: 0 });
      for (const lr of this.lifts) {
        if (lr.strip) continue;
        if (dist(end, lr.l.a) < 75) tr.exits.push({ d: tr.len, kind: 'lift', lr, d2: 0 });
        else { const d = this.near(tr, lr.l.a, 50, 0.05, 0.97); if (d) tr.exits.push({ d, kind: 'lift', lr, d2: 0 }); }
      }
      for (const o of this.trails) {
        if (o === tr) continue;
        const join = this.near(o, end, 42, 0, 0.96);
        if (join !== null && o.t.pts[Math.round((join / o.len) * (o.n - 1))][1] > end[1] - 14) tr.exits.push({ d: tr.len, kind: 'trail', tr: o, d2: join });
        const d = this.near(tr, o.t.pts[0], 40, 0.03, 0.97);
        if (d && o.t.pts[0][1] > start[1]) tr.exits.push({ d, kind: 'trail', tr: o, d2: 0 });
      }
      for (const hut of huts) { const d = this.near(tr, hut.at, 80, 0.02, 1); if (d) tr.exits.push({ d: Math.min(d, tr.len - 1), kind: 'hut', hut, d2: 0 }); }
      tr.exits.sort((a, b) => a.d - b.d || (a.kind === 'hut' ? -1 : b.kind === 'hut' ? 1 : 0));
      tr.ends = tr.exits.some((e) => e.d === tr.len && e.kind !== 'hut');
    }
    // A trail also counts as reachable if another reachable trail leads into it.
    for (let again = true; again;) {
      again = false;
      for (const tr of this.trails) if (tr.linked) for (const e of tr.exits) if (e.kind === 'trail' && !e.tr!.linked) { e.tr!.linked = true; again = true; }
    }
    // Anyone who was using something that is gone walks down.
    for (const g of this.guests) {
      if (g.lr) { const r = this.liftBy(g.lr.l.id); if (r) g.lr = r; else this.walkDown(g); }
      if (g.tr) { const r = this.trailBy(g.tr.t.id); if (r) { g.tr = r; g.next = r.exits.findIndex((e) => e.d > g.d); if (g.next < 0) g.next = r.exits.length; } else this.walkDown(g); }
      if (g.hut && !huts.includes(g.hut)) this.walkDown(g);
    }
    for (const r of this.lifts) r.queue = r.queue.filter((g) => g.st === 'queue' && g.lr === r);
    this.value();
  }

  /** Distance along a trail to the point closest to p, if that is within `max`. */
  near(tr: TrailRt, p: Pt, max: number, from: number, to: number): number | null {
    let best = max, at = -1;
    const { pts } = tr.t;
    for (let i = Math.ceil(from * (tr.n - 1)); i <= to * (tr.n - 1); i++) { const d = dist(pts[i], p); if (d < best) { best = d; at = i; } }
    return at < 0 ? null : (at / (tr.n - 1)) * tr.len;
  }

  /** What each kind of skier would get out of every lift and trail, looking a few rides ahead. */
  value() {
    const GAMMA = 0.55, patience = 0.07 * 0.8 ** this.perk('music');
    const open = new Map(this.trails.map((r) => [r, !this.shut(r.t)]));
    for (let a = 0; a < 4; a++) {
      for (const r of this.trails) { r.fun[a] = this.rate(r, a); r.best[a] = r.exits.map(() => 0); r.home[a] = r.exits.map(() => 9); }
      const from = (r: TrailRt, d: number) => {
        let i = 0;
        while (i < r.exits.length && r.exits[i].d <= d) i++;
        return i < r.exits.length ? (r.fun[a] * (r.exits[i].d - d)) / 550 + r.best[a][i] : (r.fun[a] * (r.len - d)) / 550 - 0.7;
      };
      const cost = (r: TrailRt, d: number) => {
        let i = 0;
        while (i < r.exits.length && r.exits[i].d <= d) i++;
        const per = (1 + 2.5 * Math.max(0, r.t.grade - a)) / 700;
        return i < r.exits.length ? per * (r.exits[i].d - d) + r.home[a][i] : per * (r.len - d) + 6;
      };
      const hub = (list: LiftRt[]) => list.reduce((m, r) => (this.running(r) ? Math.max(m, r.up[a] - this.waitAt(r) * patience) : m), 0);
      const hubHome = (list: LiftRt[]) => list.reduce((m, r) => (this.running(r) ? Math.min(m, 1.5 + r.down[a]) : m), 6);
      for (const r of this.lifts) { r.up[a] = 0; r.down[a] = 6; }
      for (let turn = 0; turn < 7; turn++) {
        const village = hub(this.lifts.filter((r) => r.strip)) * GAMMA;
        for (const r of this.trails) {
          for (let i = r.exits.length - 1; i >= 0; i--) {
            const e = r.exits[i], more = i + 1 < r.exits.length, gap = (more ? r.exits[i + 1].d : r.len) - e.d;
            const stay = (r.fun[a] * gap) / 550 + (more ? r.best[a][i + 1] : -0.7);
            const go = e.kind === 'village' ? village : e.kind === 'lift' ? hub(e.lr!.hub) * GAMMA - 0.02 : e.kind === 'trail' && open.get(e.tr!) ? from(e.tr!, e.d2) : -9;
            r.best[a][i] = Math.max(stay, go);
            const per = (1 + 2.5 * Math.max(0, r.t.grade - a)) / 700;
            const homeStay = per * gap + (more ? r.home[a][i + 1] : 6);
            const homeGo = e.kind === 'village' ? 0 : e.kind === 'lift' ? hubHome(e.lr!.hub) : e.kind === 'trail' && open.get(e.tr!) ? cost(e.tr!, e.d2) : 9;
            r.home[a][i] = Math.min(homeStay, homeGo);
          }
        }
        for (const r of this.lifts) {
          r.up[a] = r.top.reduce((m, o) => (open.get(o.tr) ? Math.max(m, from(o.tr, o.d)) : m), -1) + LIFTS[r.l.type].warm;
          r.down[a] = r.top.reduce((m, o) => (open.get(o.tr) ? Math.min(m, cost(o.tr, o.d)) : m), r.strip ? 3 : 7);
        }
      }
      this.from[a] = from; this.cost[a] = cost;
    }
  }
  private from: ((r: TrailRt, d: number) => number)[] = [];
  private cost: ((r: TrailRt, d: number) => number)[] = [];

  // ---- Building

  liftCost(type: string, len: number) { const t = LIFTS[type]; return Math.round(((t.base + t.per * len) * 0.9 ** this.perk('steel')) / 100) * 100; }
  trailCost(len: number, width = 34) { return Math.round((len * (4 + width * 0.07) * 0.75 ** this.perk('saws')) / 50) * 50; }
  hutCost(size: number) { return HUTS[size].cost - (size ? HUTS[size - 1].cost * 0.5 : 0); }
  spend(amount: number) {
    if (this.s.cash < amount) return false;
    this.s.cash -= amount; this.s.today.building += amount; this.s.year.building += amount;
    return true;
  }
  private name(list: string[], used: string[]) {
    const free = list.filter((n) => !used.includes(n));
    return free.length ? pick(free) : `${pick(list)} ${used.length + 1}`;
  }
  /** Returns why a lift cannot go here, or an empty string. */
  liftProblem(type: string, a: Pt, b: Pt) {
    const len = dist(a, b), t = LIFTS[type];
    if (a[1] - b[1] < 60) return 'The top needs to be higher up the hill';
    if (len > t.max) return `Too long. A ${t.name.toLowerCase()} reaches ${(t.max * 3).toLocaleString()} ft`;
    if (!this.land.inside(a, 0) || !this.land.inside(b)) return 'Both ends need to be on the mountain';
    if (this.s.lifts.some((l) => dist(l.a, a) < 26 || dist(l.b, b) < 22)) return 'Too close to another lift';
    if (this.s.cash < this.liftCost(type, len)) return 'Not enough cash';
    return '';
  }
  addLift(type: string, a: Pt, b: Pt) {
    if (this.liftProblem(type, a, b) || !this.spend(this.liftCost(type, dist(a, b)))) return null;
    const lift: Lift = { id: this.s.next++, type, name: this.name(LIFT_NAMES, this.s.lifts.map((l) => l.name)), a, b, open: true, broken: 0, rides: 0 };
    this.s.lifts.push(lift);
    this.link(); this.checkHolds();
    return lift;
  }
  trailProblem(pts: Pt[]) {
    const len = lengthOf(pts);
    if (len < 110) return 'Draw a longer line, heading downhill';
    if (this.trails.some((o) => pts.filter((p) => this.near(o, p, 20, 0, 1) !== null).length > pts.length * 0.5)) return 'This mostly follows a trail you already have';
    if (this.s.cash < this.trailCost(len)) return 'Not enough cash';
    return '';
  }
  addTrail(pts: Pt[]) {
    if (this.trailProblem(pts) || !this.spend(this.trailCost(lengthOf(pts)))) return null;
    const grade = gradeOf(pitchOf(this.land, pts));
    const trail: Trail = { id: this.s.next++, name: this.name(TRAIL_NAMES[grade], this.s.trails.map((t) => t.name)), pts, grade, open: true, width: 34, depth: this.packAt(pts), groom: 0.95, fresh: 0, ice: 0, care: grade < 2, guns: false, runs: 0 };
    this.s.trails.push(trail);
    this.link();
    return trail;
  }
  private packAt(pts: Pt[]) { return Math.max(0, this.s.pack * (0.72 + 0.56 * this.land.alt(pts[Math.floor(pts.length / 2)][1]))); }
  hutProblem(at: Pt) {
    if (!this.land.inside(at, 20) || this.onStrip(at)) return 'Huts go on the mountain, above the village';
    if (!this.trails.some((t) => this.near(t, at, 80, 0.02, 1))) return 'Put it beside a trail so people can stop';
    if (this.s.huts.some((h) => dist(h.at, at) < 60)) return 'Too close to another one';
    if (this.s.cash < this.hutCost(0)) return 'Not enough cash';
    return '';
  }
  addHut(at: Pt) {
    if (this.hutProblem(at) || !this.spend(this.hutCost(0))) return null;
    const hut: Hut = { id: this.s.next++, name: this.name(HUT_NAMES, this.s.huts.map((h) => h.name)), at, size: 0, visits: 0 };
    this.s.huts.push(hut);
    this.link();
    return hut;
  }
  upgradePrice(l: Lift, type: string) { const len = dist(l.a, l.b); return Math.max(1000, Math.round((this.liftCost(type, len) - this.liftCost(l.type, len) * 0.5) / 100) * 100); }
  upgradeLift(l: Lift, type: string) {
    if (dist(l.a, l.b) > LIFTS[type].max || LIFTS[type].level > this.s.level || !this.spend(this.upgradePrice(l, type))) return false;
    l.type = type; l.broken = 0;
    this.link(); this.checkHolds();
    return true;
  }
  upgradeHut(h: Hut) {
    if (h.size >= 2 || HUTS[h.size + 1].level > this.s.level || !this.spend(this.hutCost(h.size + 1))) return false;
    h.size++;
    return true;
  }
  widenCost(t: Trail) { return Math.round(this.trailCost(lengthOf(t.pts), 34) * 0.6 / 50) * 50; }
  widen(t: Trail) { if (t.width >= 62 || !this.spend(this.widenCost(t))) return false; t.width += 14; return true; }
  gunCost(t: Trail) { return Math.round((lengthOf(t.pts) * 9) / 100) * 100; }
  addGuns(t: Trail) { if (t.guns || !this.has('guns') || !this.spend(this.gunCost(t))) return false; t.guns = true; return true; }
  build(id: string) {
    const b = BUILDINGS[id], n = this.has(id);
    if (n >= b.costs.length || b.level > this.s.level || !this.spend(b.costs[n])) return false;
    this.s.built[id] = n + 1;
    return true;
  }
  /** Removing something returns a third of its price. */
  remove(kind: string, id: number) {
    const { s } = this;
    if (kind === 'lift') { const l = s.lifts.find((x) => x.id === id)!; s.cash += Math.round(this.liftCost(l.type, dist(l.a, l.b)) / 3); s.lifts = s.lifts.filter((x) => x !== l); }
    if (kind === 'trail') s.trails = s.trails.filter((x) => x.id !== id);
    if (kind === 'hut') { const h = s.huts.find((x) => x.id === id)!; s.cash += Math.round(HUTS[h.size].cost / 3); s.huts = s.huts.filter((x) => x !== h); }
    this.link();
  }
  borrow(amount: number) {
    const by = amount > 0 ? Math.min(amount, this.credit - this.s.loan) : -Math.min(-amount, this.s.loan, Math.max(0, this.s.cash));
    if (by) { this.s.loan += by; this.s.cash += by; }
    return by;
  }

  // ---- Weather and snow

  private forecast(ahead: number): Weather {
    const { s, m } = this, abs = s.season * DAYS + s.day + ahead, r = rng(m.seed * 7919 + abs * 104729);
    r(); r();
    const day = (s.day + ahead) % DAYS, month = day / DAYS;
    const temp = m.temp + (month > 0.62 ? (month - 0.62) * 13 : 0) - (month > 0.25 && month < 0.6 ? 1.5 : 0) + (r() + r() + r() - 1.5) * 5;
    const wet = r() < 0.4, amount = wet ? -Math.log(1 - r() * 0.97) * m.snow * 1.9 : 0;
    const wind = clamp(m.wind * (0.35 + r() * 1.05) + (amount > 15 ? 12 : 0) + (r() < 0.06 ? 22 : 0), 2, 75);
    const warm = temp > 1.6;
    return { temp: Math.round(temp * 10) / 10, snow: warm ? 0 : Math.round(amount), rain: warm ? Math.round(amount) : 0, wind: Math.round(wind), sun: !wet && r() < 0.62 };
  }

  private bill = 0;
  private overnight() {
    const { s } = this, w = s.weather[0];
    s.pack = Math.max(0, s.pack + w.snow * 0.85 - Math.max(0, w.temp) * 1.6 - w.rain * 0.35 - 0.5);
    let ground = GROOM[this.has('garage')] * (1 + this.perk('tiller') * 0.25) * this.modOf('groom'), cost = 0;
    const plant = this.has('guns');
    for (const t of s.trails) {
      const y = t.pts[Math.floor(t.pts.length / 2)][1], temp = this.tempAt(y), len = lengthOf(t.pts);
      t.depth += w.snow * 0.9; t.fresh = Math.min(45, t.fresh * 0.45 + w.snow);
      const melt = Math.max(0, temp) * 2.1 + w.rain * 0.45;
      t.depth = Math.max(0, t.depth - melt);
      t.ice = clamp(t.ice * 0.75 + (w.rain ? 0.45 : 0) + (melt > 3 ? 0.15 : 0) + (temp < -12 ? 0.08 : 0) - w.snow * 0.04, 0, 1);
      if (w.snow > 2) t.groom = Math.max(0.15, t.groom - w.snow * 0.03);
      if (t.guns && plant && temp < -3.3 + plant * 1.1 && t.depth < 130) {
        const made = plant * 7.6 * (1 + this.perk('nozzle') * 0.3) * this.modOf('guns') * clamp((-3.3 + plant * 1.1 - temp) / 3 + 0.35, 0.35, 1);
        t.depth += made; cost += (len * t.width * made) / 5200; t.ice = Math.max(0, t.ice - 0.1);
      }
    }
    // Worst snow first, so a small garage goes where it helps.
    for (const t of s.trails.filter((x) => x.care && x.open && x.depth >= 12).sort((a, b) => a.groom - b.groom)) {
      const len = lengthOf(t.pts) * (t.width / 34);
      if (ground < len) continue;
      ground -= len; cost += len * 0.11;
      t.groom = 1; t.ice *= 0.35; t.fresh *= 0.3;
    }
    this.bill = cost; // charged to the day that is about to start
  }

  private checkHolds() {
    for (const r of this.lifts) {
      const hold = this.windAt(r.l.b[1]) > this.windLimit(r.l);
      if (hold && !r.hold && this.s.phase === 'open') this.say(`${r.l.name} is on hold for wind.`, `lift:${r.l.id}`);
      r.hold = hold;
    }
  }

  // ---- The day

  /** People who would like to come today. */
  demand(w = this.now, day = this.s.day) {
    const { s } = this, ways = this.lifts.some((r) => r.strip && r.l.open && !r.l.broken && this.windAt(r.l.b[1], w) <= this.windLimit(r.l) && r.top.length);
    if (!ways || !this.openTrails.length) return 0;
    const dow = day % 7, week = dow >= 5 ? 1.5 : dow === 4 ? 1.1 : 0.82 * 1.2 ** this.perk('loyal');
    const holiday = HOLIDAY.includes(day) ? 1.15 : 1;
    const bad = 0.75 ** this.perk('rain');
    const sky = (w.sun ? 1.1 : 1) * (w.rain ? 1 - 0.4 * bad : 1) * (w.wind > 45 ? 1 - 0.2 * bad : 1) * (w.temp < -15 ? 0.88 : 1) * (1 + Math.min(0.35, w.snow * 0.012));
    const price = clamp((this.fair / Math.max(1, s.ticket)) ** 1.8, 0, 1.9);
    const reach = this.reach, terms = 42 + 30 * reach ** 0.8;
    const fame = (s.rating / 3) ** 1.7;
    const walkIns = terms * fame * week * holiday * sky * price * (1 + this.has('office') * 0.12) * 1.08 ** this.perk('word') * this.modOf('demand');
    const hotel = BEDS[this.has('hotel')] * clamp(0.35 + s.rating * 0.13, 0, 1) * Math.min(1, reach / 8) * Math.min(1.1, price);
    return Math.round(walkIns + hotel);
  }

  private openDay() {
    const { s } = this;
    s.phase = 'open'; s.hour = OPEN; s.night = 0; s.came = 0; s.onHill = 0; s.thoughts = {}; s.scores = []; s.waits = []; s.today = emptyLedger();
    this.charge('snow', this.bill); this.bill = 0;
    this.guests = [];
    for (const r of this.lifts) { r.queue = []; r.hold = false; r.l.rides = 0; r.l.broken = Math.max(0, r.l.broken - 1); }
    for (const t of s.trails) t.runs = 0;
    for (const h of s.huts) h.visits = 0;
    this.checkHolds();
    s.due = this.demand();
    if (this.now.snow >= 20) this.say(`${Math.round(this.now.snow / 2.54)} inches fell overnight.`);
    else if (this.now.rain > 3) this.say('Rain today. The snow will suffer.');
    if (s.trails.length && !s.due) this.say('Nothing can open today, so nobody is coming.');
    if (s.trails.some((t) => t.open && t.depth < 12)) this.say('Some trails are closed for lack of snow.');
    this.value(); this.saved();
    const since = s.season * DAYS + s.day - s.lastEvent;
    if (s.total > 250 && since >= 4 && Math.random() < 0.34) {
      const can = EVENTS.filter((e) => !s.seen.includes(e.id) && (!e.when || e.when(this)));
      if (can.length) { const e = pick(can); s.seen.push(e.id); if (s.seen.length > 9) s.seen.shift(); s.lastEvent = s.season * DAYS + s.day; this.ask(e); }
    }
  }

  private closeDay() {
    const { s } = this, u = this.upkeep;
    for (const g of [...this.guests]) this.goodbye(g);
    this.guests = [];
    for (const kind of ['lifts', 'village', 'interest'] as const) this.charge(kind, u[kind]);
    if (this.has('hotel')) this.earn('hotel', Math.round(BEDS[this.has('hotel')] * clamp(0.25 + s.rating * 0.14, 0, 1) * Math.min(1, this.reach / 8) * (38 + s.ticket * 0.35)));
    const mean = (l: number[]) => (l.length ? l.reduce((a, b) => a + b, 0) / l.length : 0);
    const score = mean(s.scores);
    if (s.scores.length >= 8) s.rating = clamp(s.rating + (score - s.rating) * 0.15, 0.3, 5);
    s.report = { wait: mean(s.waits), score, profit: Game.profit(s.today), guests: s.came };
    s.past = s.thoughts; s.yesterday = s.came; s.best = Math.max(s.best, s.came);
    s.streak = this.openTrails.length >= 8 ? s.streak + 1 : 0;
    s.quietDays = s.came >= 150 && s.report.wait < 5 ? s.quietDays + 1 : 0;
    this.checkGoals(true);
    s.mods = s.mods.map((m) => ({ ...m, days: m.days - 1 })).filter((m) => m.days > 0);
    s.red = s.cash < 0 ? s.red + 1 : 0;
    s.phase = 'night'; s.night = 0;
  }

  private morning() {
    const { s } = this;
    s.day++;
    s.weather.shift();
    const over = s.day >= DAYS;
    if (over) {
      const year = s.year, season = s.season;
      s.season++; s.day = 0; s.year = emptyLedger(); s.pack = this.m.pack; s.weather = []; s.streak = 0;
      for (let i = 0; i < 5; i++) s.weather.push(this.forecast(i));
      for (const t of s.trails) { t.depth = this.packAt(t.pts); t.fresh = 0; t.ice = 0; t.groom = 0.6; }
      this.openDay();
      this.ended(year, season);
      return;
    }
    s.weather.push(this.forecast(4));
    this.overnight();
    let broke: Lift | undefined;
    const risk = 0.022 * (1 - [0, 0.45, 0.7, 0.88][this.has('workshop')]) * this.modOf('break');
    for (const l of s.lifts) if (l.open && l.type !== 'rope' && !l.broken && s.total > 400 && Math.random() < risk) { l.broken = 2; broke = l; } // 2, because opening the day takes one off
    this.openDay();
    if (broke) this.say(`${broke.name} broke down. It should be back tomorrow.`, `lift:${broke.id}`);
  }

  step(dt: number) {
    const { s } = this;
    if (!s.started) { if (!this.demand()) return; s.started = true; this.say('You are open. The first cars are pulling in.'); }
    this.clock += dt;
    if (s.phase === 'night') { s.night += dt; if (s.night >= NIGHT_SECONDS) this.morning(); return; }
    const before = s.hour;
    s.hour += dt * RATE;
    if (before < this.close && s.hour >= this.close) for (const r of this.lifts) { for (const g of r.queue) { g.mode = 'home'; this.walkDown(g); } r.queue = []; }
    if ((this.revalue -= dt) <= 0) { this.revalue = 1.2; this.value(); }
    this.arrivals();
    this.runLifts(dt);
    for (const r of this.trails) r.on = 0;
    this.seated.clear();
    for (const g of this.guests) { if (g.st === 'ski' && g.tr) g.tr.on++; else if (g.st === 'hut') this.seated.set(g.hut ?? null, (this.seated.get(g.hut ?? null) ?? 0) + 1); }
    for (const r of this.lifts) r.queue.forEach((g, i) => { g.spot = i; });
    for (let i = this.guests.length - 1; i >= 0; i--) if (this.move(this.guests[i], dt)) { this.guests[i] = this.guests[this.guests.length - 1]; this.guests.pop(); }
    s.onHill = this.guests.length;
    if (s.hour >= this.close + 0.2 && (!this.guests.length || s.hour > this.close + 1.6)) this.closeDay();
  }

  private arrivals() {
    const { s } = this;
    for (; this.spawnBack > 0; this.spawnBack--) this.arrive(false);
    if (s.hour > 14.5 || !this.lifts.length) return;
    if (!s.due) s.due = this.demand(); // the first trail opened after the day began
    const u = clamp((s.hour - OPEN) / 4.6, 0, 1), target = Math.floor(s.due * (1 - (1 - u) ** 1.7));
    const room = PARKING[this.has('park')] + BEDS[this.has('hotel')];
    let burst = 0;
    while (s.came < target && burst++ < 12) {
      if (s.came >= room) { s.thoughts.parking = target - s.came; return; }
      this.arrive(true);
    }
  }
  private arrive(paying: boolean) {
    const { s } = this;
    const offer = [0.14, 0.14, 0.09, 0.05];
    for (const r of this.openTrails) offer[r.t.grade] += Math.min(0.5, r.len / 1800);
    const want = [offer[0] * 1.25 + this.has('rental') * 0.05, offer[1] + offer[0] * 0.35, offer[2] * 0.9 + offer[1] * 0.35, offer[3] + offer[2] * 0.3];
    let pickA = Math.random() * want.reduce((a, b) => a + b, 0), a = 0;
    while (a < 3 && (pickA -= want[a]) > 0) a++;
    if (paying) {
      s.came++; s.total++;
      this.earn('tickets', s.ticket * this.modOf('tickets'));
      let shops = a < 2 ? this.has('rental') * 6 * (a === 0 ? 1 : 0.5) : 0;
      if (a === 0) shops += this.has('school') * 5;
      if (shops) this.earn('shops', shops);
    }
    const x = this.land.village + (Math.random() - 0.5) * 240, y = this.land.baseY + 14 + Math.random() * 18;
    const g: Guest = {
      id: this.uid++, a, st: 'walk', x, y, to: [x, y], then: 'choose', d: 0, dir: 1, seat: 0, phase: Math.random() * 6.3, wait: 0, timer: 0, energy: 0.8 + Math.random() * 0.3,
      leave: Math.min(this.close - 0.2, s.hour + 3.6 + Math.random() * 3 + (this.has('lights') && Math.random() < 0.35 ? 2 : 0)), mode: 'play', fun: 0, far: 0, runs: 0, waited: 0, scares: 0, ate: false, seen: new Map(),
      spot: 0, coat: Math.floor(Math.random() * 6), say: '', next: 0, seg: 0, last: 0,
    };
    this.guests.push(g);
  }

  think(g: Guest, key: string) { if (g.say !== key) { g.say = key; this.s.thoughts[key] = (this.s.thoughts[key] ?? 0) + 1; } }

  private runLifts(dt: number) {
    for (const r of this.lifts) {
      const t = LIFTS[r.l.type], gap = t.speed * t.every, on = this.running(r);
      if (!on && !r.riders) continue;
      const before = Math.floor(r.dist / gap);
      r.dist += t.speed * dt * (r.l.broken ? 0.3 : 1) * (1 + this.perk('quick') * 0.1);
      if (on && Math.floor(r.dist / gap) > before) {
        for (let seat = 0; seat < t.seats && r.queue.length; seat++) {
          const g = r.queue.shift()!;
          g.st = 'ride'; g.d = 0; g.dir = 1; g.seat = seat; g.waited += g.wait; g.last = r.l.id; r.riders++; r.l.rides++;
          this.s.waits.push(g.wait);
          if (g.wait > 11) this.think(g, `wait:${r.l.id}`);
          g.wait = 0;
        }
      }
    }
  }

  /** Moves one guest. Returns true once they have gone home. */
  private move(g: Guest, dt: number): boolean {
    const { s } = this;
    if (g.st === 'queue') {
      g.wait += dt;
      const { spot } = g, row = Math.floor(spot / 3), side = g.lr!.l.a[0] <= g.lr!.l.b[0] ? -1 : 1;
      const tx = g.lr!.l.a[0] + side * (8 + row * 5) * (row > 16 ? 0.99 : 1), ty = g.lr!.l.a[1] + 5 + (spot % 3) * 5;
      g.x += (tx - g.x) * Math.min(1, dt * 5); g.y += (ty - g.y) * Math.min(1, dt * 5);
      if (g.wait > 24 + g.phase * 2 || !this.running(g.lr!)) {
        g.lr!.queue.splice(g.lr!.queue.indexOf(g), 1);
        if (this.running(g.lr!)) { this.think(g, `wait:${g.lr!.l.id}`); g.waited += g.wait * 1.3; g.mode = 'home'; }
        g.wait = 0;
        this.atHub(g, g.lr!.strip ? null : g.lr!);
      }
      return false;
    }
    if (g.st === 'ride') {
      const r = g.lr!, t = LIFTS[r.l.type];
      g.d += t.speed * dt * (r.l.broken ? 0.3 : 1) * (1 + this.perk('quick') * 0.1);
      const u = clamp(g.d / r.len, 0, 1), k = g.dir > 0 ? u : 1 - u;
      g.x = r.l.a[0] + (r.l.b[0] - r.l.a[0]) * k; g.y = r.l.a[1] + (r.l.b[1] - r.l.a[1]) * k;
      if (u >= 1) {
        r.riders--;
        if (g.dir < 0) this.atHub(g, r.strip ? null : r); else this.atTop(g, r);
      }
      return false;
    }
    if (g.st === 'ski') { this.ski(g, dt); return false; }
    if (g.st === 'fall') {
      g.timer -= dt;
      if (g.timer <= 0) { g.st = 'ski'; g.energy -= 0.15; }
      return false;
    }
    if (g.st === 'hut') {
      g.timer -= dt;
      if (g.timer <= 0) {
        g.energy = Math.min(1.1, g.energy + 0.65);
        if (g.hut) { g.hut = null; g.st = 'ski'; } else this.atHub(g, null);
      }
      return false;
    }
    const d = Math.hypot(g.to[0] - g.x, g.to[1] - g.y), stepBy = (g.then === 'leave' || g.y < this.land.baseY - STRIP ? 80 : 130) * dt;
    if (d > stepBy) { g.x += ((g.to[0] - g.x) / d) * stepBy; g.y += ((g.to[1] - g.y) / d) * stepBy; return false; }
    if (g.then === 'leave') { this.goodbye(g); return true; }
    if (g.then === 'queue' && g.lr && this.running(g.lr)) { g.st = 'queue'; g.wait = 0; g.lr.queue.push(g); return false; }
    this.atHub(g, g.y < this.land.baseY - STRIP && g.lr ? g.lr : null);
    if (g.st === 'walk' && g.then === 'choose') g.then = 'leave';
    s.onHill = this.guests.length;
    return false;
  }

  private walkDown(g: Guest) {
    if (g.st === 'ride' && g.lr) g.lr.riders = Math.max(0, g.lr.riders - 1);
    if (g.y < this.land.baseY - STRIP) this.think(g, 'walked'), g.scares += 0.5;
    g.st = 'walk'; g.lr = undefined; g.tr = undefined; g.hut = null; g.to = [clamp(g.x, this.land.village - 160, this.land.village + 160), this.land.baseY + 16]; g.then = g.mode === 'home' ? 'leave' : 'choose';
  }

  /** In the village (at = null) or beside a lift up on the mountain. */
  private atHub(g: Guest, at: LiftRt | null) {
    const { s } = this;
    g.tr = undefined; g.st = 'walk';
    if (s.hour > g.leave || g.energy < 0.06) g.mode = 'home';
    if (!at) {
      if (g.mode === 'home') { g.to = [this.land.village + (g.phase - 3) * 40, this.land.baseY + 34]; g.then = 'leave'; g.lr = undefined; return; }
      if (g.energy < 0.42 && g.runs) {
        const inside = this.seated.get(null) ?? 0;
        if (inside < 24 + this.has('hotel') * 25) { g.st = 'hut'; g.hut = null; g.timer = 9; g.ate = true; this.seated.set(null, inside + 1); g.x = this.land.village; g.y = this.land.baseY + 6; this.earn('food', 9 * 1.3 ** this.perk('cocoa') * this.modOf('food')); return; }
        if (g.energy < 0.2) this.think(g, 'hungry');
      }
    }
    const list = at ? at.hub : this.lifts.filter((r) => r.strip), patience = 0.07 * 0.8 ** this.perk('music');
    let best: LiftRt | null = null, score = -Infinity;
    for (const r of list) {
      if (!this.running(r)) continue;
      const v = g.mode === 'home' ? -r.down[g.a]
        : r.up[g.a] - this.waitAt(r) * patience - Math.abs(r.l.a[0] - g.x) * 0.0006 - (g.last === r.l.id ? 0.1 : 0) + Math.random() * 0.3;
      if (v > score) { score = v; best = r; }
    }
    if (!best || (g.mode === 'play' && score < -0.1)) {
      if (g.mode === 'play' && this.lifts.length) this.think(g, `terrain:${g.a}`);
      g.mode = 'home';
      if (at && best && best.down[g.a] < 5) { /* ride up to ski home */ } else { this.walkDown(g); g.then = 'leave'; return; }
    }
    g.lr = best!; g.to = [best!.l.a[0], best!.l.a[1] + 6]; g.then = 'queue';
  }

  private atTop(g: Guest, r: LiftRt) {
    g.runs++;
    if (this.s.hour > g.leave) g.mode = 'home';
    let best: { tr: TrailRt; d: number } | null = null, score = -Infinity;
    for (const o of r.top) {
      if (this.shut(o.tr.t)) continue;
      const v = g.mode === 'home' ? -this.cost[g.a](o.tr, o.d) : this.from[g.a](o.tr, o.d) - 0.09 * Math.min(4, g.seen.get(o.tr.t.id) ?? 0) + Math.random() * 0.32;
      if (v > score) { score = v; best = o; }
    }
    if (!best || (g.mode === 'play' && score < -0.45)) {
      this.think(g, `terrain:${g.a}`);
      g.scares += 0.4; g.mode = 'home'; g.st = 'ride'; g.dir = -1; g.d = 0; r.riders++;
      return;
    }
    this.enter(g, best.tr, best.d);
  }

  private enter(g: Guest, tr: TrailRt, d: number) {
    if (g.tr !== tr) { g.seen.set(tr.t.id, (g.seen.get(tr.t.id) ?? 0) + 1); tr.t.runs++; }
    g.tr = tr; g.st = 'ski'; g.d = d; g.seg = d; g.lr = undefined;
    g.next = tr.exits.findIndex((e) => e.d > d);
    if (g.next < 0) g.next = tr.exits.length;
  }

  /** Writes down how a stretch of skiing went. */
  private record(g: Guest) {
    const r = g.tr!, len = g.d - g.seg;
    if (len <= 0) return;
    const worn = 1 - 0.055 * Math.min(6, (g.seen.get(r.t.id) ?? 1) - 1), f = Math.max(0, r.fun[g.a]) * worn;
    g.fun += f * len; g.far += len; g.seg = g.d; g.energy -= (len / 550) * 0.15 * 0.85 ** this.perk('legs');
    const { t } = r, wear = len / r.len;
    t.groom = Math.max(0.12, t.groom - (0.05 * wear * 34) / t.width / Math.max(1, r.len / 400) * 0.045);
    t.fresh = Math.max(0, t.fresh - 0.12 * wear); t.depth = Math.max(0, t.depth - 0.006 * wear);
    if (len < r.len * 0.4) return;
    if (t.grade > g.a + 1 || (t.grade > g.a && g.a < 2)) { g.scares += 0.5; this.think(g, `scary:${t.id}`); }
    else if (t.ice > 0.45) this.think(g, `icy:${t.id}`);
    else if (t.depth < 24) this.think(g, `thin:${t.id}`);
    else if (this.crowd(r) > 0.18) this.think(g, `crowd:${t.id}`);
    else if (t.groom < 0.4 && g.a < 2) this.think(g, `bumpy:${t.id}`);
    else if (t.fresh > 12 && g.a > 1) this.think(g, `powder:${t.id}`);
    else if ((g.seen.get(t.id) ?? 0) > 4) this.think(g, 'same');
    else if (f > 0.86) this.think(g, `love:${t.id}`);
  }

  private ski(g: Guest, dt: number) {
    const r = g.tr!, { pts } = r.t, i = Math.min(r.n - 2, Math.floor((g.d / r.len) * (r.n - 1)));
    const down = clamp((pts[i + 1][1] - pts[i][1]) / 10, 0, 1);
    const v = (62 + g.a * 20) * (0.62 + 0.62 * down) * (g.a < r.t.grade ? 0.6 : 1);
    g.d += v * dt;
    const slip = 0.0011 * (g.a < r.t.grade ? 4 : 1) * (1 + r.t.ice * 2.5) * (0.65 ** this.perk('signs')) * (0.5 + this.crowd(r) * 3);
    if (Math.random() < slip * dt * 4) {
      const wait = 11 / (1 + this.has('patrol') * 0.9) / (this.s.dog ? 1.4 : 1);
      g.st = 'fall'; g.timer = 1.5 + wait; g.scares += 0.25 + wait / 40;
      if (wait > 7) this.think(g, 'help');
    }
    while (g.next < r.exits.length && r.exits[g.next].d <= g.d) {
      const e = r.exits[g.next], at = g.next++;
      if (e.kind === 'hut') {
        if (g.energy < 0.55 && g.mode === 'play' && (this.seated.get(e.hut!) ?? 0) < HUTS[e.hut!.size].seats) {
          g.d = Math.max(g.seg, e.d); this.record(g); g.st = 'hut'; g.hut = e.hut!; g.timer = 7; g.ate = true; e.hut!.visits++; this.seated.set(e.hut!, (this.seated.get(e.hut!) ?? 0) + 1);
          this.earn('food', HUTS[e.hut!.size].spend * 1.3 ** this.perk('cocoa') * this.modOf('food'));
          return;
        }
        continue;
      }
      const last = at === r.exits.length - 1 || e.d >= r.len - 0.5;
      const rest = at + 1 < r.exits.length, gap = (rest ? r.exits[at + 1].d : r.len) - e.d, a = g.a;
      if (e.kind === 'trail' && this.shut(e.tr!.t)) continue;
      let go = last && !rest;
      if (!go) {
        if (g.mode === 'home') {
          const stay = (gap * (1 + 2.5 * Math.max(0, r.t.grade - a))) / 700 + (rest ? r.home[a][at + 1] : 6);
          go = (e.kind === 'village' ? 0 : e.kind === 'lift' ? 1.5 + Math.min(...e.lr!.hub.map((h) => (this.running(h) ? h.down[a] : 5))) : this.cost[a](e.tr!, e.d2)) <= stay;
        } else {
          const stay = (r.fun[a] * gap) / 550 + (rest ? r.best[a][at + 1] : -0.7) + Math.random() * 0.25;
          const value = e.kind === 'village' ? 0.55 * Math.max(0, ...this.lifts.map((h) => (h.strip && this.running(h) ? h.up[a] : 0)))
            : e.kind === 'lift' ? 0.55 * Math.max(0, ...e.lr!.hub.map((h) => (this.running(h) ? h.up[a] - this.waitAt(h) * 0.07 : 0)))
              : this.from[a](e.tr!, e.d2) - 0.09 * Math.min(4, g.seen.get(e.tr!.t.id) ?? 0);
          go = value + Math.random() * 0.25 > stay;
        }
      }
      if (!go) continue;
      g.d = Math.min(e.d, r.len); this.record(g);
      if (e.kind === 'trail') this.enter(g, e.tr!, e.d2);
      else { this.place(g); this.atHub(g, e.kind === 'lift' ? e.lr! : null); }
      return;
    }
    if (g.d >= r.len) {
      g.d = r.len; this.record(g); this.place(g);
      if (this.onStrip([g.x, g.y])) this.atHub(g, null); else { g.tr = undefined; this.think(g, 'stuck'); this.walkDown(g); }
      return;
    }
    this.place(g);
  }
  private place(g: Guest) {
    const r = g.tr!, { pts, width } = r.t, u = clamp(g.d / r.len, 0, 1) * (r.n - 1), i = Math.min(r.n - 2, Math.floor(u)), f = u - i;
    const [ax, ay] = pts[i], [bx, by] = pts[i + 1], len = Math.hypot(bx - ax, by - ay) || 1;
    const sway = Math.sin(g.d / (13 + g.a * 5) + g.phase) * width * (0.36 - g.a * 0.03);
    g.x = ax + (bx - ax) * f - ((by - ay) / len) * sway; g.y = ay + (by - ay) * f + ((bx - ax) / len) * sway;
  }

  /** What a guest would say on the way out, from 0 to 5. */
  score(g: Guest) {
    const { s } = this;
    if (!g.runs) return 0.8;
    const fun = g.far ? g.fun / g.far : 0, waits = (g.waited / Math.max(1, g.runs)) * 0.8 ** this.perk('music');
    let v = 0.9 + 2.35 * fun + Math.min(0.9, g.runs * 0.18) + Math.min(0.9, (g.seen.size - 1) * 0.23);
    v += g.ate ? 0.35 : g.energy < 0.2 ? -0.35 : 0;
    v -= Math.min(1.7, waits * 0.065) + Math.min(1.5, g.scares * 0.55) + clamp((s.ticket / this.fair - 1.05) * 2.4, 0, 1.6);
    return clamp(v, 0, 5);
  }
  private goodbye(g: Guest) {
    const { s } = this, v = this.score(g);
    if (s.ticket > this.fair * 1.12) this.think(g, 'pricey'); else if (!g.ate && g.energy < 0.15) this.think(g, 'hungry'); else if (g.runs > 2 && g.seen.size < 2) this.think(g, 'same');
    s.scores.push(v);
    s.xp += v / 5;
    if (s.xp >= Game.need(s.level)) { s.level++; s.picks++; this.chime('level'); this.say(`Level ${s.level}. Pick something new.`, 'level'); this.checkGoals(false); }
  }
  /** Happy guests needed, in total, to leave a level. */
  static need(level: number) { return Math.round(55 * level ** 2.05); }

  // ---- Levels and goals

  offers() {
    const { s } = this;
    if (!s.picks) return [];
    if (!s.offer.length) {
      const free = Object.keys(PERKS).filter((id) => this.perk(id) < PERKS[id].max);
      while (s.offer.length < 3 && free.length) s.offer.push(free.splice(Math.floor(Math.random() * free.length), 1)[0]);
      if (!s.offer.length) s.picks = 0;
    }
    return s.offer;
  }
  take(id: string) { const { s } = this; s.perks[id] = this.perk(id) + 1; s.picks--; s.offer = []; this.value(); }

  metric(kind: string, arg = 0): number {
    const { s } = this;
    switch (kind) {
      case 'day': return Math.max(s.best, s.came);
      case 'today': return s.came;
      case 'open': return this.openTrails.length;
      case 'rating': return Math.round(s.rating * 100) / 100;
      case 'grade': return s.trails.filter((t) => t.grade === arg).length;
      case 'profit': return Math.max(0, Game.profit(s.year));
      case 'lifts': return s.lifts.length;
      case 'huts': return s.huts.length;
      case 'long': return Math.round(Math.max(0, ...this.trails.map((r) => r.len)) * 3);
      case 'streak': return s.streak;
      case 'quiet': return s.quietDays;
      case 'earn': return Math.max(0, Math.round(Game.profit(s.today)));
      case 'level': return s.level;
      case 'total': return s.total;
      case 'fast': return s.lifts.filter((l) => l.type === 'six' || l.type === 'gondola').length;
      default: return this.has(kind);
    }
  }
  private fillGoals() {
    const { s } = this, round = (n: number, to: number) => Math.ceil(n / to) * to, up = (n: number) => round(n, n > 2000 ? 250 : n > 500 ? 50 : 25);
    const first: Goal[] = [
      { kind: 'open', target: 1, text: 'Open a trail from a lift to the village', cash: 3000 },
      { kind: 'day', target: 60, text: 'Welcome 60 guests in a day', cash: 3000 },
      { kind: 'open', target: 3, text: 'Have 3 trails open', cash: 4000 },
      { kind: 'lifts', target: 2, text: 'Run 2 lifts', cash: 5000 },
      { kind: 'huts', target: 1, text: 'Build a warming hut', cash: 4000 },
    ];
    const scale = 2500 + s.level * 1700 + s.best * 9;
    const pool: Goal[] = [
      { kind: 'day', target: up(Math.max(100, s.best * 1.25)), text: '', cash: scale * 1.6 },
      { kind: 'open', target: s.trails.length + 2, text: '', cash: scale },
      { kind: 'rating', target: Math.min(4.8, Math.round((s.rating + 0.25) * 10) / 10), text: '', cash: scale * 1.6 },
      { kind: 'earn', target: round(Math.max(3000, Math.abs(s.report.profit) * 1.3), 1000), text: '', cash: scale },
      { kind: 'quiet', target: 3, text: '', cash: scale * 1.2 },
      { kind: 'total', target: up(s.total + s.best * 4 + 300), text: '', cash: scale },
      { kind: 'long', target: round(this.metric('long') * 1.15 + 300, 100), text: '', cash: scale },
      { kind: 'lifts', target: s.lifts.length + 1, text: '', cash: scale * 1.3 },
      { kind: 'huts', target: s.huts.length + 1, text: '', cash: scale },
    ];
    const steep = this.m.steep, least = [0, 1, 2, 3].filter((a) => (a < 3 || steep > 0.95) && (a !== 2 || steep > 0.85)).sort((a, b) => this.metric('grade', a) - this.metric('grade', b))[0];
    pool.push({ kind: 'grade', arg: least, target: this.metric('grade', least) + 1, text: '', cash: scale });
    if (s.level >= 8) pool.push({ kind: 'fast', target: this.metric('fast') + 1, text: '', cash: scale * 2.2 });
    for (const [id, b] of Object.entries(BUILDINGS)) if (b.level <= s.level && this.has(id) < b.costs.length && b.costs[this.has(id)] < Math.max(20000, s.cash * 2.5)) pool.push({ kind: id, target: this.has(id) + 1, text: '', cash: Math.min(b.costs[this.has(id)] * 0.4, scale * 1.6) });
    while (s.goals.length < 3) {
      const busy = (x: Goal) => s.goals.some((g) => g.kind === x.kind) || this.metric(x.kind, x.arg) >= x.target;
      const intro = first.find((x) => !busy(x) && s.level < 4), rest = pool.filter((x) => !busy(x));
      const goal = intro ?? (rest.length ? pick(rest) : null);
      if (!goal) break;
      goal.cash = Math.round(goal.cash / 500) * 500;
      if (!goal.text) goal.text = goalText(goal);
      s.goals.push(goal);
    }
  }
  checkGoals(dayDone: boolean) {
    const { s } = this;
    for (const g of [...s.goals]) {
      if (g.kind === 'earn' && !dayDone) continue;
      if (this.metric(g.kind, g.arg) < g.target) continue;
      const cash = Math.round(g.cash * (1 + this.perk('goals') * 0.3));
      s.goals = s.goals.filter((x) => x !== g);
      this.earn('goals', cash); s.xp += 6 + s.level * 5;
      this.chime('goal'); this.say(`Goal done: ${g.text}. You earned $${cash.toLocaleString()}.`, 'goals');
    }
    this.fillGoals();
    this.m.medals.forEach((m, i) => {
      if (s.medals[i] || this.metric(m.kind, m.arg) < m.target || (m.kind === 'rating' && s.total < 1500) || (m.kind === 'profit' && !dayDone)) return;
      s.medals[i] = true;
      this.chime('medal'); this.say(`Medal won: ${m.text}.`, 'goals');
    });
  }
}

export const goalText = (g: Goal) => {
  const n = g.target.toLocaleString();
  switch (g.kind) {
    case 'day': return `Welcome ${n} guests in a day`;
    case 'open': return `Have ${n} trails open`;
    case 'rating': return `Reach ${g.target} stars`;
    case 'earn': return `Make $${n} in one day`;
    case 'quiet': return 'Keep lift lines short for 3 days, with 150 guests or more';
    case 'total': return `Welcome ${n} guests in all`;
    case 'long': return `Cut a trail ${n} ft long`;
    case 'lifts': return `Run ${n} lifts`;
    case 'huts': return `Have ${n} huts or lodges`;
    case 'fast': return `Run ${n} fast ${g.target > 1 ? 'lifts' : 'lift'} (six or gondola)`;
    case 'grade': return `Have ${n} ${GRADES[g.arg!].toLowerCase()} ${g.target > 1 ? 'trails' : 'trail'}`;
    default: return g.target > 1 ? `${BUILDINGS[g.kind].name}: reach level ${n}` : `Build: ${BUILDINGS[g.kind].name.toLowerCase()}`;
  }
};

/** Turns a thought into words. `about` is what a tap on it should open. */
export const thought = (g: Game, key: string): { text: string; about?: string; good?: boolean } => {
  const [kind, id] = key.split(':'), trail = g.s.trails.find((t) => t.id === +id)?.name ?? 'That trail', lift = g.s.lifts.find((l) => l.id === +id)?.name ?? 'The lift';
  const t = `trail:${id}`;
  switch (kind) {
    case 'wait': return { text: `The line at ${lift} is too long.`, about: `lift:${id}` };
    case 'terrain': return { text: `There is not enough here for me. (${ABILITY[+id]})`, about: 'trail' };
    case 'scary': return { text: `${trail} is too hard for me.`, about: t };
    case 'icy': return { text: `${trail} is icy.`, about: t };
    case 'thin': return { text: `${trail} is nearly out of snow.`, about: t };
    case 'crowd': return { text: `${trail} is too crowded.`, about: t };
    case 'bumpy': return { text: `${trail} needs grooming.`, about: t };
    case 'powder': return { text: `Fresh snow on ${trail}!`, about: t, good: true };
    case 'love': return { text: `${trail} was perfect.`, about: t, good: true };
    case 'same': return { text: 'I keep skiing the same trail.', about: 'trail' };
    case 'hungry': return { text: 'I am hungry, and there is nowhere to sit.', about: 'hut' };
    case 'pricey': return { text: 'The ticket costs too much.', about: 'money' };
    case 'parking': return { text: 'The parking lot is full. We drove home.', about: 'village' };
    case 'help': return { text: 'I fell, and help took forever.', about: 'village' };
    case 'walked': return { text: 'I had to walk down.' };
    case 'stuck': return { text: 'The trail just ended.', about: 'trail' };
    default: return { text: key };
  }
};
export const guestName = (g: Guest) => PEOPLE[g.id % PEOPLE.length];
export { resample, smooth };
