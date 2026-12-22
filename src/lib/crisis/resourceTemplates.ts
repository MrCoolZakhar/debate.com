// Gavelling Crisis: ready-made single resources the Crisis Director can add to a cabinet, or to every cabinet, one at a time, with a
// sensible measure and starting amount (owner, 14 Dec 2026: "templates add one resource at a time, not bundles"). The list holds every
// resource the old bundles (Military, Economy, Cold War, Napoleonic, Space Race and the rest) contained, each name once.
// Plain data: the screen is resources/ResourceTemplates.tsx, the writes are resources/resourceApi.ts.

import type { ResourceKind, UnitKind } from './types';

export type TemplateScope = 'cabinet' | 'character';

export const RESOURCE_GROUPS = ['Shared total', 'From the map', 'Military', 'Money and supplies', 'People and politics', 'Intelligence', 'Science and health', 'Other'] as const;
export type ResourceGroup = (typeof RESOURCE_GROUPS)[number];

export interface ResourcePreset {
  /** The resource type's name. A type that already exists by this name (any capitals) is reused, never made twice. */
  name: string;
  /** What it is counted in (at most 20 characters). */
  unit: string;
  /** The starting amount for each cabinet (or, for a per-character resource, for each character). */
  amount: number;
  scope: TemplateScope;
  group: ResourceGroup;
  /** Missing = a plain amount for each holder. shared: `amount` is the fixed total that is divided. land, units: the map sets it (082). */
  kind?: ResourceKind;
  unitKinds?: UnitKind[];
}

const p = (group: ResourceGroup, name: string, unit: string, amount: number, scope: TemplateScope = 'cabinet'): ResourcePreset => ({ name, unit, amount, scope, group });

const shared = (name: string, unit: string, amount: number): ResourcePreset => ({ name, unit, amount, scope: 'cabinet', group: 'Shared total', kind: 'shared' });
const units = (name: string, unit: string, unitKinds: UnitKind[]): ResourcePreset => ({ name, unit, amount: 0, scope: 'cabinet', group: 'From the map', kind: 'units', unitKinds });

export const RESOURCE_PRESETS: ResourcePreset[] = [
  // One fixed total, divided between the cabinets
  shared('World opinion', '%', 100),
  shared('Support of the people', '%', 100),
  shared('Seats in parliament', 'seats', 200),
  shared('Population', 'million people', 50),
  shared('Oil fields', 'fields', 20),
  shared('Trade routes', 'routes', 12),

  // Counted on the map, never typed
  { name: 'Land held', unit: 'km²', amount: 0, scope: 'cabinet', group: 'From the map', kind: 'land' },
  units('Ships on the map', 'ships', ['navy', 'sub']),
  units('Troops on the map', 'troops', ['army']),
  units('Aircraft on the map', 'aircraft', ['air']),
  units('Missiles on the map', 'missiles', ['missile']),
  units('All forces on the map', '', ['army', 'navy', 'air', 'missile', 'sub', 'custom']),

  // Military
  p('Military', 'Troops', 'thousand troops', 200),
  p('Military', 'Conventional troops', 'thousand troops', 400),
  p('Military', 'Infantry troops', 'thousand men', 150),
  p('Military', 'Cavalry troops', 'thousand riders', 25),
  p('Military', 'Infantry divisions', 'divisions', 60),
  p('Military', 'Armed forces', 'thousand personnel', 150),
  p('Military', 'Militia forces', 'fighters', 5000),
  p('Military', 'Soldiers', 'soldiers', 3000),
  p('Military', 'Knights', 'knights', 800),
  p('Military', 'Peasant levies', 'thousand men', 20),
  p('Military', 'Artillery', 'guns', 400),
  p('Military', 'Tanks', 'tanks', 2000),
  p('Military', 'Aircraft', 'aircraft', 150),
  p('Military', 'Fighters and bombers', 'aircraft', 1500),
  p('Military', 'Warships', 'ships', 25),
  p('Military', 'Naval fleet', 'ships', 120),
  p('Military', 'Ships of the line', 'ships', 30),
  p('Military', 'Nuclear warheads', 'warheads', 10),
  p('Military', 'Nuclear missiles', 'missiles', 30),
  p('Military', 'Intercontinental missiles', 'missiles', 500),
  p('Military', 'Arms and ammunition', 'crates', 800),
  p('Military', 'Castles', 'castles', 12),
  p('Military', 'Cyber teams', 'teams', 8),
  p('Military', 'Dragons', 'dragons', 2),

  // Money and supplies
  p('Money and supplies', 'Budget', '$m', 5000),
  p('Money and supplies', 'Trade income', '$m per month', 400),
  p('Money and supplies', 'Foreign aid budget', '$bn', 20),
  p('Money and supplies', 'Defence budget', '$bn', 40),
  p('Money and supplies', 'Emergency budget', '$m', 2000),
  p('Money and supplies', 'Space budget', '$bn', 5),
  p('Money and supplies', 'Treasury', 'million francs', 200),
  p('Money and supplies', 'Royal treasury', 'thousand gold', 300),
  p('Money and supplies', 'Revolutionary funds', '$ thousand', 500),
  p('Money and supplies', 'Gold', 'gold pieces', 5000),
  p('Money and supplies', 'Cash', '$m', 800),
  p('Money and supplies', 'Oil reserves', 'million barrels', 120),
  p('Money and supplies', 'Oil and gas supply', 'million barrels', 200),
  p('Money and supplies', 'Fuel', 'million barrels', 80),
  p('Money and supplies', 'Food and supplies', 'months of supply', 4),
  p('Money and supplies', 'Food', 'months of food', 6),
  p('Money and supplies', 'Grain stores', 'months of grain', 6),
  p('Money and supplies', 'Factory output', '% capacity', 100),

  // People and politics
  p('People and politics', 'Public approval', '%', 60),
  p('People and politics', 'Popular support', '%', 60),
  p('People and politics', 'Public support', '%', 60),
  p('People and politics', 'Allied support', '%', 50),
  p('People and politics', 'Allies', 'allies', 3),
  p('People and politics', 'Political capital', 'points', 10, 'character'),
  p('People and politics', 'Diplomatic capital', 'points', 10),
  p('People and politics', 'Prestige', 'points', 50),
  p('People and politics', 'Public unrest', '%', 50),
  p('People and politics', 'Loyalty of the people', '%', 60),
  p('People and politics', 'Influence of the Church', '%', 40),
  p('People and politics', 'Public trust', '%', 60),
  p('People and politics', 'Voting shares', '%', 30),
  p('People and politics', 'Board support', '%', 50),
  p('People and politics', 'Reputation', '%', 70),
  p('People and politics', 'Newspapers and presses', 'presses', 5),

  // Intelligence
  p('Intelligence', 'Agents', 'agents', 30),
  p('Intelligence', 'Intelligence agents', 'agents', 40),
  p('Intelligence', 'Intelligence assets', 'assets', 120),
  p('Intelligence', 'Informants', 'informants', 5, 'character'),
  p('Intelligence', 'Surveillance', '% coverage', 40),

  // Science and health
  p('Science and health', 'Scientists and engineers', 'scientists', 2000),
  p('Science and health', 'Rockets', 'rockets', 6),
  p('Science and health', 'Launch sites', 'sites', 2),
  p('Science and health', 'Hospital beds', 'beds', 20000),
  p('Science and health', 'Health workers', 'workers', 50000),
  p('Science and health', 'Vaccine doses', 'thousand doses', 500),

  // Other
  p('Other', 'Employees', 'staff', 5000),
  p('Other', 'Lawyers', 'lawyers', 10),
  p('Other', 'Magic', 'mana', 100),
];
