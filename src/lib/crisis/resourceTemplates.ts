// Gavelling Crisis: ready sets of resource types ("templates") the Crisis Director can add to a cabinet, or to every cabinet, with
// sensible units and starting amounts. Staff see every line first, untick what they do not want and change the amounts before
// anything is made. Plain data: the screen is resources/ResourceTemplates.tsx, the writes are resources/resourceApi.ts.

export type TemplateScope = 'cabinet' | 'character';

export interface TemplateLine {
  /** The resource type's name. A type that already exists by this name (any capitals) is reused, never made twice. */
  name: string;
  /** What it is counted in (at most 20 characters). */
  unit: string;
  /** The starting amount for each cabinet (or, for a per-character line, for each character). */
  amount: number;
  scope: TemplateScope;
}

export interface ResourceTemplate {
  id: string;
  name: string;
  blurb: string;
  lines: TemplateLine[];
}

export const RESOURCE_TEMPLATES: ResourceTemplate[] = [
  {
    id: 'military',
    name: 'Military',
    blurb: 'What a cabinet can fight with.',
    lines: [
      { name: 'Troops', unit: 'thousand troops', amount: 200, scope: 'cabinet' },
      { name: 'Aircraft', unit: 'aircraft', amount: 150, scope: 'cabinet' },
      { name: 'Warships', unit: 'ships', amount: 25, scope: 'cabinet' },
      { name: 'Nuclear warheads', unit: 'warheads', amount: 10, scope: 'cabinet' },
    ],
  },
  {
    id: 'economy',
    name: 'Economy',
    blurb: 'Money in the bank and money coming in.',
    lines: [
      { name: 'Budget', unit: '$m', amount: 5000, scope: 'cabinet' },
      { name: 'Oil reserves', unit: 'million barrels', amount: 120, scope: 'cabinet' },
      { name: 'Trade income', unit: '$m per month', amount: 400, scope: 'cabinet' },
    ],
  },
  {
    id: 'politics',
    name: 'Politics',
    blurb: 'Standing at home and friends abroad.',
    lines: [
      { name: 'Public approval', unit: '%', amount: 60, scope: 'cabinet' },
      { name: 'Political capital', unit: 'points', amount: 10, scope: 'character' },
      { name: 'Allies', unit: 'allies', amount: 3, scope: 'cabinet' },
    ],
  },
  {
    id: 'intelligence',
    name: 'Intelligence',
    blurb: 'Eyes and ears.',
    lines: [
      { name: 'Agents', unit: 'agents', amount: 30, scope: 'cabinet' },
      { name: 'Informants', unit: 'informants', amount: 5, scope: 'character' },
      { name: 'Surveillance', unit: '% coverage', amount: 40, scope: 'cabinet' },
    ],
  },
  {
    id: 'cold-war-1962',
    name: 'Cold War 1962',
    blurb: 'A mix that fits the Cuban missile crisis.',
    lines: [
      { name: 'Nuclear missiles', unit: 'missiles', amount: 30, scope: 'cabinet' },
      { name: 'Conventional troops', unit: 'thousand troops', amount: 400, scope: 'cabinet' },
      { name: 'Warships', unit: 'ships', amount: 20, scope: 'cabinet' },
      { name: 'Aircraft', unit: 'aircraft', amount: 200, scope: 'cabinet' },
      { name: 'Public approval', unit: '%', amount: 60, scope: 'cabinet' },
      { name: 'Allied support', unit: '%', amount: 50, scope: 'cabinet' },
      { name: 'Intelligence agents', unit: 'agents', amount: 40, scope: 'cabinet' },
      { name: 'Budget', unit: '$bn', amount: 30, scope: 'cabinet' },
      { name: 'Oil reserves', unit: 'million barrels', amount: 100, scope: 'cabinet' },
    ],
  },
  {
    id: 'cold-war-superpower',
    name: 'Cold War Superpower',
    blurb: 'A nuclear age rival, with allies to keep.',
    lines: [
      { name: 'Nuclear warheads', unit: 'warheads', amount: 4000, scope: 'cabinet' },
      { name: 'Intercontinental missiles', unit: 'missiles', amount: 500, scope: 'cabinet' },
      { name: 'Intelligence assets', unit: 'assets', amount: 120, scope: 'cabinet' },
      { name: 'Foreign aid budget', unit: '$bn', amount: 20, scope: 'cabinet' },
      { name: 'Public approval', unit: '%', amount: 55, scope: 'cabinet' },
      { name: 'Allied support', unit: '%', amount: 50, scope: 'cabinet' },
    ],
  },
  {
    id: 'napoleonic',
    name: 'Napoleonic and 19th Century War',
    blurb: 'Armies on foot, horse and cannon, paid in gold.',
    lines: [
      { name: 'Infantry troops', unit: 'thousand men', amount: 150, scope: 'cabinet' },
      { name: 'Cavalry troops', unit: 'thousand riders', amount: 25, scope: 'cabinet' },
      { name: 'Artillery', unit: 'guns', amount: 400, scope: 'cabinet' },
      { name: 'Ships of the line', unit: 'ships', amount: 30, scope: 'cabinet' },
      { name: 'Treasury', unit: 'million francs', amount: 200, scope: 'cabinet' },
      { name: 'Food and supplies', unit: 'months of supply', amount: 4, scope: 'cabinet' },
      { name: 'Popular support', unit: '%', amount: 60, scope: 'cabinet' },
    ],
  },
  {
    id: 'ww2-theatre',
    name: 'World War II Theatre',
    blurb: 'Divisions, tanks, planes and the fuel to move them.',
    lines: [
      { name: 'Infantry divisions', unit: 'divisions', amount: 60, scope: 'cabinet' },
      { name: 'Tanks', unit: 'tanks', amount: 2000, scope: 'cabinet' },
      { name: 'Fighters and bombers', unit: 'aircraft', amount: 1500, scope: 'cabinet' },
      { name: 'Naval fleet', unit: 'ships', amount: 120, scope: 'cabinet' },
      { name: 'Fuel', unit: 'million barrels', amount: 80, scope: 'cabinet' },
      { name: 'Factory output', unit: '% capacity', amount: 100, scope: 'cabinet' },
    ],
  },
  {
    id: 'revolution',
    name: 'Revolution and Civil War',
    blurb: 'Fighters, arms and the people on your side.',
    lines: [
      { name: 'Militia forces', unit: 'fighters', amount: 5000, scope: 'cabinet' },
      { name: 'Arms and ammunition', unit: 'crates', amount: 800, scope: 'cabinet' },
      { name: 'Popular support', unit: '%', amount: 40, scope: 'cabinet' },
      { name: 'Newspapers and presses', unit: 'presses', amount: 5, scope: 'cabinet' },
      { name: 'Revolutionary funds', unit: '$ thousand', amount: 500, scope: 'cabinet' },
      { name: 'Public unrest', unit: '%', amount: 50, scope: 'cabinet' },
    ],
  },
  {
    id: 'space-race',
    name: 'Space Race',
    blurb: 'Money, minds and rockets, and who gets to the Moon first.',
    lines: [
      { name: 'Space budget', unit: '$bn', amount: 5, scope: 'cabinet' },
      { name: 'Scientists and engineers', unit: 'scientists', amount: 2000, scope: 'cabinet' },
      { name: 'Rockets', unit: 'rockets', amount: 6, scope: 'cabinet' },
      { name: 'Launch sites', unit: 'sites', amount: 2, scope: 'cabinet' },
      { name: 'Prestige', unit: 'points', amount: 50, scope: 'cabinet' },
      { name: 'Public support', unit: '%', amount: 60, scope: 'cabinet' },
    ],
  },
  {
    id: 'fantasy',
    name: 'Fantasy Realm',
    blurb: 'Gold, soldiers, dragons and magic.',
    lines: [
      { name: 'Gold', unit: 'gold pieces', amount: 5000, scope: 'cabinet' },
      { name: 'Soldiers', unit: 'soldiers', amount: 3000, scope: 'cabinet' },
      { name: 'Dragons', unit: 'dragons', amount: 2, scope: 'cabinet' },
      { name: 'Magic', unit: 'mana', amount: 100, scope: 'cabinet' },
      { name: 'Food', unit: 'months of food', amount: 6, scope: 'cabinet' },
      { name: 'Loyalty of the people', unit: '%', amount: 60, scope: 'cabinet' },
    ],
  },
  {
    id: 'boardroom',
    name: 'Corporate Boardroom',
    blurb: 'Cash, votes and reputation in a takeover fight.',
    lines: [
      { name: 'Cash', unit: '$m', amount: 800, scope: 'cabinet' },
      { name: 'Voting shares', unit: '%', amount: 30, scope: 'cabinet' },
      { name: 'Employees', unit: 'staff', amount: 5000, scope: 'cabinet' },
      { name: 'Lawyers', unit: 'lawyers', amount: 10, scope: 'cabinet' },
      { name: 'Reputation', unit: '%', amount: 70, scope: 'cabinet' },
      { name: 'Board support', unit: '%', amount: 50, scope: 'cabinet' },
    ],
  },
  {
    id: 'modern-state',
    name: 'Modern State',
    blurb: 'A country today: forces, money, energy and standing.',
    lines: [
      { name: 'Armed forces', unit: 'thousand personnel', amount: 150, scope: 'cabinet' },
      { name: 'Defence budget', unit: '$bn', amount: 40, scope: 'cabinet' },
      { name: 'Oil and gas supply', unit: 'million barrels', amount: 200, scope: 'cabinet' },
      { name: 'Diplomatic capital', unit: 'points', amount: 10, scope: 'cabinet' },
      { name: 'Cyber teams', unit: 'teams', amount: 8, scope: 'cabinet' },
      { name: 'Public approval', unit: '%', amount: 55, scope: 'cabinet' },
    ],
  },
  {
    id: 'medieval-realm',
    name: 'Ancient and Medieval Realm',
    blurb: 'Knights, levies, castles and a full treasury.',
    lines: [
      { name: 'Knights', unit: 'knights', amount: 800, scope: 'cabinet' },
      { name: 'Peasant levies', unit: 'thousand men', amount: 20, scope: 'cabinet' },
      { name: 'Castles', unit: 'castles', amount: 12, scope: 'cabinet' },
      { name: 'Royal treasury', unit: 'thousand gold', amount: 300, scope: 'cabinet' },
      { name: 'Grain stores', unit: 'months of grain', amount: 6, scope: 'cabinet' },
      { name: 'Influence of the Church', unit: '%', amount: 40, scope: 'cabinet' },
    ],
  },
  {
    id: 'pandemic',
    name: 'Pandemic Response',
    blurb: 'Beds, vaccines and public trust in a health crisis.',
    lines: [
      { name: 'Hospital beds', unit: 'beds', amount: 20000, scope: 'cabinet' },
      { name: 'Health workers', unit: 'workers', amount: 50000, scope: 'cabinet' },
      { name: 'Vaccine doses', unit: 'thousand doses', amount: 500, scope: 'cabinet' },
      { name: 'Emergency budget', unit: '$m', amount: 2000, scope: 'cabinet' },
      { name: 'Public trust', unit: '%', amount: 60, scope: 'cabinet' },
    ],
  },
];
