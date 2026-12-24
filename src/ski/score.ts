// The conditions index: 0 to 100 for one mountain on one day. No browser code in here.

/** Hourly weather in local time. Metric, as Open-Meteo sends it. */
export interface Hourly {
  time: string[];
  temperature_2m: (number | null)[];
  apparent_temperature: (number | null)[];
  rain: (number | null)[];
  snowfall: (number | null)[];
  snow_depth: (number | null)[];
  wind_gusts_10m: (number | null)[];
}

/** What the mountain itself reported, where known. */
export interface Report {
  /** Share of runs open, 0 to 1. */
  trails?: number | null;
  /** Inches, snowmaking included. */
  depth?: number | null;
  /** Inches that fell, by date. */
  snow?: Record<string, number> | null;
  /** The day it was read. */
  day?: string;
}

export interface Conditions {
  index: number;
  newSnow: number;
  base: number | null;
  surface: string;
  feels: number;
  gusts: number;
  rain: number;
}

export const WEIGHTS = { trails: 30, newSnow: 25, base: 15, surface: 15, weather: 15 };

const clamp = (n: number) => Math.min(1, Math.max(0, n));
const known = (list: (number | null)[]) => list.filter((n): n is number => n !== null && n !== undefined);
const sum = (list: (number | null)[]) => known(list).reduce((a, b) => a + b, 0);
const mean = (list: number[]) => list.reduce((a, b) => a + b, 0) / list.length;
const inches = (cm: number) => cm / 2.54;
const fahrenheit = (c: number) => c * 1.8 + 32;
const mph = (kmh: number) => kmh / 1.609344;

/** Score a day written as YYYY-MM-DD. A report beats the weather model. Null when the forecast does not cover the day. */
export function conditions(h: Hourly, day: string, report: Report = {}): Conditions | null {
  const trails = report.trails ?? null;
  const at = (hour: number) => h.time.indexOf(`${day}T${String(hour).padStart(2, '0')}:00`);
  const open = at(9), noon = at(12), close = at(16);
  if (open < 0 || noon < 0 || close < 0) return null;
  const skiing = <T>(list: T[]) => list.slice(open, close + 1);
  const temps = known(skiing(h.temperature_2m)), feelsLike = known(skiing(h.apparent_temperature)), wind = known(skiing(h.wind_gusts_10m));
  if (!temps.length || !feelsLike.length || !wind.length) return null;

  // Three days of snow up to midday: as reported for days gone by, from the model for the rest.
  let newSnow = 0;
  const start = Math.max(0, noon - 71);
  for (const date of new Set(h.time.slice(start, noon + 1).map((t) => t.slice(0, 10)))) {
    const hours = h.snowfall.filter((_, i) => i >= start && i <= noon && h.time[i].startsWith(date));
    const model = inches(sum(hours)), told = report.snow?.[date];
    const share = told === undefined ? model : told * (hours.length / 24);
    newSnow += date === report.day ? Math.max(model, share) : share; // today's report was written before the day was over
  }
  const depth = h.snow_depth[open];
  const base = report.depth ?? (depth === null || depth === undefined ? null : inches(depth * 100));
  const feels = fahrenheit(mean(feelsLike)), gusts = mph(Math.max(...wind)), rain = sum(skiing(h.rain));

  // Surface: a thaw or rain in the last two days, unless enough snow has fallen on top since.
  let thaw = -1;
  const from = Math.max(0, close - 47);
  for (let i = from; i <= close; i++) if ((h.temperature_2m[i] ?? -99) > 3 || (h.rain[i] ?? 0) >= 0.3) thaw = i;
  let surfaceScore = 1, surface = 'Cold, no recent thaw';
  if (thaw >= 0) {
    const since = inches(sum(h.snowfall.slice(thaw + 1, close + 1)));
    const soft = mean(temps) > 0.5;
    const bare = soft ? 0.5 : 0.15;
    surfaceScore = bare + (1 - bare) * clamp(since / 6);
    surface = since >= 4 ? 'New snow over an old crust' : soft ? 'Soft or slushy' : 'Thawed and refrozen, likely icy';
  }

  const weather = clamp(1 - Math.max(0, 10 - feels) * 0.025 - Math.max(0, gusts - 25) * 0.025 - (rain > 0.5 ? 0.6 : 0));

  const parts: [number, number][] = [
    [WEIGHTS.newSnow, clamp(newSnow / 10) ** 0.7],
    [WEIGHTS.surface, surfaceScore],
    [WEIGHTS.weather, weather],
  ];
  if (base !== null) parts.push([WEIGHTS.base, clamp(base / 30) ** 0.7]);
  if (trails !== null) parts.push([WEIGHTS.trails, trails]);
  // Anything unknown is left out and the rest is scaled up to fill 100.
  let index = (100 * parts.reduce((a, [w, s]) => a + w * s, 0)) / parts.reduce((a, [w]) => a + w, 0);

  // Some things ruin a day however good the rest is.
  if (rain >= 2) index = Math.min(index, 35);
  if (gusts >= 55) index = Math.min(index, 45);
  if (trails === 0) index = Math.min(index, 5);

  return { index: Math.round(index), newSnow, base, surface, feels, gusts, rain };
}

export const rating = (index: number) =>
  index >= 80 ? 'Excellent' : index >= 65 ? 'Good' : index >= 50 ? 'Fair' : index >= 35 ? 'Poor' : 'Bad';

/** The rating a drive has to earn. Every extra day of skiing spreads the driving further, so it needs less,
 *  but a stay has to be at least fair (50) or a long enough one would make bad snow look worth it. */
export const needed = (minutes: number, days = 1) => Math.max(days > 1 ? 50 : 0, Math.min(95, Math.round(35 + ((minutes / 60) * 8) / days)));

export type Verdict = 'Worth it' | 'Close call' | 'Skip it';
export const verdict = (index: number, need: number): Verdict => (index >= need ? 'Worth it' : index >= need - 8 ? 'Close call' : 'Skip it');
