export interface Resort {
  id: string; name: string; state: string;
  /** What to call it when asking SkiGPT. */
  full: string;
  /** The base lodge, which is where the drive ends. */
  lat: number; lon: number;
  /** Roughly mid-mountain, in meters. Weather is asked for at this height. */
  elevation: number;
  /** The mountain's own report, or its home page. No open feed exists for trails, so people read it and type the number in. */
  report: string;
}

export const resorts: Resort[] = [
  { id: 'hunter', name: 'Hunter', full: 'Hunter Mountain, New York', state: 'New York', lat: 42.205, lon: -74.2087, elevation: 860, report: 'https://www.huntermtn.com/the-mountain/mountain-conditions/lift-and-terrain-status.aspx' },
  { id: 'belleayre', name: 'Belleayre', full: 'Belleayre Mountain, New York', state: 'New York', lat: 42.1406, lon: -74.5117, elevation: 830, report: 'https://www.belleayre.com/mountain/conditions-1/' },
  { id: 'mountsnow', name: 'Mount Snow', full: 'Mount Snow, Vermont', state: 'Vermont', lat: 42.9682, lon: -72.8936, elevation: 840, report: 'https://www.mountsnow.com/the-mountain/mountain-conditions/lift-and-terrain-status.aspx' },
  { id: 'okemo', name: 'Okemo', full: 'Okemo Mountain Resort, Vermont', state: 'Vermont', lat: 43.4018, lon: -72.7167, elevation: 685, report: 'https://www.okemo.com/the-mountain/mountain-conditions/lift-and-terrain-status.aspx' },
  { id: 'stowe', name: 'Stowe', full: 'Stowe Mountain Resort, Vermont', state: 'Vermont', lat: 44.5305, lon: -72.7869, elevation: 750, report: 'https://www.stowe.com/the-mountain/mountain-conditions/terrain-and-lift-status.aspx' },
  { id: 'stratton', name: 'Stratton', full: 'Stratton Mountain Resort, Vermont', state: 'Vermont', lat: 43.1135, lon: -72.908, elevation: 875, report: 'https://www.stratton.com/' },
  { id: 'killington', name: 'Killington', full: 'Killington Resort, Vermont', state: 'Vermont', lat: 43.6265, lon: -72.7968, elevation: 950, report: 'https://www.killington.com/' },
  { id: 'sugarbush', name: 'Sugarbush', full: 'Sugarbush Resort, Vermont', state: 'Vermont', lat: 44.136, lon: -72.8945, elevation: 830, report: 'https://www.sugarbush.com/' },
  { id: 'gore', name: 'Gore', full: 'Gore Mountain, New York', state: 'New York', lat: 43.673, lon: -74.0063, elevation: 775, report: 'https://www.goremountain.com/' },
  { id: 'whiteface', name: 'Whiteface', full: 'Whiteface Mountain, New York', state: 'New York', lat: 44.3535, lon: -73.859, elevation: 870, report: 'https://www.whiteface.com/' },
  { id: 'magic', name: 'Magic Mountain', full: 'Magic Mountain, Vermont', state: 'Vermont', lat: 43.201, lon: -72.773, elevation: 640, report: 'https://www.magicmtn.com/' },
  { id: 'berkshire', name: 'Berkshire East', full: 'Berkshire East Mountain Resort, Massachusetts', state: 'Massachusetts', lat: 42.622, lon: -72.877, elevation: 345, report: 'https://www.berkshireeast.com/' },
  { id: 'catamount', name: 'Catamount', full: 'Catamount Mountain Resort, New York and Massachusetts', state: 'New York and Massachusetts', lat: 42.17, lon: -73.476, elevation: 455, report: 'https://www.catamountski.com/' },
];
