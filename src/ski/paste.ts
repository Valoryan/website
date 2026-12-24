// Reads trail counts out of an answer pasted from SkiGPT. The page never talks to SkiGPT itself:
// OnTheSnow's terms allow a person to ask, not a script.

/** No numbers in here, so pasting the question back by mistake fills in nothing. */
export const QUESTION = 'For Hunter, Belleayre, Mount Snow, Okemo and Stowe: how many runs are open, out of how many in total, and on what date was each snow report last updated? Answer with one line per mountain, written as name: open of total, date.';

const NAMES: Record<string, RegExp> = {
  hunter: /\bhunter\b/gi,
  belleayre: /\bbell?e?ayre\b/gi,
  mountsnow: /\b(?:mount|mt\.?)\s*snow\b/gi,
  okemo: /\bokemo\b/gi,
  stowe: /\bstowe\b/gi,
};
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const DAY = 864e5;

export interface Found { share: number; date: string | null; }

/** Every one of these mountains has more than 60 runs and fewer than 25 lifts, so a small total is a lift count or a date like 12/24. */
const LEAST = 32;

function share(text: string): number | null {
  const pairs = [...text.matchAll(/(\d+)\s*(?:of|out of|\/)\s*(?:the\s+|its\s+)?(\d+)(?![\d/])(\s*(?:\w+\s+)?(?:lifts?|km|acres|miles))?/gi)]
    .filter((m) => !m[3] && Number(m[2]) >= LEAST && Number(m[1]) <= Number(m[2]))
    // "Lifts: 5 of 12" says so before the numbers instead of after.
    .filter((m) => !/\b(?:lifts?|km|acres|miles)(?: (?:open|running))?\W*$/i.test(text.slice(0, m.index)));
  const best = pairs.find((m) => /^\s*(?:\w+\s+)?(?:runs?|trails?)/i.test(text.slice(m.index + m[0].length)))
    ?? pairs.find((m) => /(?:runs?|trails?)[^.\d]*$/i.test(text.slice(0, m.index))) ?? pairs.find((m) => !m[0].includes('/')) ?? pairs[0];
  if (best) return Number(best[1]) / Number(best[2]);
  const row = text.match(/\|\s*(\d+)\s*\|\s*(\d+)\s*\|/); // a table: | Hunter | 11 | 68 |
  if (row && Number(row[2]) >= LEAST && Number(row[1]) <= Number(row[2])) return Number(row[1]) / Number(row[2]);
  const percent = text.match(/(\d+(?:\.\d+)?)\s*%/);
  return percent && Number(percent[1]) <= 100 ? Number(percent[1]) / 100 : null;
}

function date(text: string, today: string): string | null {
  const now = Date.parse(today);
  const iso = (t: number) => new Date(t).toISOString().slice(0, 10);
  const full = text.match(/\b20\d\d-\d\d-\d\d\b/);
  if (full && !Number.isNaN(Date.parse(full[0]))) return full[0];
  let month = -1, day = 0;
  const words = text.match(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+(\d{1,2})\b/i);
  // 12/24 is a date only if it is not the trail count, which comes first.
  const slashes = [...text.matchAll(/\b(1[0-2]|0?[1-9])\/(3[01]|[12]\d|0?[1-9])(?:\/(?:20)?\d\d)?\b/g)].at(-1);
  if (words) [month, day] = [MONTHS.indexOf(words[1].toLowerCase()), Number(words[2])];
  else if (/\byesterday\b/i.test(text)) return iso(now - DAY);
  else if (/\btoday\b/i.test(text)) return today;
  else if (slashes && /\d+\s*(?:of|out of|\/|\|)\s*\d+|%/.test(text.slice(0, slashes.index))) [month, day] = [Number(slashes[1]) - 1, Number(slashes[2])];
  if (month < 0) return null;
  // No year is given, so take the latest one that is not in the future.
  const year = Number(today.slice(0, 4)), then = Date.UTC(year, month, day);
  return iso(then > now ? Date.UTC(year - 1, month, day) : then);
}

/** What the answer says about each mountain. `today` is YYYY-MM-DD at the mountains. */
export function readAnswer(answer: string, today: string): Record<string, Found> {
  const text = answer.replace(/[*_`]/g, '');
  const named = Object.entries(NAMES).flatMap(([id, name]) => [...text.matchAll(name)].map((m) => ({ id, at: m.index, end: m.index + m[0].length }))).sort((a, b) => a.at - b.at);
  const found: Record<string, Found> = {};
  named.forEach(({ id, end }, i) => {
    if (found[id]) return;
    // A mountain's part runs until a different mountain is named.
    const part = text.slice(end, named.slice(i + 1).find((n) => n.id !== id)?.at);
    const open = share(part);
    if (open !== null) found[id] = { share: open, date: date(part, today) };
  });
  return found;
}
