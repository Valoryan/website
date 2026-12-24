// Where the numbers come from. Everything goes straight from the browser, with no keys.
import { resorts } from './resorts';
import type { Hourly } from './score';

export interface Place { name: string; lat: number; lon: number; }
export interface Drive { minutes: number; miles: number; estimated: boolean; }

export const NYC: Place = { name: 'New York, New York', lat: 40.7484, lon: -73.9857 };

const getJson = async (url: string) => {
  const response = await fetch(url, { signal: AbortSignal.timeout(15000) });
  if (!response.ok) throw new Error(response.status === 429 ? 'limit' : `${new URL(url).host} answered ${response.status}`);
  return response.json();
};

export async function weather(): Promise<Record<string, Hourly>> {
  const query = new URLSearchParams({
    latitude: resorts.map((r) => r.lat).join(),
    longitude: resorts.map((r) => r.lon).join(),
    elevation: resorts.map((r) => r.elevation).join(),
    hourly: 'temperature_2m,apparent_temperature,rain,snowfall,snow_depth,wind_gusts_10m',
    past_days: '3',
    forecast_days: '7',
    timezone: 'America/New_York',
  });
  const list = await getJson(`https://api.open-meteo.com/v1/forecast?${query}`);
  return Object.fromEntries(resorts.map((r, i) => [r.id, list[i].hourly]));
}

const STATES: Record<string, string> = {
  NY: 'New York', NJ: 'New Jersey', CT: 'Connecticut', PA: 'Pennsylvania', MA: 'Massachusetts', VT: 'Vermont',
  NH: 'New Hampshire', ME: 'Maine', RI: 'Rhode Island', DE: 'Delaware', MD: 'Maryland', DC: 'District of Columbia', VA: 'Virginia',
};

/** Find a town, neighborhood or ZIP code. Prefers the state that was typed, then the Northeast. */
export async function findPlace(text: string): Promise<Place | null> {
  let [name, state = ''] = text.split(',').map((s) => s.trim());
  const tail = name.match(/^(.+?)\s+([A-Za-z]{2})$/);
  if (!state && tail && STATES[tail[2].toUpperCase()]) [, name, state] = tail;
  state = state.replace(/\s*\d{5}$/, '');
  const want = (STATES[state.toUpperCase()] ?? state).toLowerCase();
  const query = new URLSearchParams({ name, count: '20', language: 'en', countryCode: 'US' });
  const found: any[] = (await getJson(`https://geocoding-api.open-meteo.com/v1/search?${query}`)).results ?? [];
  const northeast = Object.values(STATES);
  const best = want ? found.find((f) => f.admin1?.toLowerCase() === want) : found.find((f) => northeast.includes(f.admin1)) ?? found[0];
  return best ? { name: [best.name, best.admin1].filter(Boolean).join(', '), lat: best.latitude, lon: best.longitude } : null;
}

/** Straight-line miles, stretched to look like roads. Only used when the router is down. */
function guess(from: Place, to: { lat: number; lon: number }): Drive {
  const rad = Math.PI / 180;
  const a = Math.sin(((to.lat - from.lat) * rad) / 2) ** 2 + Math.cos(from.lat * rad) * Math.cos(to.lat * rad) * Math.sin(((to.lon - from.lon) * rad) / 2) ** 2;
  const miles = 2 * 3959 * Math.asin(Math.sqrt(a)) * 1.25;
  return { minutes: (miles / 55) * 60, miles, estimated: true };
}

// OSRM drives interstates at about 51 mph, which makes long trips 10 to 25% slower than published times.
const BRISK = 0.85;

export async function drives(from: Place): Promise<Record<string, Drive>> {
  try {
    const points = [from, ...resorts].map((p) => `${p.lon.toFixed(4)},${p.lat.toFixed(4)}`).join(';');
    const to = resorts.map((_, i) => i + 1).join(';');
    const table = await getJson(`https://router.project-osrm.org/table/v1/driving/${points}?sources=0&destinations=${to}&annotations=duration,distance`);
    return Object.fromEntries(resorts.map((r, i) => {
      const seconds = table.durations[0][i], meters = table.distances[0][i];
      return [r.id, seconds === null ? guess(from, r) : { minutes: (seconds / 60) * BRISK, miles: meters / 1609.344, estimated: false }];
    }));
  } catch {
    return Object.fromEntries(resorts.map((r) => [r.id, guess(from, r)]));
  }
}
