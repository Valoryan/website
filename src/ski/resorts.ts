export interface Resort {
  id: string; name: string; state: string;
  /** What to call it when asking SkiGPT. */
  full: string;
  /** The base lodge, which is where the drive ends. */
  lat: number; lon: number;
  /** Roughly mid-mountain, in meters. Weather is asked for at this height. */
  elevation: number;
  /** The mountain's own report. No open feed exists for trails, so people read it and type the number in. */
  report: string;
}

export const resorts: Resort[] = [
  { id: 'hunter', name: 'Hunter', full: 'Hunter Mountain, New York', state: 'New York', lat: 42.205, lon: -74.2087, elevation: 860, report: 'https://www.huntermtn.com/the-mountain/mountain-conditions/lift-and-terrain-status.aspx' },
  { id: 'belleayre', name: 'Belleayre', full: 'Belleayre Mountain, New York', state: 'New York', lat: 42.1406, lon: -74.5117, elevation: 830, report: 'https://www.belleayre.com/mountain/conditions-1/' },
  { id: 'mountsnow', name: 'Mount Snow', full: 'Mount Snow, Vermont', state: 'Vermont', lat: 42.9682, lon: -72.8936, elevation: 840, report: 'https://www.mountsnow.com/the-mountain/mountain-conditions/lift-and-terrain-status.aspx' },
  { id: 'okemo', name: 'Okemo', full: 'Okemo Mountain Resort, Vermont', state: 'Vermont', lat: 43.4018, lon: -72.7167, elevation: 685, report: 'https://www.okemo.com/the-mountain/mountain-conditions/lift-and-terrain-status.aspx' },
  { id: 'stowe', name: 'Stowe', full: 'Stowe Mountain Resort, Vermont', state: 'Vermont', lat: 44.5305, lon: -72.7869, elevation: 750, report: 'https://www.stowe.com/the-mountain/mountain-conditions/terrain-and-lift-status.aspx' },
];
