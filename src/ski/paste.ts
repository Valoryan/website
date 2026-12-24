// Reads trail counts out of an answer pasted from SkiGPT. The page never talks to SkiGPT itself:
// OnTheSnow's terms allow a person to ask, not a script.

/** What to ask SkiGPT. No numbers in here, so pasting the question back by mistake fills in nothing. */
export const question = (names: string[]) => `Give me the latest snow report for each of these ski resorts: ${names.join('; ')}. Look up each one separately. If the latest report for one is unavailable, do your best: use the most recent one you can find and give its date. Write "not reported" for anything you can’t find, rather than estimating. Answer in plain text, not cards or tables. For each one, put its name on its own line, then these lines, with inches for snow:
Lifts open: open/total
Runs open: open/total
Base depth: inches
Mid depth: inches
Summit depth: inches
Percent of average depth: percent
Surface: conditions
Report updated: date
Recent snowfall: each of the last five days by name, with inches
Three day forecast: each day by name, with sky, high/low in F, wind in mph, and inches of snow`;

const NAMES: Record<string, RegExp> = {
  hunter: /\bhunter\b/gi,
  belleayre: /\bbell?e?ayre\b/gi,
  mountsnow: /\b(?:mount|mt\.?)\s*snow\b/gi,
  okemo: /\bokemo\b/gi,
  stowe: /\bstowe\b/gi,
  stratton: /\bstratton\b/gi,
  killington: /\bkillington\b/gi,
  sugarbush: /\bsugar\s?bush\b/gi,
  gore: /\bgore\b/gi,
  whiteface: /\bwhite\s?face\b/gi,
  magic: /\bmagic\b(?!\s+carpet)/gi,
  berkshire: /\bberkshire\s+east\b/gi,
  catamount: /\bcatamount\b/gi,
};
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const DAY = 864e5;

export interface Forecast { sky: string; high: number | null; low: number | null; wind: number | null; snow: number | null; }
/** `share` is runs open, 0 to 1. `depth` is inches of snow, snowmaking included. `snow` and `forecast` are by date. */
export interface Found {
  share: number | null; depth: number | null; date: string | null; surface: string | null;
  lifts: [number, number] | null; average: number | null; snow: Record<string, number> | null; forecast: Record<string, Forecast> | null;
}

/** Every one of these mountains has more than 60 runs and fewer than 25 lifts, so a small total is not a run count. */
const LEAST = 32;

// Numbers that are never runs: lifts, depths, temperatures, distances, clock times, list numbering.
const NOISE = [
  /^\s*\d+[.)]\s+/gm,
  /\d+\s*(?:of|out of|\/)\s*\d+\s*(?:\w+\s+)?(?:chair)?lifts?\b/gi,
  /\b(?:chair)?lifts?(?:\s+(?:open|running|operating))?\s*[:\-–]?\s*\d+(?:\s*(?:of|out of|\/)\s*\d+)?/gi,
  /\d+\s*(?:chair)?lifts?\b/gi,
  /\d{1,2}:\d\d(?:\s*[ap]\.?m\b\.?)?/gi,
  /(?:\d+(?:\.\d+)?\s*(?:[-–]|to)\s*)?\d+(?:\.\d+)?\s*(?:["”″°]|(?:in|inch|inches|cm|ft|feet|mph|km|miles?|acres?|hours?|hrs?|minutes?|mins?|[ap]m)\b)/gi,
];

const MONTH = '(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\\.?';
const DATES: [RegExp, (m: RegExpMatchArray) => [number, number, string?]][] = [
  [/\b(20\d\d)-(\d\d)-(\d\d)\b/i, (m) => [Number(m[2]) - 1, Number(m[3]), m[1]]],
  [new RegExp(`\\b${MONTH}\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b(?:,?\\s+(20\\d\\d)\\b)?`, 'i'), (m) => [MONTHS.indexOf(m[1].toLowerCase()), Number(m[2]), m[3]]],
  [new RegExp(`\\b(3[01]|[12]\\d|0?[1-9])(?:st|nd|rd|th)? ${MONTH}(?![a-z])(?:,? (20\\d\\d)\\b)?`, 'i'), (m) => [MONTHS.indexOf(m[2].toLowerCase()), Number(m[1]), m[3]]],
  [/(?<![\d/])(1[0-2]|0?[1-9])\/(3[01]|[12]\d|0?[1-9])(?:\/((?:20)?\d\d))?(?![\d/])/, (m) => [Number(m[1]) - 1, Number(m[2]), m[3] && (m[3].length === 2 ? `20${m[3]}` : m[3])]],
];

/** Take the date out of the text, so its numbers can't be mistaken for runs. */
function takeDate(text: string, today: string): [string | null, string] {
  const now = Date.parse(today), iso = (t: number) => new Date(t).toISOString().slice(0, 10);
  let date: string | null = null;
  for (const [pattern, read] of DATES) {
    for (let m = text.match(pattern); m; m = text.match(pattern)) {
      const [month, day, year] = read(m);
      // With no year, take the latest one that is not in the future.
      const then = Date.UTC(Number(year ?? today.slice(0, 4)), month, day);
      date ??= iso(!year && then > now ? Date.UTC(Number(today.slice(0, 4)) - 1, month, day) : then);
      text = text.replace(m[0], ' ; ');
    }
  }
  date ??= /\byesterday\b/i.test(text) ? iso(now - DAY) : /\btoday\b/i.test(text) ? today : null;
  return [date, text];
}

function share(text: string): number | null {
  const of = (open: number, total: number) => (total >= LEAST && open <= total ? open / total : null);
  const pairs = [...text.matchAll(/(\d+)\s*(?:of|out of|\/)\s*(?:the\s+|its\s+)?(\d+)/gi)].map((m) => of(Number(m[1]), Number(m[2]))).filter((n) => n !== null);
  if (pairs.length) return pairs[0];
  if (/(\d+)\s*(?:of|out of)\s*(?:the\s+|its\s+)?\d+/i.test(text)) return null; // like "60 of 50"

  const percents = [...text.matchAll(/(\d+(?:\.\d+)?)\s*%(?!\s*(?:chance|of\s+(?:the\s+)?(?:avg|average|normal)))/gi)].map((m) => Number(m[1])).filter((n) => n <= 100);
  text = text.replace(/\d+(?:\.\d+)?\s*%/g, ' ');
  const shut = text.match(/(\d+)\s*(?:runs?\s+|trails?\s+)?closed/i);
  if (shut) text = text.replace(shut[0], ' ');
  // Two numbers left, in any wording or as table cells, are open and total. More than two would be a guess.
  const numbers = [...text.matchAll(/\d+/g)].map((m) => Number(m[0]));
  if (numbers.length === 2) { const both = of(Math.min(...numbers), Math.max(...numbers)); if (both !== null) return both; }
  // Three, in the order the question asks for them: open, total, depth.
  if (numbers.length === 3) { const both = of(numbers[0], numbers[1]); if (both !== null) return both; }
  if (numbers.length === 1 && shut) { const both = of(numbers[0], numbers[0] + Number(shut[1])); if (both !== null) return both; }
  if (percents.length === 1) return percents[0] / 100;
  if (/\b(?:no|none|zero|0)\s+(?:of\s+(?:the|its)\s+)?(?:runs\s+|trails\s+)?(?:are\s+)?open\b/i.test(text)) return 0;
  if (/^\W*(?:(?:mountain|resort)\b\W*)?(?:is\s+)?(?:temporarily\s+|currently\s+)?closed\b/i.test(text)) return 0;
  return null;
}

/** Mid-mountain depth if it is given, otherwise the middle of whatever depths are. New snow is not depth. */
function findDepth(text: string): number | null {
  const mid: number[] = [], other: number[] = [];
  for (const m of text.matchAll(/(\d+(?:\.\d+)?)(?:\s*(?:[-–]|to)\s*(\d+(?:\.\d+)?))?\s*-?\s*(["”″]|(?:in|inch|inches|cm)\b)/gi)) {
    const before = text.slice(Math.max(0, m.index - 30), m.index).split(/[\d,;.·|]/).at(-1)!;
    const after = text.slice(m.index + m[0].length).split(/[\d,;.·|\n]/)[0].slice(0, 30);
    if (/\b(?:new|fresh|fell|fallen|snowfall|past|last|forecast|expected)\b/i.test(before + ' ' + after)) continue;
    const inches = ((Number(m[1]) + Number(m[2] ?? m[1])) / 2) / (/cm/i.test(m[3]) ? 2.54 : 1);
    // The nearest label counts: in "Mid depth: not reported, summit 24 in" that is the summit.
    const label = [...before.matchAll(/\b(?:base|mid|summit|upper|lower|top)/gi)].at(-1)?.[0].toLowerCase();
    const isMid = label === 'mid' || (!label && /^\W*(?:at\s+)?mid/i.test(after));
    if (inches <= 300) (isMid ? mid : other).push(inches);
  }
  const use = mid.length ? mid.slice(0, 1) : other;
  return use.length ? (Math.min(...use) + Math.max(...use)) / 2 : null;
}

const SURFACES = /\b(?:variable conditions|machine groomed|packed powder|hard ?pack(?:ed)?|loose granular|frozen granular|wet granular|wet packed snow|wet snow|spring conditions|corn snow|machine[- ]made snow|man-?made snow|powder|icy)\b/i;

const WEEK = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const DAY_NAME = new RegExp(`\\b(today|tonight|tomorrow|yesterday|${WEEK.join('|')}|(?:sun|mon|tues?|wed|thu(?:rs?)?|fri|sat)(?=\\.?[\\s:(–-]*\\d)|${MONTH}\\s+\\d{1,2})\\b`, 'gi');

/** Split "Today 0 in, Wednesday 2 in" into a date and the words after it. Weekdays look back for snowfall, ahead for a forecast. */
function byDay(text: string, today: string, ahead: boolean): [string, string][] {
  const now = Date.parse(today), names = [...text.matchAll(DAY_NAME)], out: [string, string][] = [];
  names.forEach((m, i) => {
    const name = m[1].toLowerCase(), weekday = WEEK.findIndex((d) => d.startsWith(name.slice(0, 3)));
    let then = now;
    if (name === 'tonight') return;
    if (name === 'tomorrow') then += DAY;
    else if (name === 'yesterday') then -= DAY;
    else if (name !== 'today' && weekday >= 0 && !/\d/.test(name)) {
      const gap = (weekday - new Date(now).getUTCDay() + 7) % 7;
      then += DAY * (ahead ? gap : gap && gap - 7);
    } else if (name !== 'today') {
      const read = takeDate(m[0], ahead ? new Date(now + 30 * DAY).toISOString().slice(0, 10) : today)[0];
      if (!read) return;
      then = Date.parse(read);
    }
    const date = new Date(then).toISOString().slice(0, 10);
    // "Wednesday, Dec 23" names one day twice. The words follow the second name.
    const words = text.slice(m.index + m[0].length, names[i + 1]?.index);
    if (/[a-z\d]/i.test(words) && !out.some(([d]) => d === date)) out.push([date, words]);
  });
  return out;
}

function readSnow(text: string, today: string) {
  const days = byDay(text, today, false).flatMap(([date, words]): [string, number][] => {
    const m = words.match(/(\d+(?:\.\d+)?)(?:\s*[-–]\s*(\d+(?:\.\d+)?))?\s*(cm\b)?/i);
    const inches = m && (Number(m[1]) + Number(m[2] ?? m[1])) / 2 / (m[3] ? 2.54 : 1);
    return inches !== null && inches < 80 && date <= today ? [[date, inches]] : [];
  });
  return days.length ? Object.fromEntries(days) : null;
}

function readForecast(text: string, today: string) {
  const days = byDay(text, today, true).flatMap(([date, words]): [string, Forecast][] => {
    const temps = words.match(/(-?\d+)\s*°?\s*F?\s*\/\s*(-?\d+)/i), wind = words.match(/(\d+)\s*mph/i);
    const snow = words.match(/(\d+(?:\.\d+)?)(?:\s*[-–]\s*(\d+(?:\.\d+)?))?\s*(?:["”″]|in\b|inch)/i);
    if (!temps && !wind && !snow) return [];
    const sky = words.match(/^[^a-z\d]*([a-z][a-z -]*[a-z])/i)?.[1].trim() ?? '';
    return [[date, {
      sky: sky.length <= 40 && !/^(?:high|low|wind)/i.test(sky) ? sky : '',
      high: temps && Number(temps[1]), low: temps && Number(temps[2]), wind: wind && Number(wind[1]),
      snow: snow && (Number(snow[1]) + Number(snow[2] ?? snow[1])) / 2,
    }]];
  });
  return days.length ? Object.fromEntries(days) : null;
}

const RECENT = /\brecent snowfall\b/i, AHEAD = /\b(?:\d+|three)[- ]day forecast\b|\bforecast\s*[:\n]/i;

function readPart(all: string, today: string): Found | null {
  // The report comes first, then past snowfall, then a forecast. The numbers and "Today"s in those are not about the report.
  const cut = (text: string, at: RegExp) => { const i = text.search(at); return i < 0 ? [text, ''] : [text.slice(0, i), text.slice(i).replace(at, ' ')]; };
  const [before, ahead] = cut(all, AHEAD);
  const [part, recent] = cut(before, RECENT);
  const depth = findDepth(part), surface = part.match(SURFACES)?.[0].toLowerCase().replace(/^./, (c) => c.toUpperCase()) ?? null;
  const [date, rest] = takeDate(NOISE.reduce((t, noise) => t.replace(noise, ' ; '), part).replace(/^[\s;]+/, ''), today);
  const open = share(rest.replace(/^[\s;]+/, '').replace(/\b(?:percent|%) of (?:avg|average|normal)(?: depth)?[\s:–—-]*\d+\s*%?/gi, ' '));
  const labeled = all.match(/\bupdated?\b[^\n]*/i);
  const lift = part.match(/\blifts?\b(?:(?!\b(?:runs?|trails?)\b)[^\d\n]){0,20}\n*\s*(\d+)\s*(?:of|out of|\/)\s*(\d+)/i) ?? part.match(/(\d+)\s*(?:of|out of|\/)\s*(\d+)\s*(?:\w+\s+)?(?:chair)?lifts?\b/i);
  const average = part.match(/(\d+)\s*%\s*of\s*(?:the\s+)?(?:avg|average|normal)/i) ?? part.match(/(?:percent|%) of (?:avg|average|normal)(?: depth)?[\s:–—-]*(\d+)/i);
  const found: Found = {
    share: open, depth, surface, date: (labeled && takeDate(labeled[0], today)[0]) ?? date,
    lifts: lift && Number(lift[1]) <= Number(lift[2]) ? [Number(lift[1]), Number(lift[2])] : null,
    average: average && Number(average[1]), snow: readSnow(recent, today), forecast: readForecast(ahead, today),
  };
  return open === null && depth === null && !found.lifts && !found.snow ? null : found;
}

/** Whether an answer names a mountain at all, even to say it has no report. */
export const mentions = (answer: string, id: string) => answer.search(NAMES[id]) >= 0;

/** What the answer says about each mountain. `today` is YYYY-MM-DD at the mountains. */
export function readAnswer(answer: string, today: string): Record<string, Found> {
  const text = answer.replace(/[*_`]/g, '').replace(/\u00a0/g, ' ');
  const found: Record<string, Found> = {};
  // The first mention wins, and later ones only fill in what it left out.
  const add = (id: string, part: string) => {
    const read = readPart(part, today);
    if (read) found[id] = Object.fromEntries(Object.entries(read).map(([key, value]) => [key, found[id]?.[key as keyof Found] ?? value])) as unknown as Found;
  };

  // A line about one mountain is the safest thing to read, whichever side of the name the numbers are on.
  for (const line of text.split('\n')) {
    const ids = Object.keys(NAMES).filter((id) => line.search(NAMES[id]) >= 0);
    if (ids.length === 1) add(ids[0], line.replace(NAMES[ids[0]], ' '));
  }
  // Otherwise a mountain's part runs from its name until a different one is named.
  const named = Object.entries(NAMES).flatMap(([id, name]) => [...text.matchAll(name)].map((m) => ({ id, at: m.index, end: m.index + m[0].length }))).sort((a, b) => a.at - b.at);
  named.forEach(({ id, end }, i) => add(id, text.slice(end, named.slice(i + 1).find((n) => n.id !== id)?.at)));
  return found;
}
