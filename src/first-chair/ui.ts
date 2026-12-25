// The page around the mountain: bars, panels, drawing tools, sound and saving.
import { ABILITY, BUILDINGS, DAYS, GRADES, GROOM, HUTS, LIFTS, MOUNTAINS, PERKS, WEEKDAYS, wild, type Happening, type Mountain } from './data.ts';
import { GRADE_COLORS, Painter, type Pick, type Plan } from './draw.ts';
import { Game, guestName, thought, type Ledger, type State } from './sim.ts';
import { clamp, dist, gradeOf, lengthOf, pitchOf, smooth, type Pt } from './terrain.ts';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const esc = (t: string) => t.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const usd = (n: number) => `${n < 0 ? '−' : ''}$${Math.abs(Math.round(n)).toLocaleString('en-US')}`;
const short = (n: number) => (Math.abs(n) >= 1e6 ? `${n < 0 ? '−' : ''}$${(Math.abs(n) / 1e6).toFixed(2)}M` : usd(n));
const feet = (n: number) => `${(Math.round((n * 3) / 10) * 10).toLocaleString('en-US')} ft`;
const inches = (cm: number) => { const n = cm / 2.54; return n < 10 ? `${Math.round(n * 10) / 10}` : `${Math.round(n)}`; };
const warmth = (c: number) => `${Math.round(c * 1.8 + 32)}°`;
const clock = (h: number) => { const m = Math.floor((h % 1) * 6) * 10, n = Math.floor(h); return `${((n + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${n < 12 ? 'am' : 'pm'}`; };
const plural = (n: number, one: string) => `${n.toLocaleString('en-US')} ${one}${n === 1 ? '' : 's'}`;

// ---- Saving. Everything stays in this browser.

const KEY = 'first-chair';
interface Store { games: Record<string, State>; medals: Record<string, boolean[]>; last: string; quiet: boolean; }
let store: Store = { games: {}, medals: {}, last: '', quiet: false };
try { const s = JSON.parse(localStorage.getItem(KEY) ?? 'null'); if (s?.games) store = { ...store, ...s }; } catch { /* a broken save starts over */ }
let warned = false;
const save = () => {
  if (game && active) { store.games[game.s.mountain] = game.s; store.medals[game.s.mountain] = (store.medals[game.s.mountain] ?? [false, false, false]).map((m, i) => m || game!.s.medals[i]); store.last = game.s.mountain; }
  try { localStorage.setItem(KEY, JSON.stringify(store)); } catch { if (!warned) { warned = true; news('This browser is not letting the game save.'); } }
};
const medalsOn = (id: string) => (store.medals[id] ?? []).filter(Boolean).length;
const unlocked = (i: number) => i === 0 || medalsOn(MOUNTAINS[i - 1].id) >= 2;

// ---- Sound: a few soft notes, made on the spot.

let audio: AudioContext | null = null;
const note = (f: number, at = 0, long = 0.18, loud = 0.05, type: OscillatorType = 'triangle') => {
  if (store.quiet) return;
  try {
    audio ??= new AudioContext();
    if (audio.state === 'suspended') void audio.resume();
    const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime + at;
    o.type = type; o.frequency.value = f; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(loud, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + long);
    o.connect(g).connect(audio.destination); o.start(t); o.stop(t + long + 0.05);
  } catch { /* no sound here, and that is fine */ }
};
const TUNES: Record<string, () => void> = {
  tap: () => note(520, 0, 0.06, 0.02), build: () => [196, 294, 392].forEach((f, i) => note(f, i * 0.07, 0.25)), no: () => note(150, 0, 0.18, 0.05, 'square'),
  goal: () => [523, 659, 784].forEach((f, i) => note(f, i * 0.09, 0.3)), level: () => [392, 523, 659, 1047].forEach((f, i) => note(f, i * 0.1, 0.4)), medal: () => [523, 659, 784, 1047, 1319].forEach((f, i) => note(f, i * 0.12, 0.6)),
  dawn: () => [330, 440].forEach((f, i) => note(f, i * 0.16, 0.5, 0.03, 'sine')),
};
const play = (k: string) => TUNES[k]?.();

// ---- The game in progress

let game: Game | null = null;
let active = false; // false while the game is only scenery behind the first title screen
let paint: Painter;
let speed = 1, held = false; // held: time stands still while a tool, a card or the menu is open
let plan: Plan | null = null, drawn = false, liftType = 'double';
let picked: Pick | null = null, panel = '';
let titleOpen = true;
const SPEEDS = [0, 1, 2.5, 6];

const icon = (d: string) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
const ICONS: Record<string, string> = {
  sun: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.4 1.4M17.6 17.6 19 19M19 5l-1.4 1.4M6.4 17.6 5 19',
  cloud: 'M7 18a4 4 0 0 1 0-8 5.5 5.5 0 0 1 10.6 1.2A3.5 3.5 0 0 1 17 18z',
  snow: 'M12 3v18M4.2 7.5l15.6 9M19.8 7.5l-15.6 9M9.5 4.5 12 7l2.5-2.5M9.5 19.5 12 17l2.5 2.5',
  rain: 'M7 14a4 4 0 0 1 0-8 5.5 5.5 0 0 1 10.6 1.2A3.5 3.5 0 0 1 17 14zM8 17l-1 4M13 17l-1 4M18 17l-1 4',
  wind: 'M3 9h11a3 3 0 1 0-3-3M3 14h15a3 3 0 1 1-3 3M3 19h6',
};
const skyOf = (w: { snow: number; rain: number; wind: number; sun: boolean }) => (w.snow > 1 ? 'snow' : w.rain > 1 ? 'rain' : w.wind > 42 ? 'wind' : w.sun ? 'sun' : 'cloud');
const skyName: Record<string, string> = { snow: 'Snow', rain: 'Rain', wind: 'Windy', sun: 'Sunny', cloud: 'Cloudy' };
const badge = (g: number) => `<svg class="grade" viewBox="0 0 20 20" role="img" aria-label="${GRADES[g]}"><path fill="${GRADE_COLORS[g]}" d="${['M10 2a8 8 0 1 0 0 16 8 8 0 0 0 0-16', 'M3 3h14v14H3z', 'M10 1l7 9-7 9-7-9z', 'M6 2l5 8-5 8-5-8zM14 2l5 8-5 8-5-8z'][g]}"/></svg>`;
const stars = (n: number) => `<span class="stars" style="--n:${n}" role="img" aria-label="${n.toFixed(1)} out of 5 stars">★★★★★</span>`;

const news = (text: string, about?: string) => {
  const el = document.createElement(about ? 'button' : 'div');
  el.className = 'note'; el.textContent = text;
  if (about) el.addEventListener('click', () => { el.remove(); open(about); });
  $('news').append(el);
  while ($('news').children.length > 3) $('news').firstElementChild!.remove();
  setTimeout(() => el.remove(), 6500);
};

// ---- Live numbers: a panel is written once, then only these change

let lives: [HTMLElement, () => string][] = [], waiting: (() => string)[] = [];
const live = (f: () => string) => `<span data-live="${waiting.push(f) - 1}">${f()}</span>`;
const settle = (root: HTMLElement) => { root.querySelectorAll<HTMLElement>('[data-live]').forEach((el) => lives.push([el, waiting[+el.dataset.live!]])); waiting = []; };
const refresh = () => { lives = lives.filter(([el]) => el.isConnected); for (const [el, f] of lives) { if (el.querySelector('button') && el.matches(':hover, :focus-within')) continue; const t = f(); if (el.innerHTML !== t && el.dataset.was !== t) { el.innerHTML = t; el.dataset.was = t; } } };

const open = (what: string): void => {
  const [kind, id] = what.split(':');
  if (kind === 'level') return perkCard();
  if (kind === 'trail' && !id) return startPlan('trail');
  if (kind === 'hut' && !id) return startPlan('hut');
  if (kind === 'lift' && !id) return startPlan('lift');
  if (plan) stopPlan();
  picked = id ? { kind: kind as Pick['kind'], id: +id } : null;
  panel = what; draw();
};
const shut = () => { panel = ''; picked = null; draw(); };

const row = (label: string, value: string) => `<div class="row"><dt>${label}</dt><dd>${value}</dd></div>`;
const act = (what: string, label: string, cost?: number, off = '') => `<button type="button" class="act" data-act="${what}"${cost !== undefined ? ` data-cost="${cost}"` : ''}${off ? ' disabled' : ''}><span>${label}</span><b>${off || (cost !== undefined ? usd(cost) : '')}</b></button>`;
const title = (text: string, sub = '', rename = '') => `<div class="ptop"><div>${rename ? `<input id="rename" value="${esc(text)}" maxlength="24" aria-label="${rename}" autocomplete="off" />` : `<h2 id="ptitle" tabindex="-1">${text}</h2>`}${sub ? `<p>${sub}</p>` : ''}</div><button type="button" class="x" data-act="shut" aria-label="Close">${icon('M5 5l14 14M19 5 5 19')}</button></div>`;

const PANELS: Record<string, (id: number) => string> = {
  village: () => {
    const g = game!;
    return title('Village', 'Each building helps the whole mountain.') + `<ul class="shop">${Object.entries(BUILDINGS).map(([id, b]) => {
      const n = g.has(id), max = n >= b.costs.length, locked = b.level > g.s.level;
      return `<li${locked ? ' class="locked"' : ''}><div><h3>${b.name}${n ? ` <small>level ${n}</small>` : ''}</h3><p>${locked ? `Opens at level ${b.level}` : b.now(n)}</p>${!locked && !max ? `<p class="next">Next: ${b.now(n + 1).replace(/^\w/, (c) => c.toLowerCase())}</p>` : ''}</div>${locked ? '' : max ? '<b class="full">Full</b>' : `<button type="button" class="buy" data-act="build:${id}" data-cost="${b.costs[n]}" aria-label="${n ? 'Upgrade' : 'Build'} ${b.name} for ${usd(b.costs[n])}">${usd(b.costs[n])}</button>`}</li>`;
    }).join('')}</ul>`;
  },
  guests: () => {
    const g = game!, list = (t: Record<string, number>, total: number) => {
      const all = Object.entries(t).sort((a, b) => b[1] - a[1]).slice(0, 7);
      if (!all.length) return '<p class="quiet">Nobody has said anything yet.</p>';
      return `<ul class="say">${all.map(([k, n]) => { const q = thought(g, k); return `<li${q.good ? ' class="good"' : ''}>${q.about ? `<button type="button" data-act="open:${q.about}">${esc(q.text)}</button>` : `<span>${esc(q.text)}</span>`}<b>${Math.min(100, Math.max(1, Math.round((n / Math.max(1, total)) * 100)))}%</b></li>`; }).join('')}</ul>`;
    };
    const mix = () => [0, 1, 2, 3].map((a) => { const n = g.guests.filter((q) => q.a === a).length; return `${ABILITY[a]}: ${n}`; }).join(' · ');
    return title('Guests', `${live(() => plural(g.s.came, 'guest'))} today, ${live(() => g.s.onHill.toLocaleString())} here now`)
      + `<p class="quiet">${live(mix)}</p><h3>What people are saying today</h3><div data-html="say">${live(() => list(g.s.thoughts, g.s.came))}</div>`
      + (g.s.yesterday ? `<h3>Yesterday</h3>${list(g.s.past, g.s.yesterday)}<dl>${row('Guests', g.s.yesterday.toLocaleString())}${row('Average score', g.s.report.score.toFixed(1))}${row('Average wait', `${Math.round(g.s.report.wait * 3.8)} min`)}</dl>` : '')
      + '<p class="quiet">Tap a comment to see what it is about. Zoom in and tap a skier to meet them.</p>';
  },
  money: () => {
    const g = game!, names: [string, string, number][] = [['tickets', 'Tickets', 1], ['food', 'Food', 1], ['shops', 'Rentals and lessons', 1], ['hotel', 'Hotel', 1], ['goals', 'Goals', 1], ['other', 'Other', 1], ['lifts', 'Running lifts', -1], ['snow', 'Grooming and snow', -1], ['village', 'Staff and trails', -1], ['interest', 'Interest', -1], ['building', 'Building', -1]];
    const cells = (l: Ledger, k: string, sign: number) => usd(l[k] ? l[k] * sign : 0);
    return title('Money') + `<label class="ticket" for="ticket">Day ticket <output>${live(() => usd(g.s.ticket))}</output></label><input type="range" id="ticket" min="10" max="220" value="${g.s.ticket}" />
      <p class="quiet">Guests think a day here is worth ${live(() => usd(g.fair))}. ${live(() => (g.s.ticket > g.fair * 1.08 ? 'You charge more, so fewer come and they mind.' : g.s.ticket < g.fair * 0.92 ? 'You charge less, so more people come.' : 'Your price is about right.'))}</p>
      <table><thead><tr><th scope="col"><span class="sr">Item</span></th><th scope="col">Today</th><th scope="col">Season</th></tr></thead><tbody>${names.map(([k, n, sign]) => `<tr><th scope="row">${n}</th><td>${live(() => cells(g.s.today, k, sign))}</td><td>${live(() => cells(g.s.year, k, sign))}</td></tr>`).join('')}</tbody><tfoot><tr><th scope="row">Profit before building</th><td>${live(() => usd(Game.profit(g.s.today)))}</td><td>${live(() => usd(Game.profit(g.s.year)))}</td></tr></tfoot></table>
      <p class="quiet">Lifts, staff and interest are paid at closing: about ${live(() => { const u = g.upkeep; return usd(u.lifts + u.village + u.interest); })} today.</p>
      <h3>Bank loan</h3><p class="quiet">You owe ${live(() => usd(g.s.loan))} of a possible ${usd(g.credit)}. Interest is ${g.perk('bank') ? '0.3' : '0.6'}% a day.</p><div class="pair">${act('borrow', 'Borrow $10,000')}${act('repay', 'Repay $10,000')}</div>`;
  },
  goals: () => {
    const g = game!, { s } = g;
    const progress = (kind: string, arg: number | undefined, target: number) => live(() => `<i style="--p:${clamp(g.metric(kind, arg) / target, 0, 1)}"></i>`);
    const count = (kind: string, arg: number | undefined, target: number) => live(() => { const n = g.metric(kind, arg); return kind === 'profit' ? `${short(n)} of ${short(target)}` : `${n.toLocaleString()} of ${target.toLocaleString()}`; });
    const own = Object.entries(s.perks);
    return title(`Level ${live(() => String(s.level))}`, live(() => `${Math.floor(s.xp).toLocaleString()} of ${Game.need(s.level).toLocaleString()} happy guests to reach level ${s.level + 1}`))
      + (s.picks ? `<button type="button" class="act coral" data-act="open:level"><span>Pick something new</span><b>${s.picks}</b></button>` : '')
      + `<h3>Goals</h3><ul class="goals">${s.goals.map((q) => `<li><p>${q.text}</p><small>${count(q.kind, q.arg, q.target)}. Pays ${usd(q.cash * (1 + g.perk('goals') * 0.3))}</small><div class="bar">${progress(q.kind, q.arg, q.target)}</div></li>`).join('')}</ul>
      <h3>Medals</h3><p class="quiet">Two medals open the next mountain.</p><ul class="goals">${g.m.medals.map((q, i) => `<li${s.medals[i] ? ' class="won"' : ''}><p>${q.text}</p><small>${s.medals[i] ? 'Won' : count(q.kind, q.arg, q.target)}</small>${s.medals[i] ? '' : `<div class="bar">${progress(q.kind, q.arg, q.target)}</div>`}</li>`).join('')}</ul>`
      + (own.length ? `<h3>What you have picked</h3><ul class="plain">${own.map(([id, n]) => `<li><b>${PERKS[id].name}</b>${n > 1 ? ` ×${n}` : ''}. ${PERKS[id].text}</li>`).join('')}</ul>` : '');
  },
  weather: () => {
    const g = game!, { s } = g;
    return title('Weather', `${WEEKDAYS[s.day % 7]}, day ${s.day + 1} of ${DAYS}, season ${s.season}`) + `<ul class="days">${s.weather.map((w, i) => { const k = skyOf(w); return `<li><b>${i ? (s.day + i < DAYS ? WEEKDAYS[(s.day + i) % 7] : 'New season') : 'Today'}</b>${icon(ICONS[k])}<span>${skyName[k]}, ${warmth(w.temp)}F${w.snow > 1 ? `, ${inches(w.snow)} in of snow` : w.rain > 1 ? ', rain' : ''}, wind ${w.wind} mph</span></li>`; }).join('')}</ul>
      <p class="quiet">Snow falls overnight. Rain and warm days melt it. Lifts stop when the wind is too strong, and high lifts stop first. Weekends are busiest.</p>`;
  },
  lift: (id) => {
    const g = game!, l = g.s.lifts.find((x) => x.id === id);
    if (!l) return '';
    const t = LIFTS[l.type], rt = () => g.liftBy(id), up = Object.entries(LIFTS).filter(([, x]) => x.level > t.level || (l.type === 'rope' && x === LIFTS.double));
    return title(l.name, t.name, 'Lift name') + `<dl>${row('In line', live(() => plural(rt()?.queue.length ?? 0, 'person').replace('persons', 'people')))}${row('Wait', live(() => (rt() ? `${Math.round(g.waitAt(rt()!) * 3.8)} min` : '')))}${row('Riders today', live(() => l.rides.toLocaleString()))}${row('Length', feet(dist(l.a, l.b)))}${row('Stops for wind above', t.wind > 90 ? 'Never' : `${g.windLimit(l)} mph (now ${live(() => String(Math.round(g.windAt(l.b[1]))))} at the top)`)}${row('Cost to run', `${usd(t.upkeep)} a day`)}</dl>`
      + (l.broken ? '<p class="warn">Broken down. It should run again tomorrow.</p>' : '') + (rt()?.top.length ? '' : '<p class="warn">No trail starts at the top, so nobody rides it.</p>')
      + `<h3>Replace it with</h3>${up.length ? up.map(([k, x]) => act(`liftup:${id}:${k}`, x.name, g.upgradePrice(l, k), x.level > g.s.level ? `Level ${x.level}` : dist(l.a, l.b) > x.max ? 'Too long' : '')).join('') : '<p class="quiet">This is the best lift there is.</p>'}
      <div class="pair">${act(`toggle:lift:${id}`, l.open ? 'Close lift' : 'Open lift')}${act(`remove:lift:${id}`, 'Remove')}</div>`;
  },
  trail: (id) => {
    const g = game!, t = g.s.trails.find((x) => x.id === id);
    if (!t) return '';
    const rt = () => g.trailBy(id), len = lengthOf(t.pts), ground = () => g.s.trails.filter((x) => x.care).reduce((s, x) => s + lengthOf(x.pts) * (x.width / 34), 0), can = GROOM[g.has('garage')] * (1 + g.perk('tiller') * 0.25) * g.modOf('groom');
    const face = () => (t.ice > 0.45 ? 'Icy' : t.fresh > 12 ? 'Fresh snow' : t.groom > 0.75 ? 'Freshly groomed' : t.groom > 0.45 ? 'Packed' : 'Bumpy');
    return title(t.name, `${badge(t.grade)} ${GRADES[t.grade]}`, 'Trail name') + `<dl>${row('Now', live(() => g.shut(t) || 'Open'))}${row('Snow', live(() => `${inches(t.depth)} in. ${face()}`))}${row('Skied today', live(() => plural(t.runs, 'time')))}${row('On it now', live(() => `${rt()?.on ?? 0}`))}${row('Length', feet(len))}</dl>`
      + (rt()?.linked ? '' : '<p class="warn">Nothing leads here yet. Start it at the top of a lift or on another trail.</p>') + (rt()?.ends ? '' : '<p class="warn">It stops in the middle of nowhere. Join it to a lift, a trail or the village.</p>')
      + `<label class="check"><input type="checkbox" data-act="care:${id}"${t.care ? ' checked' : ''} /> Groom it every night</label><p class="quiet">${live(() => `Your groomers can cover ${feet(can)}, and ${feet(ground())} is on their list.`)}</p>`
      + act(`widen:${id}`, 'Make it wider', g.widenCost(t), t.width >= 62 ? 'Widest' : '')
      + act(`guns:${id}`, 'Add snow guns', g.gunCost(t), t.guns ? 'Added' : !g.has('guns') ? 'Needs a snowmaking plant' : '')
      + `<div class="pair">${act(`toggle:trail:${id}`, t.open ? 'Close trail' : 'Open trail')}${act(`remove:trail:${id}`, 'Remove')}</div>`;
  },
  hut: (id) => {
    const g = game!, h = g.s.huts.find((x) => x.id === id);
    if (!h) return '';
    const t = HUTS[h.size], next = HUTS[h.size + 1];
    return title(h.name, t.name, 'Hut name') + `<dl>${row('Inside now', live(() => `${g.guests.filter((q) => q.hut === h).length} of ${t.seats}`))}${row('Visits today', live(() => h.visits.toLocaleString()))}${row('Each visit earns', usd(t.spend * 1.3 ** g.perk('cocoa')))}${row('Cost to run', `${usd(t.upkeep)} a day`)}</dl>`
      + (next ? act(`hutup:${id}`, `Turn it into a ${next.name.toLowerCase()}, ${next.seats} seats`, g.hutCost(h.size + 1), next.level > g.s.level ? `Level ${next.level}` : '') : '<p class="quiet">It cannot get any grander.</p>') + act(`remove:hut:${id}`, 'Remove');
  },
  guest: (id) => {
    const g = game!, q = g.guests.find((x) => x.id === id);
    if (!q) return '';
    const here = () => g.guests.includes(q), doing = () => (!here() ? 'Gone home' : { walk: q.then === 'leave' ? 'Heading home' : 'Walking to a lift', queue: `In line at ${esc(q.lr?.l.name ?? 'a lift')}`, ride: `Riding ${esc(q.lr?.l.name ?? 'a lift')}`, ski: `Skiing ${esc(q.tr?.t.name ?? '')}`, hut: 'Having soup', fall: 'Waiting for ski patrol' }[q.st]);
    return title(guestName(q), ABILITY[q.a]) + `<dl>${row('Now', live(doing))}${row('Runs', live(() => String(q.runs)))}${row('Trails tried', live(() => String(q.seen.size)))}${row('Would rate today', live(() => (q.runs ? `${g.score(q).toFixed(1)} of 5` : 'Too soon to say')))}</dl><p class="speech">${live(() => (q.say ? `“${esc(thought(g, q.say).text)}”` : '“Just happy to be here.”'))}</p>`;
  },
};

const draw = () => {
  const el = $('panel'), [kind, id] = panel.split(':'), had = el.dataset.now === panel ? el.scrollTop : 0;
  const html = panel && game ? PANELS[kind]?.(+(id ?? 0)) ?? '' : '';
  if (!html && panel) { panel = ''; picked = null; }
  el.hidden = !html; el.innerHTML = html;
  settle(el); el.scrollTop = had;
  if (html && el.dataset.now !== panel) $('ptitle')?.focus({ preventScroll: true });
  el.dataset.now = panel;
  document.querySelectorAll<HTMLElement>('[data-tool]').forEach((b) => b.setAttribute('aria-pressed', String(plan ? b.dataset.tool === plan.kind : b.dataset.tool === kind && !id)));
  afford();
};
const afford = () => document.querySelectorAll<HTMLButtonElement>('[data-cost]').forEach((b) => { b.toggleAttribute('data-poor', !!game && game.s.cash < +b.dataset.cost!); });

// ---- Building

const startPlan = (kind: Plan['kind']) => {
  if (!game) return;
  if (kind === 'hut' && HUTS[0].level > game.s.level) return news(`Warming huts open at level ${HUTS[0].level}.`);
  panel = ''; picked = null; drawn = false; held = true;
  plan = { kind, type: liftType, pts: [], ok: false };
  paint.changed(); strip(); draw(); play('tap');
};
const stopPlan = () => { plan = null; drawn = false; held = false; paint.changed(); strip(); draw(); };
const planProblem = () => {
  if (!plan || !game) return '';
  if (plan.kind === 'trail') return game.trailProblem(plan.pts);
  if (plan.kind === 'hut') return plan.pts[0] ? game.hutProblem(plan.pts[0]) : '';
  return plan.pts[1] ? game.liftProblem(plan.type!, plan.pts[0], plan.pts[1]) : '';
};
const strip = () => {
  const el = $('strip');
  el.hidden = !plan;
  if (!plan || !game) return;
  const g = game, why = planProblem(); let info = '', cost = 0;
  if (plan.kind === 'lift') {
    const [a, b] = plan.pts;
    if (b) { cost = g.liftCost(plan.type!, dist(a, b)); info = `<b>${LIFTS[plan.type!].name}</b> ${feet(dist(a, b))}, ${usd(cost)}`; }
    else info = a ? 'Now tap where the top goes.' : 'Drag from the bottom of the lift to the top. Start on the dashed line, or where a trail ends.';
  } else if (plan.kind === 'trail') {
    if (plan.pts.length > 1) { cost = g.trailCost(lengthOf(plan.pts)); info = `${badge(plan.grade ?? 0)} <b>${GRADES[plan.grade ?? 0]}</b> ${feet(lengthOf(plan.pts))}, ${usd(cost)}`; } else info = 'Draw from the top of a lift down to the village, a lift or another trail.';
  } else info = plan.pts.length ? `<b>${HUTS[0].name}</b> ${usd(g.hutCost(0))}` : 'Tap beside a trail. Hungry skiers stop there.';
  let hint = '';
  if (drawn && plan.kind === 'trail' && !why) {
    const [p, q] = [plan.pts[0], plan.pts[plan.pts.length - 1]];
    const from = g.lifts.some((l) => dist(l.l.b, p) < 62) || g.trails.some((t) => g.near(t, p, 40, 0, 1) !== null), to = g.onStrip(q) || g.lifts.some((l) => dist(l.l.a, q) < 75) || g.trails.some((t) => g.near(t, q, 42, 0, 0.96) !== null);
    if (!from) hint = 'Nothing leads to the top of this yet.'; else if (!to) hint = 'This stops before it reaches a lift, a trail or the village.';
  }
  el.innerHTML = `${plan.kind === 'lift' ? `<div class="types" role="group" aria-label="Kind of lift">${Object.entries(LIFTS).map(([k, t]) => `<button type="button" data-act="type:${k}" aria-pressed="${k === plan!.type}"${t.level > g.s.level ? ' disabled' : ''}>${t.name}<small>${t.level > g.s.level ? `Level ${t.level}` : `${Math.round(t.seats / t.every * 10) / 10} people a second, up to ${feet(t.max)}`}</small></button>`).join('')}</div>` : ''}
    ${plan.kind === 'trail' && !drawn ? `<p class="legend"><span>Straight down is:</span>${[0, 1, 2, 3].map((k) => `<span>${badge(k)}${['easy', 'medium', 'hard', 'expert'][k]}</span>`).join('')}<span>Wind side to side to make it easier.</span></p>` : ''}
    <div class="do"><p>${info}${(drawn && why) || hint ? `<br /><em>${why || hint}</em>` : ''}</p><button type="button" class="ghost" data-act="cancel">${drawn ? 'Start over' : 'Done'}</button>${drawn ? `<button type="button" class="go" data-act="confirm"${why ? ' disabled' : ''}>Build</button>` : ''}</div>`;
};
const cancel = () => { if (plan && (drawn || plan.pts.length)) { plan.pts = []; drawn = false; strip(); } else stopPlan(); };
const confirmPlan = () => {
  if (!plan || !drawn || !game) return;
  const g = game, p = plan;
  const made = p.kind === 'lift' ? g.addLift(p.type!, p.pts[0], p.pts[1]) : p.kind === 'trail' ? g.addTrail(p.pts) : g.addHut(p.pts[0]);
  if (!made) { play('no'); return strip(); }
  play('build');
  g.checkGoals(false); save();
  if (p.kind === 'lift' && !g.liftBy(made.id)!.top.length) { startPlan('trail'); news(`${made.name} is up. Now draw a trail down from it.`); return; }
  stopPlan();
  if (p.kind === 'trail') news(`${made.name} is cut and ready.`, `trail:${made.id}`);
};

const snapTop = (p: Pt): Pt => {
  const g = game!, near = Math.max(56, 38 / paint.zoom);
  const lift = g.s.lifts.map((l) => l.b).sort((a, b) => dist(a, p) - dist(b, p))[0];
  if (lift && dist(lift, p) < near) return [lift[0], lift[1] + 2];
  let best: Pt = p, d = Math.max(18, 14 / paint.zoom);
  for (const t of g.s.trails) for (const q of t.pts) if (dist(q, p) < d) { d = dist(q, p); best = q; }
  return best;
};
const snapEnd = (p: Pt): Pt => {
  const g = game!, near = Math.max(50, 24 / paint.zoom);
  if (p[1] > g.land.baseY - 85) return [p[0], Math.max(p[1], g.land.baseY - 8)];
  const lift = g.s.lifts.map((l) => l.a).filter((a) => a[1] >= p[1] - 20).sort((a, b) => dist(a, p) - dist(b, p))[0];
  if (lift && dist(lift, p) < near) return [lift[0], Math.max(p[1], lift[1])];
  let best: Pt = p, d = Math.max(26, 18 / paint.zoom);
  for (const t of g.s.trails) for (const q of t.pts) if (q[1] >= p[1] - 4 && dist(q, p) < d) { d = dist(q, p); best = q; }
  return best;
};
const snapBase = (p: Pt): Pt => {
  const g = game!, near = Math.max(44, 24 / paint.zoom);
  if (p[1] > g.land.baseY - 70) return [p[0], g.land.baseY - 14];
  const end = g.s.trails.map((t) => t.pts[t.pts.length - 1]).filter((q) => !g.onStrip(q)).sort((a, b) => dist(a, p) - dist(b, p))[0];
  return end && dist(end, p) < near ? end : p;
};

let raw: Pt[] = [];
const drawAt = (sx: number, sy: number, first: boolean) => {
  if (!plan || !game) return;
  let p = paint.world(sx, sy);
  const g = game;
  if (plan.kind === 'hut') { plan.pts = [p]; plan.ok = !g.hutProblem(p); return; }
  if (plan.kind === 'lift') {
    if (first && plan.pts.length !== 1) { plan.pts = [snapBase(p)]; drawn = false; return; }
    if (dist(plan.pts[0], p) * paint.zoom < 14) { plan.pts = [plan.pts[0]]; return; }
    p = [clamp(p[0], 32, g.land.shape.w - 32), p[1]]; p = [p[0], Math.max(p[1], g.land.ridge(p[0]) + 10)];
    plan.pts = [plan.pts[0], p]; plan.ok = !planProblem();
    return;
  }
  if (first) { raw = [snapTop(p)]; plan.pts = []; return; }
  const last = raw[raw.length - 1];
  p = [clamp(p[0], 32, g.land.shape.w - 32), Math.min(p[1], g.land.baseY + 12)]; p = [p[0], Math.max(p[1], g.land.ridge(p[0]) + 10)];
  if (p[1] < last[1] - 9 || dist(p, last) < 8) return;
  raw.push([p[0], Math.max(p[1], last[1] + 0.2)]);
  if (lengthOf(raw) > 30) { plan.pts = smooth(raw); plan.grade = gradeOf(pitchOf(g.land, plan.pts)); plan.ok = !planProblem(); }
};
const drawEnd = () => {
  if (!plan || !game) return;
  if (plan.kind === 'lift') { if (!plan.pts[1]) return strip(); if (plan.pts[1][1] > plan.pts[0][1]) plan.pts = [snapBase(plan.pts[1]), plan.pts[0]]; plan.ok = !planProblem(); drawn = true; }
  if (plan.kind === 'hut') { if (!plan.pts.length) return; drawn = true; }
  if (plan.kind === 'trail') {
    if (raw.length < 3) { plan.pts = []; return strip(); }
    const end = snapEnd(raw[raw.length - 1]);
    if (dist(end, raw[raw.length - 1]) > 1) raw.push(end);
    plan.pts = smooth(raw); plan.grade = gradeOf(pitchOf(game.land, plan.pts)); plan.ok = !planProblem(); drawn = true;
  }
  strip();
};

// ---- Touch, mouse and keys

const pointers = new Map<number, Pt>();
let start: Pt | null = null, moved = false, drawing = false, pinch = 0;
const tapAt = (sx: number, sy: number) => {
  const g = game!, p = paint.world(sx, sy), px = 1 / paint.zoom;
  if (paint.zoom > 0.9) { const q = g.guests.filter((o) => o.st !== 'hut').map((o) => [Math.hypot((o.sx ?? o.x) - p[0], (o.sy ?? o.y) - 4 - p[1]), o.id]).sort((a, b) => a[0] - b[0])[0]; if (q && q[0] < 11 * px) return open(`guest:${q[1]}`); }
  const hut = g.s.huts.find((h) => dist([h.at[0], h.at[1] - 8], p) < Math.max(24, 20 * px));
  if (hut) return open(`hut:${hut.id}`);
  let best = '', d = Math.max(13, 15 * px);
  for (const l of g.s.lifts) { const len = dist(l.a, l.b), t = clamp(((p[0] - l.a[0]) * (l.b[0] - l.a[0]) + (p[1] + 8 - l.a[1]) * (l.b[1] - l.a[1])) / (len * len), 0, 1), q = dist([l.a[0] + (l.b[0] - l.a[0]) * t, l.a[1] + (l.b[1] - l.a[1]) * t - 8], p); if (q < d) { d = q; best = `lift:${l.id}`; } }
  if (best) return open(best);
  d = Math.max(20, 16 * px);
  for (const t of g.s.trails) for (const q of t.pts) if (dist(q, p) < d) { d = dist(q, p); best = `trail:${t.id}`; }
  if (best) return open(best);
  if (p[1] > g.land.baseY - 45) return open('village');
  shut();
};
const listen = (cv: HTMLCanvasElement) => {
  const at = (e: PointerEvent | WheelEvent): Pt => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  cv.addEventListener('pointerdown', (e) => {
    if (!game || titleOpen) return;
    cv.setPointerCapture(e.pointerId); pointers.set(e.pointerId, at(e)); (document.activeElement as HTMLElement | null)?.blur?.();
    if (pointers.size === 2) { if (drawing) { drawing = false; if (plan?.kind !== 'lift' || plan.pts.length > 1) { plan!.pts = []; } drawn = false; strip(); } const [a, b] = [...pointers.values()]; pinch = dist(a, b); moved = true; return; }
    start = at(e); moved = false;
    if (plan && e.button === 0) { drawing = true; if (drawn) { drawn = false; plan.pts = []; } drawAt(...start, true); strip(); }
  });
  cv.addEventListener('pointermove', (e) => {
    const was = pointers.get(e.pointerId), now = at(e);
    if (!was || !game) return;
    pointers.set(e.pointerId, now);
    if (pointers.size === 2) { const [a, b] = [...pointers.values()], d = dist(a, b); paint.move((now[0] - was[0]) / 2, (now[1] - was[1]) / 2); if (pinch) paint.zoomAt(d / pinch, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); pinch = d; return; }
    if (start && dist(start, now) > 6) moved = true;
    if (drawing) { drawAt(...now, false); strip(); } else if (moved) paint.move(now[0] - was[0], now[1] - was[1]);
  });
  const up = (e: PointerEvent) => {
    if (!pointers.delete(e.pointerId)) return;
    pinch = 0;
    if (drawing) { drawing = false; drawEnd(); } else if (!moved && !plan && e.type === 'pointerup' && start) tapAt(...start);
    if (!pointers.size) start = null;
  };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  cv.addEventListener('contextmenu', (e) => e.preventDefault());
  cv.addEventListener('wheel', (e) => { e.preventDefault(); if (!titleOpen) paint.zoomAt(Math.exp(-clamp(e.deltaY, -120, 120) * (e.ctrlKey ? 0.01 : 0.0022)), ...at(e)); }, { passive: false });
};
const keys = new Set<string>();
const setSpeed = (n: number) => { speed = n; document.querySelectorAll<HTMLElement>('[data-speed]').forEach((b) => b.setAttribute('aria-pressed', String(+b.dataset.speed! === n))); };
let lastSpeed = 1;
document.addEventListener('keydown', (e) => {
  if (!game || titleOpen || $<HTMLDialogElement>('card').open || (e.target as HTMLElement).tagName === 'INPUT' || e.ctrlKey || e.metaKey || e.altKey) return;
  const k = e.key.toLowerCase();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'w', 'a', 's', 'd'].includes(k)) { keys.add(k); if (k.startsWith('arrow') && !$('panel').contains(document.activeElement)) e.preventDefault(); return; }
  const onButton = (e.target as HTMLElement).tagName === 'BUTTON';
  if (k === ' ' && !onButton) { e.preventDefault(); if (speed) { lastSpeed = speed; setSpeed(0); } else setSpeed(lastSpeed); }
  else if (k === 'enter' && !onButton && drawn) confirmPlan();
  else if (k === 'escape') { if (plan) cancel(); else if (panel) shut(); else menu(); }
  else if ('123'.includes(k)) setSpeed(+k);
  else if (k === 'l') startPlan('lift'); else if (k === 't') startPlan('trail'); else if (k === 'h') startPlan('hut');
  else if (k === 'v' || k === 'g' || k === 'm' || k === 'o') { const p = { v: 'village', g: 'guests', m: 'money', o: 'goals' }[k]; if (panel === p) shut(); else open(p); }
  else if (k === '+' || k === '=') paint.zoomAt(1.25, paint.w / 2, paint.h / 2); else if (k === '-') paint.zoomAt(0.8, paint.w / 2, paint.h / 2);
});
document.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
window.addEventListener('blur', () => keys.clear());

// ---- Cards that stop the game

const card = (html: string) => { const d = $<HTMLDialogElement>('card'); d.innerHTML = html; if (!d.open) d.showModal(); d.scrollTop = 0; };
const closeCard = () => { $<HTMLDialogElement>('card').close(); if (queue.length) queue.shift()!(); };
let queue: (() => void)[] = [];
const later = (f: () => void) => { if ($<HTMLDialogElement>('card').open || titleOpen || plan) queue.push(f); else f(); };
let event: Happening | null = null;
const eventCard = (e: Happening) => { event = e; card(`<h2>${e.title}</h2><p>${e.text(game!)}</p><div class="choices">${e.choices.map((c, i) => `<button type="button" data-act="choose:${i}"${c.can && !c.can(game!) ? ' disabled' : ''}><b>${c.label}</b><span>${c.can && !c.can(game!) ? 'Not enough cash' : c.note}</span></button>`).join('')}</div>`); };
const perkCard = (): void => {
  const offers = game!.offers();
  if (!offers.length) return open('goals');
  card(`<h2>Level ${game!.s.level}</h2><p>Pick one. It lasts as long as this resort does.</p><div class="choices">${offers.map((id) => `<button type="button" data-act="perk:${id}"><b>${PERKS[id].name}${game!.perk(id) ? ` ${game!.perk(id) + 1}` : ''}</b><span>${PERKS[id].text}</span></button>`).join('')}</div><button type="button" class="text" data-act="closecard">Decide later</button>`);
};
const seasonCard = (year: Ledger, season: number) => {
  const g = game!, i = MOUNTAINS.findIndex((m) => m.id === g.s.mountain), next = MOUNTAINS[i + 1], go = i >= 0 && next && medalsOn(g.s.mountain) >= 2;
  card(`<h2>Season ${season} is over</h2><p>${esc(g.m.name)} rests for the summer. ${stars(g.s.rating)}</p><dl>${row('Profit before building', usd(Game.profit(year)))}${row('Spent on building', usd(year.building))}${row('Busiest day so far', plural(g.s.best, 'guest'))}${row('Guests so far', g.s.total.toLocaleString())}${row('Medals', `${g.s.medals.filter(Boolean).length} of 3`)}</dl><p>The snow resets. Everything you built is still here.</p><div class="choices"><button type="button" data-act="closecard"><b>Start season ${season + 1}</b><span>Keep growing ${esc(g.m.name)}</span></button>${go ? `<button type="button" data-act="mountain:${next.id}"><b>Go to ${next.name}</b><span>${next.note} This resort is saved.</span></button>` : ''}</div>`);
};
const bankCard = () => card(`<h2>The bank is on the phone</h2><p>You have been out of money for five days. They will cover the debt and add ${usd(15000)}, but it goes on your loan, and word gets around.</p><div class="choices"><button type="button" data-act="bailout"><b>Take the deal</b><span>Your rating drops a little</span></button><button type="button" data-act="restart"><b>Start this mountain over</b><span>A clean slate and a clear hill</span></button></div>`);
const helpCard = () => card(`<h2>How to play</h2><ol class="help"><li><b>Lifts</b> take people up. <b>Trails</b> bring them down. Every trail needs a way to its top and somewhere to end.</li><li><b>Straight lines are hard and winding lines are easy.</b> Beginners need green trails, and experts get bored on them, so build a mix.</li><li><b>Read what guests say.</b> The Guests panel tells you what is wrong, and a tap takes you there.</li><li><b>Good days raise your rating.</b> A better rating brings more people, who will pay more.</li><li><b>Happy guests raise your level,</b> which opens better lifts and buildings.</li></ol><h3 class="keys">Keys</h3><p class="keys"><kbd>L</kbd> lift <kbd>T</kbd> trail <kbd>H</kbd> hut <kbd>V</kbd> village <kbd>G</kbd> guests <kbd>M</kbd> money <kbd>O</kbd> goals <kbd>Space</kbd> pause <kbd>1</kbd><kbd>2</kbd><kbd>3</kbd> speed <kbd>Enter</kbd> build <kbd>Esc</kbd> back</p><p class="quiet">Drag to move around, and scroll or pinch to zoom. Time stops while you build. The game saves by itself, in this browser only.</p><div class="choices"><button type="button" data-act="closecard"><b>Back to the mountain</b></button></div>`);

// ---- Title screen and menu

const menu = () => {
  if (plan) stopPlan();
  save(); titleOpen = true; framed = null; panel = ''; picked = null; draw();
  document.body.dataset.title = ''; $('title').hidden = false; $('news').textContent = '';
  const saved = store.games[store.last];
  const item = (m: Mountain, i: number) => {
    const s = store.games[m.id], ok = i < 0 ? unlocked(MOUNTAINS.length - 1) && medalsOn(MOUNTAINS[MOUNTAINS.length - 1].id) >= 2 : unlocked(i), won = medalsOn(m.id);
    return `<li><button type="button" data-act="mountain:${m.id}"${ok ? '' : ' disabled'}><b>${i < 0 && !s ? 'Somewhere new' : m.name}</b><span>${ok ? (s ? `Season ${s.season}, day ${s.day + 1}. ${s.rating.toFixed(1)} stars` : m.note) : i < 0 ? 'Win two medals on The Long Cold' : `Win two medals on ${MOUNTAINS[i - 1].name}`}</span><i aria-label="${won} of 3 medals">${'●'.repeat(won)}${'○'.repeat(3 - won)}</i></button>${s && ok ? `<button type="button" class="text" data-act="over:${m.id}" aria-label="Start ${m.name} over">Start over</button>` : ''}</li>`;
  };
  $('title').innerHTML = `<div><h1>First Chair</h1><p class="lede">Build a ski resort. Put up lifts, draw the trails, and keep the snow good and the lines short.</p>
    ${saved ? `<button type="button" class="big" data-act="resume">Back to ${esc(saved.mountain === 'wild' ? wild(saved.seed).name : MOUNTAINS.find((m) => m.id === saved.mountain)!.name)}</button>` : `<button type="button" class="big" data-act="mountain:mitten">Start on Mitten Hill</button>`}
    <h2>Mountains</h2><ul>${MOUNTAINS.map(item).join('')}${item(store.games.wild ? wild(store.games.wild.seed) : wild(1), -1)}</ul>
    <p class="foot"><button type="button" class="text" data-act="help">How to play</button><button type="button" class="text" data-act="sound">Sound is ${store.quiet ? 'off' : 'on'}</button><a href="/">Leave for the home page</a></p></div>`;
};
const enter = () => {
  titleOpen = false; delete document.body.dataset.title; $('title').hidden = true; held = false;
  paint.home(); draw(); hud();
  if (queue.length) queue.shift()!();
};
const begin = (g: Game) => {
  game = g; queue = []; plan = null; panel = ''; picked = null; strip();
  g.say = news; g.ask = (e) => later(() => eventCard(e)); g.ended = (y, n) => { save(); later(() => seasonCard(y, n)); };
  g.chime = (k) => { play(k); if (k === 'goal' || k === 'medal' || k === 'level') { save(); if (panel === 'goals') draw(); } };
  g.saved = () => { save(); play('dawn'); if (g.s.red >= 5) later(bankCard); if (panel && !$('panel').contains(document.activeElement)) draw(); };
  if (paint) paint.setGame(g);
};
const visit = (id: string, fresh = false) => {
  const old = store.games[id];
  begin(old && !fresh ? new Game(old) : Game.fresh(id === 'wild' ? wild(1 + Math.floor(Math.random() * 1e6)) : MOUNTAINS.find((m) => m.id === id)!));
  active = true; save(); enter(); setSpeed(1);
  if (!game!.s.started) news(game!.s.lifts.length ? 'Old Faithful already runs. Draw a trail down from the top of it to open.' : 'A bare mountain. Start with a lift from the village.');
};

const ACTS: Record<string, (a: string, b: string, el: HTMLElement) => void> = {
  shut, cancel, confirm: confirmPlan, closecard: closeCard, resume: () => { if (active && game!.s === store.games[store.last]) enter(); else visit(store.last); }, help: helpCard, menu,
  open: (a, b) => { const what = b ? `${a}:${b}` : a; open(what); const g = game!, at = a === 'lift' ? g.s.lifts.find((l) => l.id === +b)?.a : a === 'trail' && b ? g.s.trails.find((t) => t.id === +b)?.pts : null; if (at) paint.lookAt(a === 'trail' ? (at as Pt[])[Math.floor(at.length / 2)] : (at as Pt), paint.w <= 720 ? $('panel').offsetHeight : 0); },
  sound: () => { store.quiet = !store.quiet; save(); menu(); play('goal'); },
  mountain: (a) => { const d = $<HTMLDialogElement>('card'); if (d.open) d.close(); visit(a); },
  over: (a, _b, el) => { if (el.dataset.sure) visit(a, true); else { el.dataset.sure = '1'; el.textContent = 'Tap again to erase it'; } },
  restart: () => { $<HTMLDialogElement>('card').close(); visit(game!.s.mountain, true); },
  bailout: () => { const s = game!.s, need = 15000 - s.cash; s.loan += need; s.cash = 15000; s.red = 0; game!.bump(-0.35); closeCard(); hud(); },
  choose: (a) => { const e = event!; const said = e.choices[+a].run(game!); game!.value(); card(`<h2>${e.title}</h2><p>${said}</p><div class="choices"><button type="button" data-act="closecard"><b>Carry on</b></button></div>`); play('tap'); },
  perk: (a) => { game!.take(a); play('build'); closeCard(); if (game!.s.picks) perkCard(); if (panel) draw(); },
  type: (a) => { liftType = a; plan!.type = a; plan!.ok = !planProblem(); strip(); $('strip').querySelector<HTMLElement>(`[data-act="type:${a}"]`)?.focus(); },
  build: (a) => { paid(game!.build(a)); },
  borrow: () => { if (!game!.borrow(10000)) news('The bank will not lend any more yet. It lends more at higher levels.'); draw(); }, repay: () => { game!.borrow(-10000); draw(); },
  liftup: (a, b) => paid(game!.upgradeLift(game!.s.lifts.find((l) => l.id === +a)!, b)),
  hutup: (a) => paid(game!.upgradeHut(game!.s.huts.find((h) => h.id === +a)!)),
  widen: (a) => paid(game!.widen(game!.s.trails.find((t) => t.id === +a)!)),
  guns: (a) => paid(game!.addGuns(game!.s.trails.find((t) => t.id === +a)!)),
  care: (a, _b, el) => { game!.s.trails.find((t) => t.id === +a)!.care = (el as HTMLInputElement).checked; save(); refresh(); },
  toggle: (a, b) => { const g = game!, x = (a === 'lift' ? g.s.lifts : g.s.trails).find((o) => o.id === +b)!; x.open = !x.open; g.value(); paint.changed(); save(); draw(); },
  remove: (a, b, el) => { if (!el.dataset.sure) { el.dataset.sure = '1'; el.querySelector('span')!.textContent = 'Tap again to remove'; return; } game!.remove(a, +b); shut(); paint.changed(); save(); },
};
const paid = (ok: boolean) => { play(ok ? 'build' : 'no'); if (!ok) news('Not enough cash for that yet.'); else { game!.checkGoals(false); paint.changed(); save(); } draw(); };
document.addEventListener('click', (e) => {
  const el = (e.target as HTMLElement).closest<HTMLElement>('[data-act],[data-tool],[data-speed]');
  if (!el) return;
  if (el.dataset.speed) { setSpeed(+el.dataset.speed); return; }
  if (el.dataset.tool) { const t = el.dataset.tool; if (plan?.kind === t) stopPlan(); else if (panel === t) shut(); else open(t); return; }
  const [name, a = '', b = ''] = el.dataset.act!.split(':');
  ACTS[name]?.(a, b, el);
});
document.addEventListener('input', (e) => { const el = e.target as HTMLInputElement; if (el.id === 'ticket' && game) { game.s.ticket = +el.value; refresh(); } });
document.addEventListener('change', (e) => {
  const el = e.target as HTMLInputElement;
  if (el.id !== 'rename' || !game || !picked) return;
  const x = [...game.s.lifts, ...game.s.trails, ...game.s.huts].find((o) => o.id === picked!.id), name = el.value.trim();
  if (x && name) { x.name = name; save(); } else if (x) el.value = x.name;
});
$<HTMLDialogElement>('card').addEventListener('cancel', (e) => { if ($('card').querySelector('[data-act^="choose"], [data-act="bailout"]')) e.preventDefault(); else if (queue.length) setTimeout(() => queue.shift()?.(), 0); });

// ---- The bar along the top, and the clock

const put = (id: string, text: string) => { const el = $(id); if (el.innerHTML !== text) el.innerHTML = text; };
let sky = '';
const hud = () => {
  if (!game) return;
  const g = game, { s } = g, w = g.now;
  put('h-name', esc(g.m.name)); put('h-cash', short(s.cash)); $('h-cash').classList.toggle('red', s.cash < 0);
  put('h-people', s.onHill.toLocaleString()); put('h-rating', s.rating.toFixed(1));
  put('h-day', `${WEEKDAYS[s.day % 7]} <span class="wide">day ${s.day + 1} of ${DAYS}, season ${s.season}</span>`); put('h-time', s.phase === 'night' ? 'Night' : clock(s.hour));
  const now = s.weather.slice(0, 4).map((d, i) => `<span${i ? ' class="soon"' : ''}>${i ? `<small>${s.day + i < DAYS ? WEEKDAYS[(s.day + i) % 7] : 'New'}</small>` : ''}${icon(ICONS[skyOf(d)])}${warmth(d.temp)}${d.snow > 1 ? ` <em>${inches(d.snow)}″</em>` : ''}</span>`).join('');
  if (now !== sky) { sky = now; $('h-sky').innerHTML = now; $('h-sky').setAttribute('aria-label', `Weather: ${skyName[skyOf(w)]}, ${warmth(w.temp)}. Open the forecast`); }
  $('pick').hidden = !s.picks || !!plan;
  afford(); refresh();
};

let framed: Game | null = null;
let last = 0, slow = 0, owed = 0, wasNight = false;
const frame = (t: number) => {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, (t - last) / 1000 || 0); last = t;
  const box = $('game').getBoundingClientRect();
  const grown = paint.w !== box.width || paint.h !== box.height, under = $('tools').offsetHeight + (plan ? $('strip').offsetHeight : 0);
  paint.top = $('bar').offsetHeight;
  if (under > paint.bottom && plan && !plan.pts.length) { paint.bottom = under; const low = paint.screen([0, game!.land.baseY + 26])[1] - (box.height - under); if (low > 0) paint.move(0, -low); }
  const less = under < paint.bottom;
  paint.bottom = under; paint.resize(box.width, box.height);
  if (less) paint.move(0, 0);
  if (titleOpen && (grown || framed !== game)) { framed = game; paint.scene(box.width > 900 ? 480 : 0); }
  if (game) {
    const stopped = titleOpen || held || $<HTMLDialogElement>('card').open;
    if (!stopped && speed) { owed = Math.min(owed + dt * SPEEDS[speed], 0.8); while (owed >= 0.05) { game.step(0.05); owed -= 0.05; } }
    if (!stopped && queue.length) queue.shift()!();
    const go = 620 * dt; let mx = 0, my = 0;
    if (keys.has('arrowleft') || keys.has('a')) mx += go; if (keys.has('arrowright') || keys.has('d')) mx -= go; if (keys.has('arrowup') || keys.has('w')) my += go; if (keys.has('arrowdown') || keys.has('s')) my -= go;
    if (drawing && plan?.kind !== 'hut' && pointers.size === 1) { // drawing near an edge moves the view along
      const [px, py] = [...pointers.values()][0], m = 46, k = 300 * dt, floor = paint.h - $('tools').offsetHeight - $('strip').offsetHeight;
      if (px < m) mx += k; if (px > paint.w - m) mx -= k; if (py > floor - m) my -= k; if (py < paint.top + m) my += k;
      if (mx || my) { paint.move(mx, my); drawAt(px, py, false); }
    } else if (mx || my) paint.move(mx, my);
    const night = game.s.phase === 'night';
    if (night !== wasNight) { wasNight = night; paint.changed(); }
    paint.frame(t / 1000, plan, picked);
    if ((slow += dt) > 0.25) { slow = 0; if (!titleOpen) hud(); }
  }
};

export const boot = () => {
  const saved = store.games[store.last];
  let first: Game;
  try { first = saved ? new Game(saved) : Game.fresh(MOUNTAINS[0]); } catch { delete store.games[store.last]; first = Game.fresh(MOUNTAINS[0]); }
  begin(first);
  paint = new Painter($<HTMLCanvasElement>('hill'), first);
  listen($<HTMLCanvasElement>('hill'));
  menu();
  setSpeed(1);
  window.addEventListener('pagehide', () => { if (!titleOpen) save(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden && !titleOpen) save(); });
  requestAnimationFrame(frame);
};
