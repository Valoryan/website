// Which season passes work at which mountains in 2026/27, and when they are blocked.
// Gathered from web search on 2026-12-24, because the pass sites could not be opened from where this was built. Redo it every fall.
type Range = [from: string, to: string];
export interface Pass {
  id: string; name: string; family: string;
  /** Mountain id, then what the pass gives you there. */
  days: Record<string, string>;
  blocked: Range[];
  /** Where the blocked dates apply, if not everywhere on the pass. */
  only?: string[];
  /** The dates are a good guess, not something the pass says. */
  guess?: true;
  note: string; site: string;
}

const EPIC = 'https://www.epicpass.com/', IKON = 'https://www.ikonpass.com/en/help/blackout-dates/what-are-the-ikon-base-pass-blackout-dates', SKI3 = 'https://www.belleayre.com/seasonpasses/';
const all = (ids: string[], what: string) => Object.fromEntries(ids.map((id) => [id, what]));
const vail = ['hunter', 'mountsnow', 'okemo', 'stowe'], state = ['belleayre', 'gore', 'whiteface'];
const thanksgiving: Range = ['2026-11-27', '2026-11-28'], christmas: Range = ['2026-12-26', '2026-12-31'], presidents: Range = ['2027-02-13', '2027-02-14'];

export const passes: Pass[] = [
  { id: 'epic', name: 'Epic Pass', family: 'Epic', days: all(vail, 'Unlimited'), blocked: [], note: 'No blocked dates.', site: EPIC },
  { id: 'epic-local', name: 'Epic Local Pass', family: 'Epic', days: { ...all(vail, 'Unlimited'), stowe: 'Not on peak dates' }, blocked: [thanksgiving, christmas, ['2027-01-16', '2027-01-16'], presidents], only: ['stowe'], note: 'These come from other sites’ guides, so check with Epic.', site: EPIC },
  { id: 'northeast-value', name: 'Northeast Value Pass', family: 'Epic', days: { ...all(vail, 'Unlimited except peak dates'), stowe: '10 days, not on peak dates' }, blocked: [thanksgiving, christmas, ['2027-01-16', '2027-01-17'], presidents], note: 'These come from other sites’ guides, so check with Epic.', site: EPIC },
  { id: 'ikon', name: 'Ikon Pass', family: 'Ikon', days: { stratton: 'Unlimited', sugarbush: 'Unlimited', killington: '7 days, shared with Pico' }, blocked: [], note: 'No blocked dates.', site: IKON },
  { id: 'ikon-base', name: 'Ikon Base Pass', family: 'Ikon', days: { stratton: 'Unlimited except peak dates', sugarbush: 'Unlimited except peak dates', killington: '5 days, shared with Pico' }, blocked: [['2026-12-26', '2026-12-30'], ['2027-01-16', '2027-01-17'], presidents], note: 'These are Ikon’s published dates.', site: IKON },
  { id: 'ski3', name: 'SKI3 Full', family: 'SKI3', days: all(state, 'Unlimited'), blocked: [], note: 'No blocked dates.', site: SKI3 },
  { id: 'ski3-limited', name: 'SKI3 Limited', family: 'SKI3', days: all(state, 'Not on blocked dates'), blocked: [['2026-12-25', '2027-01-01'], ['2027-01-16', '2027-01-18'], ['2027-02-13', '2027-02-21']], guess: true, note: 'I could not find this pass’s own list. These are the dates another pass uses at the same mountains, so check before you go.', site: SKI3 },
  { id: 'indy', name: 'Indy Pass', family: 'Indy', days: all(['berkshire', 'catamount', 'magic'], '2 days'), blocked: [], note: 'No blocked dates at Berkshire East or Catamount, which ask you to reserve. Magic Mountain may block holidays on the Base pass.', site: 'https://www.indyskipass.com/blackout-dates-reservations' },
];

export const isBlocked = (pass: Pass | undefined, id: string, date: string) =>
  !!pass && (pass.only?.includes(id) ?? true) && pass.blocked.some(([from, to]) => date >= from && date <= to);

/** How many days the pass gives you at a mountain in a season: "7 days, shared with Pico" is 7. */
export const daysOn = (pass: Pass | undefined, id: string) => Number(pass?.days[id]?.match(/^(\d+) days/)?.[1] ?? Infinity);
