// Rates a stay of one or more days: the average of the days you can ski, against a drive spread over those days.
import { needed } from './score';

export interface TripDay { date: string; index: number | null; state: 'ski' | 'blocked' | 'used up'; }
export interface Trip {
  days: TripDay[];
  /** Days the pass lets you ski, including any past the end of the forecast. */
  ski: number;
  /** Average rating, or null if there is no day to rate. */
  index: number | null;
  need: number;
  /** The forecast reaches less than half of the days you would ski. */
  early: boolean;
}

export const addDays = (date: string, n: number) => new Date(Date.parse(`${date}T12:00Z`) + n * 864e5).toISOString().slice(0, 10);
const mean = (list: number[]) => (list.length ? Math.round(list.reduce((a, b) => a + b, 0) / list.length) : null);

export function planTrip(start: string, stay: number, minutes: number, index: (date: string) => number | null, blocked: (date: string) => boolean = () => false, limit = Infinity): Trip {
  let ski = 0;
  const days = Array.from({ length: stay }, (_, i): TripDay => {
    const date = addDays(start, i);
    const state = blocked(date) ? 'blocked' : ski >= limit ? 'used up' : 'ski';
    if (state === 'ski') ski++;
    return { date, index: index(date), state };
  });
  const rated = days.filter((d) => d.state === 'ski').map((d) => d.index).filter((n) => n !== null);
  return { days, ski, index: mean(rated), need: needed(minutes, ski || stay), early: rated.length > 0 && rated.length * 2 < ski };
}
