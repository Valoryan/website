// Reads trail counts out of an answer pasted from SkiGPT. The page never talks to SkiGPT itself:
// OnTheSnow's terms allow a person to ask, not a script.

/** No numbers in here, so pasting the question back by mistake fills in nothing. */
export const QUESTION = 'For Hunter, Belleayre, Mount Snow, Okemo and Stowe, from each latest snow report: how many runs are open out of the total, what is the mid-mountain snow depth in inches, what is the surface, and what date was the report updated? Answer in plain text with one line per mountain, written as name: open of total runs, depth in inches, surface, date.';

const NAMES: Record<string, RegExp> = {
  hunter: /\bhunter\b/gi,
  belleayre: /\bbell?e?ayre\b/gi,
  mountsnow: /\b(?:mount|mt\.?)\s*snow\b/gi,
  okemo: /\bokemo\b/gi,
  stowe: /\bstowe\b/gi,
};
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const DAY = 864e5;

/** `share` is runs open, 0 to 1. `depth` is inches of snow, snowmaking included. */
export interface Found { share: number | null; depth: number | null; surface: string | null; date: string | null; }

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
    if (inches <= 300) (/\bmid/i.test(before) || (/^\W*(?:at\s+)?mid/i.test(after)) ? mid : other).push(inches);
  }
  const use = mid.length ? mid.slice(0, 1) : other;
  return use.length ? (Math.min(...use) + Math.max(...use)) / 2 : null;
}

const SURFACES = /\b(?:variable conditions|machine groomed|packed powder|hard ?pack(?:ed)?|loose granular|frozen granular|wet granular|wet packed snow|wet snow|spring conditions|corn snow|machine[- ]made snow|man-?made snow|powder|icy)\b/i;

function readPart(part: string, today: string): Found | null {
  // SkiGPT's report cards go on to past snowfall and a forecast. Those numbers and "Today"s are not about the report.
  part = part.split(/\b(?:recent snowfall|(?:\d+|three)[- ]day forecast)\b/i)[0];
  const depth = findDepth(part), surface = part.match(SURFACES)?.[0].toLowerCase().replace(/^./, (c) => c.toUpperCase()) ?? null;
  const [date, rest] = takeDate(NOISE.reduce((t, noise) => t.replace(noise, ' ; '), part).replace(/^[\s;]+/, ''), today);
  const open = share(rest.replace(/^[\s;]+/, ''));
  return open === null && depth === null ? null : { share: open, depth, surface, date };
}

/** What the answer says about each mountain. `today` is YYYY-MM-DD at the mountains. */
export function readAnswer(answer: string, today: string): Record<string, Found> {
  const text = answer.replace(/[*_`]/g, '').replace(/\u00a0/g, ' ');
  const found: Record<string, Found> = {};
  // The first mention wins, and later ones only fill in what it left out.
  const add = (id: string, part: string) => {
    const read = readPart(part, today), had = found[id];
    if (!read) return;
    found[id] = had ? { share: had.share ?? read.share, depth: had.depth ?? read.depth, surface: had.surface ?? read.surface, date: had.date ?? read.date } : read;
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
