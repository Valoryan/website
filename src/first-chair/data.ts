import type { Shape } from './terrain.ts';
import type { Game } from './sim.ts';

export const DAYS = 21; // a season is three weeks, one for each part of winter
export const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
export const GRADES = ['Green', 'Blue', 'Black', 'Double black'];
export const ABILITY = ['Beginner', 'Intermediate', 'Advanced', 'Expert'];

export interface LiftType { name: string; seats: number; every: number; speed: number; max: number; wind: number; base: number; per: number; upkeep: number; level: number; warm: number; note: string; }
export const LIFTS: Record<string, LiftType> = {
  rope: { name: 'Rope tow', seats: 1, every: 0.45, speed: 58, max: 450, wind: 99, base: 3000, per: 10, upkeep: 120, level: 1, warm: 0, note: 'Cheap, slow and short. Never stops for wind.' },
  double: { name: 'Double chair', seats: 2, every: 0.55, speed: 84, max: 1000, wind: 46, base: 8000, per: 20, upkeep: 320, level: 1, warm: 0, note: 'Two at a time.' },
  quad: { name: 'Quad chair', seats: 4, every: 0.7, speed: 96, max: 1300, wind: 50, base: 24000, per: 42, upkeep: 760, level: 4, warm: 0, note: 'Nearly twice the people of a double.' },
  six: { name: 'High-speed six', seats: 6, every: 0.75, speed: 150, max: 1800, wind: 55, base: 68000, per: 90, upkeep: 1700, level: 8, warm: 0.02, note: 'Fast, and hard to form a line at.' },
  gondola: { name: 'Gondola', seats: 8, every: 1, speed: 145, max: 2800, wind: 72, base: 110000, per: 120, upkeep: 2500, level: 11, warm: 0.07, note: 'Warm cabins, any distance, runs in most wind.' },
};

export interface Building { name: string; level: number; costs: number[]; upkeep: number; now: (n: number) => string; }
export const PARKING = [260, 480, 850, 1350, 2000, 3000];
export const BEDS = [0, 60, 150, 300, 550];
export const GROOM = [1200, 3600, 7500, 13000, 21000, 34000];
export const BUILDINGS: Record<string, Building> = {
  park: { name: 'Parking lot', level: 1, costs: [10000, 32000, 85000, 190000, 380000], upkeep: 80, now: (n) => `Room for ${PARKING[n].toLocaleString()} guests a day` },
  garage: { name: 'Groomer garage', level: 1, costs: [12000, 30000, 70000, 150000, 300000], upkeep: 350, now: (n) => `Grooms ${(GROOM[n] * 3).toLocaleString()} ft of trail a night` },
  rental: { name: 'Rental shop', level: 2, costs: [12000, 36000, 95000], upkeep: 200, now: (n) => (n ? `Earns about $${n * 6} from each newer skier` : 'Newer skiers bring their own gear') },
  patrol: { name: 'Ski patrol', level: 2, costs: [9000, 28000, 75000], upkeep: 400, now: (n) => (n ? `${n === 1 ? 'One team helps' : `${n} teams help`} faster and opens steep trails sooner after storms` : 'Falls take a long time to reach') },
  guns: { name: 'Snowmaking plant', level: 3, costs: [26000, 75000, 180000], upkeep: 300, now: (n) => (n ? `Makes up to ${n * 3} inches a night on trails with snow guns, below ${26 + n * 2}°F` : 'No snowmaking yet') },
  school: { name: 'Ski school', level: 3, costs: [14000, 40000, 110000], upkeep: 300, now: (n) => (n ? `Beginners enjoy the day more and pay $${n * 5} each` : 'Beginners teach themselves') },
  office: { name: 'Marketing office', level: 4, costs: [18000, 55000, 140000, 300000], upkeep: 500, now: (n) => `${n * 12}% more people hear about you` },
  workshop: { name: 'Lift workshop', level: 5, costs: [16000, 48000, 120000], upkeep: 300, now: (n) => (n ? `Breakdowns ${[0, 45, 70, 88][n]}% less likely` : 'Lifts break down now and then') },
  hotel: { name: 'Hotel', level: 6, costs: [55000, 140000, 310000, 600000], upkeep: 700, now: (n) => (n ? `${BEDS[n]} beds, busy in any weather` : 'Everyone drives home at night') },
  lights: { name: 'Floodlights', level: 9, costs: [85000, 210000], upkeep: 1500, now: (n) => `Lifts run until ${4 + n * 2} pm` },
};

export interface HutType { name: string; cost: number; seats: number; spend: number; upkeep: number; level: number; }
export const HUTS: HutType[] = [
  { name: 'Warming hut', cost: 7000, seats: 26, spend: 10, upkeep: 120, level: 2 },
  { name: 'Lodge', cost: 26000, seats: 70, spend: 16, upkeep: 420, level: 5 },
  { name: 'Grand lodge', cost: 90000, seats: 160, spend: 24, upkeep: 1100, level: 9 },
];

export interface Medal { kind: string; arg?: number; target: number; text: string; }
export interface Mountain extends Shape { id: string; name: string; note: string; temp: number; snow: number; wind: number; pack: number; cash: number; starter?: boolean; medals: Medal[]; }
export const MOUNTAINS: Mountain[] = [
  {
    id: 'mitten', name: 'Mitten Hill', note: 'A small, friendly hill with one old chairlift. A good place to learn.',
    w: 1900, h: 1060, seed: 41, steep: 0.86, peaks: [{ x: 930, top: 300, r: 900 }, { x: 1440, top: 430, r: 640 }, { x: 430, top: 520, r: 560 }],
    temp: -4.5, snow: 5.5, wind: 20, pack: 48, cash: 42000, starter: true,
    medals: [{ kind: 'day', target: 400, text: '400 guests in one day' }, { kind: 'open', target: 9, text: '9 trails open on one day' }, { kind: 'rating', target: 3.8, text: 'A 3.8 star rating' }],
  },
  {
    id: 'kettles', name: 'Twin Kettles', note: 'Two peaks with a valley between them. Joining them up is the whole trick.',
    w: 2600, h: 1240, seed: 77, steep: 0.98, peaks: [{ x: 700, top: 300, r: 860 }, { x: 1880, top: 260, r: 900 }, { x: 1300, top: 640, r: 700 }],
    temp: -5, snow: 6, wind: 23, pack: 50, cash: 80000,
    medals: [{ kind: 'day', target: 900, text: '900 guests in one day' }, { kind: 'profit', target: 400000, text: '$400,000 profit in one season' }, { kind: 'rating', target: 4, text: 'A 4 star rating' }],
  },
  {
    id: 'butterscotch', name: 'Butterscotch Ridge', note: 'Low, sunny and warm. It rains here. Snow guns decide who stays open.',
    w: 2700, h: 1120, seed: 133, steep: 0.84, peaks: [{ x: 1350, top: 330, r: 1100 }, { x: 640, top: 420, r: 700 }, { x: 2130, top: 390, r: 720 }],
    temp: -0.8, snow: 3.6, wind: 16, pack: 34, cash: 110000,
    medals: [{ kind: 'streak', target: 14, text: '8 or more trails open 14 days in a row' }, { kind: 'day', target: 1000, text: '1,000 guests in one day' }, { kind: 'rating', target: 4, text: 'A 4 star rating' }],
  },
  {
    id: 'grumble', name: 'Mount Grumble', note: 'Steep, stormy and buried in snow. Experts love it. Beginners need your help.',
    w: 2500, h: 1520, seed: 209, steep: 1.28, peaks: [{ x: 1240, top: 190, r: 1000 }, { x: 560, top: 520, r: 640 }, { x: 1960, top: 470, r: 700 }],
    temp: -8, snow: 11, wind: 33, pack: 75, cash: 130000,
    medals: [{ kind: 'grade', arg: 3, target: 5, text: '5 double black trails' }, { kind: 'grade', arg: 0, target: 6, text: '6 green trails' }, { kind: 'rating', target: 4.1, text: 'A 4.1 star rating' }],
  },
  {
    id: 'longcold', name: 'The Long Cold', note: 'A whole range to fill. Bring gondolas.',
    w: 3600, h: 1640, seed: 318, steep: 1.08, peaks: [{ x: 760, top: 420, r: 900 }, { x: 1800, top: 200, r: 1150 }, { x: 2860, top: 360, r: 900 }, { x: 2300, top: 560, r: 700 }],
    temp: -9, snow: 6.5, wind: 27, pack: 55, cash: 180000,
    medals: [{ kind: 'day', target: 2500, text: '2,500 guests in one day' }, { kind: 'profit', target: 2500000, text: '$2.5 million profit in one season' }, { kind: 'rating', target: 4.2, text: 'A 4.2 star rating' }],
  },
];
/** A different mountain for every number, for playing on after the first five. */
export const wild = (seed: number): Mountain => {
  let s = seed;
  const r = () => { s = (Math.imul(s, 48271) >>> 0) % 2147483647; return s / 2147483647; };
  for (let i = 0; i < 5; i++) r();
  const w = 2200 + Math.round(r() * 1400), h = 1150 + Math.round(r() * 450), n = 2 + Math.floor(r() * 3);
  const names = ['Pocket', 'Thunder', 'Biscuit', 'Lantern', 'Crooked', 'Whistle', 'Marble', 'Borrowed', 'Velvet', 'Sleeping'], kinds = ['Peak', 'Ridge', 'Bowl', 'Mountain', 'Pass', 'Notch'];
  const temp = -9 + r() * 7;
  return {
    id: 'wild', name: `${names[Math.floor(r() * names.length)]} ${kinds[Math.floor(r() * kinds.length)]}`, note: 'A new mountain every time you start one.',
    w, h, seed, steep: 0.85 + r() * 0.4, temp, snow: 4 + r() * 6, wind: 16 + r() * 16, pack: 42 + r() * 25, cash: 100000,
    peaks: Array.from({ length: n }, (_, i) => ({ x: (w * (i + 0.5 + (r() - 0.5) * 0.4)) / n, top: 230 + r() * h * 0.25, r: 620 + r() * 420 })),
    medals: [{ kind: 'day', target: 1500, text: '1,500 guests in one day' }, { kind: 'open', target: 25, text: '25 trails open on one day' }, { kind: 'rating', target: 4.2, text: 'A 4.2 star rating' }],
  };
};

export interface Perk { name: string; text: string; max: number; }
export const PERKS: Record<string, Perk> = {
  music: { name: 'Lift line music', text: 'Waiting bothers guests 20% less.', max: 2 },
  cocoa: { name: 'Better cocoa', text: 'Huts and lodges earn 30% more.', max: 3 },
  signs: { name: 'Clear signs', text: 'Guests fall 35% less often.', max: 2 },
  wax: { name: 'Free wax', text: 'Every run is a little more fun.', max: 3 },
  thrift: { name: 'Handy with a wrench', text: 'Lifts cost 15% less to run.', max: 3 },
  steel: { name: 'Bulk steel', text: 'New lifts and upgrades cost 10% less.', max: 3 },
  saws: { name: 'Sharp saws', text: 'Cutting and widening trails costs 25% less.', max: 2 },
  tiller: { name: 'New tillers', text: 'Groomers cover 25% more ground.', max: 3 },
  nozzle: { name: 'Fine nozzles', text: 'Snow guns make 30% more snow.', max: 2 },
  word: { name: 'Word of mouth', text: 'Demand is 8% higher.', max: 4 },
  loyal: { name: 'Season passes', text: 'Weekdays are 20% busier.', max: 2 },
  value: { name: 'A name people trust', text: 'Guests will pay 6% more.', max: 4 },
  legs: { name: 'Snack pockets', text: 'Guests tire 15% more slowly.', max: 2 },
  wind: { name: 'Heavier cables', text: 'Lifts handle 6 mph more wind.', max: 3 },
  kids: { name: 'Mascot', text: 'Beginners enjoy the day more.', max: 2 },
  glades: { name: 'Powder stashes', text: 'Fresh snow is more fun on black trails.', max: 2 },
  quick: { name: 'Quick loaders', text: 'Every lift carries 10% more people.', max: 3 },
  rain: { name: 'Free ponchos', text: 'Rain and storms scare off fewer people.', max: 2 },
  bank: { name: 'A friend at the bank', text: 'Interest is halved, and you can borrow 50% more.', max: 1 },
  goals: { name: 'Proud sponsors', text: 'Goals pay 30% more.', max: 2 },
};

export interface Choice { label: string; note: string; can?: (g: Game) => boolean; run: (g: Game) => string; }
export interface Happening { id: string; title: string; text: (g: Game) => string; when?: (g: Game) => boolean; choices: Choice[]; }
const size = (g: Game) => Math.max(1000, Math.round((g.s.yesterday * g.s.ticket * 0.35) / 500) * 500);
const usd = (n: number) => `$${Math.round(n).toLocaleString()}`;
const pay = (mult: number) => (g: Game) => g.s.cash >= size(g) * mult;
const lucky = (p: number) => Math.random() < p;
export const EVENTS: Happening[] = [
  { id: 'tv', title: 'A TV crew is in the parking lot', text: (g) => `They will film the mountain for a morning show if you put them up for the week. It costs ${usd(size(g))}.`, choices: [
    { label: 'Host them', note: 'More guests for 5 days', can: pay(1), run: (g) => { g.earn('other', -size(g)); g.mod('demand', 1.3, 5); return 'The segment airs tomorrow. Expect a crowd.'; } },
    { label: 'Not this week', note: 'Nothing changes', run: () => 'They film a goat farm instead.' } ] },
  { id: 'race', title: 'A race needs a hill', text: () => 'The regional downhill lost its venue. They need one black or double black trail for the weekend.', when: (g) => g.s.trails.some((t) => t.grade >= 2), choices: [
    { label: 'Host the race', note: 'Pays well, and your steep trails get chewed up', run: (g) => { const c = size(g) * 2.5; g.earn('other', c); g.s.trails.forEach((t) => { if (t.grade >= 2) { t.groom = 0.1; t.ice = Math.min(1, t.ice + 0.3); } }); g.mod('demand', 1.15, 3); return `The race pays ${usd(c)}. The steep trails will need care.`; } },
    { label: 'Keep the snow for guests', note: 'A small lift to your rating', run: (g) => { g.bump(0.06); return 'Regulars noticed, and they are grateful.'; } } ] },
  { id: 'school', title: 'Forty kids and one bus', text: (g) => `A school asks for free tickets. You would lose about ${usd(size(g) * 0.6)}.`, choices: [
    { label: 'Let them ski free', note: 'Rating goes up', can: pay(0.6), run: (g) => { g.earn('other', -size(g) * 0.6); g.bump(0.12); return 'Forty thank-you notes arrive. Most are drawings of the lift.'; } },
    { label: 'Offer half price', note: 'A little money, a little goodwill', run: (g) => { g.earn('other', size(g) * 0.3); g.bump(0.03); return 'They come, and they buy a lot of fries.'; } } ] },
  { id: 'chef', title: 'A chef knocks', text: (g) => `She wants to run your kitchens for the season, for ${usd(size(g) * 1.5)} up front.`, when: (g) => g.s.huts.length > 0, choices: [
    { label: 'Hire her', note: 'Food earns 40% more for 14 days', can: pay(1.5), run: (g) => { g.earn('other', -size(g) * 1.5); g.mod('food', 1.4, 14); return 'The soup alone is worth the drive.'; } },
    { label: 'Stick with fries', note: 'Nothing changes', run: () => 'The fries are fine.' } ] },
  { id: 'storm', title: 'A storm is stacking up', text: () => 'The forecaster on the phone says it could be the big one, or it could miss. You can advertise a powder day now.', choices: [
    { label: 'Advertise it', note: 'A 60% chance of deep snow and a crowd', run: (g) => { if (lucky(0.6)) { g.s.weather[1] = { ...g.s.weather[1], snow: 38, rain: 0, temp: Math.min(-5, g.s.weather[1].temp), wind: 24 }; g.mod('demand', 1.35, 3); return 'It is coming. More than a foot by morning.'; } g.bump(-0.08); return 'It missed. A few people drove a long way for nothing.'; } },
    { label: 'Say nothing', note: 'Nothing changes', run: () => 'You will know in the morning.' } ] },
  { id: 'used', title: 'A resort is closing down', text: (g) => `They are selling a groomer and spare parts for ${usd(size(g) * 1.2)}.`, choices: [
    { label: 'Buy the lot', note: 'Groomers cover 60% more for 10 days', can: pay(1.2), run: (g) => { g.earn('other', -size(g) * 1.2); g.mod('groom', 1.6, 10); return 'It smells like diesel and runs like new.'; } },
    { label: 'Hire their staff instead', note: 'Lifts cost 30% less to run for 7 days', run: (g) => { g.mod('upkeep', 0.7, 7); return 'Two mechanics start on Monday. They bring their own wrenches.'; } } ] },
  { id: 'blogger', title: 'Someone is reviewing you', text: () => 'A writer with a big audience is here today, in disguise. The disguise is a mustache.', choices: [
    { label: 'Treat them like anyone else', note: 'Your rating decides how it goes', run: (g) => { if (g.s.rating >= 3.4) { g.mod('demand', 1.25, 6); return 'The review is glowing. Six good days ahead.'; } g.mod('demand', 0.88, 4); return 'The review is polite, which is worse.'; } },
    { label: 'Send over a free lunch', note: 'A safe, smaller boost', run: (g) => { g.earn('other', -Math.min(500, size(g) * 0.2)); g.mod('demand', 1.08, 4); return 'They mention the soup.'; } } ] },
  { id: 'goat', title: 'There is a goat on the lift', text: () => 'It rode up by itself and will not come down. Guests are taking pictures.', choices: [
    { label: 'Hire the goat', note: 'Guests love it for 10 days', run: (g) => { g.earn('other', -300); g.mod('joy', 1.05, 10); return 'The goat has a lanyard now.'; } },
    { label: 'Call the farm', note: 'The farmer is grateful', run: (g) => { g.earn('other', 1200); return 'The farmer pays you $1,200 and takes the goat home.'; } } ] },
  { id: 'company', title: 'A company trip', text: (g) => `An office wants to book the mountain. They will pay ${usd(size(g) * 2)}, and the lift lines will be longer for two days.`, choices: [
    { label: 'Take the booking', note: 'Cash now, crowds for 2 days', run: (g) => { g.earn('other', size(g) * 2); g.mod('demand', 1.4, 2); return 'Everyone has the same jacket.'; } },
    { label: 'Turn it down', note: 'A small lift to your rating', run: (g) => { g.bump(0.05); return 'Your regulars get the mountain to themselves.'; } } ] },
  { id: 'cold', title: 'A cold snap', text: () => 'Three very cold days are coming. The snow will be perfect and the chairs will not be warm.', choices: [
    { label: 'Hand out free cocoa', note: 'Guests stay happy', run: (g) => { g.earn('other', -size(g) * 0.4); g.chill(-8, 3); g.mod('joy', 1.06, 3); return 'You run out of marshmallows by noon.'; } },
    { label: 'Run the snow guns hard', note: 'Snow guns make twice as much for 3 nights', run: (g) => { g.chill(-8, 3); g.mod('guns', 2, 3); return 'The whole hill sounds like a jet.'; } } ] },
  { id: 'dog', title: 'A dog wants a job', text: () => 'She is a very good dog. She has found two lost mittens already.', choices: [
    { label: 'Ski patrol dog', note: 'Fewer long waits for help, for good', run: (g) => { g.s.dog = true; return 'She has a vest. She knows she has a vest.'; } },
    { label: 'Lodge dog', note: 'Rating goes up now', run: (g) => { g.bump(0.15); return 'She sleeps by the fire. Reviews mention her by name.'; } } ], when: (g) => !g.s.dog },
  { id: 'inspector', title: 'The lift inspector is here', text: (g) => `A full check costs ${usd(size(g) * 0.8)}. Skipping it is legal, this year.`, when: (g) => g.s.lifts.length > 1, choices: [
    { label: 'Do the full check', note: 'No breakdowns for 12 days', can: pay(0.8), run: (g) => { g.earn('other', -size(g) * 0.8); g.mod('break', 0, 12); return 'Every bolt is tight.'; } },
    { label: 'Skip it', note: 'Breakdowns are twice as likely for 6 days', run: (g) => { g.mod('break', 2, 6); return 'The inspector writes something down.'; } } ] },
  { id: 'band', title: 'A band will play for food', text: () => 'They are loud, and they know nine songs.', choices: [
    { label: 'Put them on the deck', note: 'Food earns more, 6 days', run: (g) => { g.mod('food', 1.25, 6); g.mod('joy', 1.02, 6); return 'By Sunday everyone knows all nine songs.'; } },
    { label: 'Keep the quiet', note: 'A small lift to your rating', run: (g) => { g.bump(0.04); return 'You can hear the snow land.'; } } ] },
  { id: 'investor', title: 'An offer from an investor', text: (g) => `They will give you ${usd(size(g) * 5)} today, for a tenth of ticket sales over the next 14 days.`, choices: [
    { label: 'Take the money', note: 'Cash now, 10% less from tickets for 14 days', run: (g) => { g.earn('other', size(g) * 5); g.mod('tickets', 0.9, 14); return 'Spend it well.'; } },
    { label: 'Stay independent', note: 'Nothing changes', run: () => 'It is your mountain.' } ] },
];

export const TRAIL_NAMES = [
  ['Mitten', 'Marshmallow', 'Easy Does It', 'Slow Dance', 'Lullaby', 'First Try', 'Butter', 'Long Way Home', 'Pajamas', 'Pancake', 'Snooze Button', 'Warm Soup', 'Little Sister', 'Feather', 'Sunday Morning', 'Daydream', 'Cotton', 'Mellow'],
  ['Copper Kettle', 'Second Coffee', 'Lantern', 'Switchboard', 'Zipper', 'Paper Plane', 'Tall Tale', 'Good Neighbor', 'Whistler’s Aunt', 'Side Door', 'Magpie', 'Tangent', 'Overtime', 'Hopscotch', 'Fox Trot', 'Detour', 'Postcard', 'Blue Note', 'Cartwheel', 'Afterthought'],
  ['Regret', 'Loose Change', 'Bad Idea', 'Cold Shoulder', 'Undertow', 'Sharp Left', 'No Refunds', 'Gravity’s Pull', 'Tax Day', 'Hold My Poles', 'Crow’s Foot', 'Long Division', 'Rattle', 'Short Fuse', 'Plot Twist', 'Stage Fright'],
  ['Last Words', 'Trapdoor', 'The Guillotine', 'Ask Your Mother', 'Free Fall', 'Nope', 'Black Coffee', 'Widow’s Walk', 'Hail Mary', 'Elevator Shaft', 'Final Answer', 'The Deep End', 'Closed Casket', 'Vertigo'],
];
export const LIFT_NAMES = ['Comet', 'Bluebird', 'Pinecone', 'Juniper', 'Snowshoe', 'Meridian', 'Starling', 'Timberline', 'Wishbone', 'Aurora', 'Foxglove', 'Summit', 'Moonrise', 'Chickadee', 'Cirrus', 'Ember', 'Northstar', 'Thistle', 'Kestrel', 'Overlook'];
export const HUT_NAMES = ['The Thaw', 'Dry Socks', 'Kettle House', 'Halfway', 'The Mug', 'Woodsmoke', 'Crumb', 'Fogged Goggles', 'The Landing', 'Second Lunch'];
export const PEOPLE = ['Ada', 'Ben', 'Carmen', 'Dev', 'Elsa', 'Femi', 'Gus', 'Hana', 'Ivan', 'June', 'Kofi', 'Lena', 'Milo', 'Noor', 'Otto', 'Priya', 'Quinn', 'Rosa', 'Sam', 'Tove', 'Uma', 'Viktor', 'Wren', 'Ximena', 'Yuki', 'Zane'];
