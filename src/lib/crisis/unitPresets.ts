// Gavelling Crisis: unit presets. Ready unit types by era that a director can start from when placing a unit on the map: a name,
// one of the map's own kinds (which gives the picture and the usual sight range) and a starting amount (what the token shows).
// A preset only fills in the new-unit form; the director can still change everything before placing it. Plain data, no network.

import type { UnitKind } from './types';

export interface UnitPreset {
  id: string;
  era: string;
  name: string;
  kind: UnitKind;
  /** The starting amount shown on the token. */
  strength: number;
  /** How far it sees, in km; omitted = the usual for its kind. */
  sight?: number;
  /** What the amount counts, shown in the list ("men", "tanks"). */
  counts: string;
  note?: string;
}

export const UNIT_PRESET_ERAS = ['Ancient and medieval', 'Napoleonic', 'World wars', 'Cold War', 'Modern', 'Fantasy'] as const;

const u = (era: string, id: string, name: string, kind: UnitKind, strength: number, counts: string, extra: { sight?: number; note?: string } = {}): UnitPreset =>
  ({ id: `${era}-${id}`, era, name, kind, strength, counts, ...extra });

const A = 'Ancient and medieval';
const N = 'Napoleonic';
const W = 'World wars';
const C = 'Cold War';
const M = 'Modern';
const F = 'Fantasy';

export const UNIT_PRESETS: UnitPreset[] = [
  u(A, 'legion', 'Legion', 'army', 5000, 'men'),
  u(A, 'heavy-cavalry', 'Heavy cavalry', 'army', 1500, 'riders', { sight: 350 }),
  u(A, 'archers', 'Archers', 'army', 2000, 'archers'),
  u(A, 'levy', 'Peasant levy', 'army', 8000, 'men'),
  u(A, 'galleys', 'War galleys', 'navy', 40, 'galleys'),
  u(A, 'castle', 'Castle', 'base', 1, 'castle'),
  u(A, 'spies', 'Spy network', 'spy', 5, 'agents'),

  u(N, 'infantry-corps', 'Infantry corps', 'army', 30000, 'men'),
  u(N, 'cavalry-corps', 'Cavalry corps', 'army', 10000, 'riders', { sight: 350 }),
  u(N, 'artillery', 'Artillery battery', 'army', 60, 'guns'),
  u(N, 'guard', 'Imperial Guard', 'army', 8000, 'men'),
  u(N, 'militia', 'Militia', 'army', 6000, 'men'),
  u(N, 'line-ships', 'Ships of the line', 'navy', 20, 'ships'),
  u(N, 'frigates', 'Frigate squadron', 'navy', 8, 'frigates'),
  u(N, 'depot', 'Supply depot', 'base', 1, 'depot'),
  u(N, 'spies', 'Spy network', 'spy', 8, 'agents'),

  u(W, 'infantry-division', 'Infantry division', 'army', 15000, 'men'),
  u(W, 'armoured-division', 'Armoured division', 'army', 250, 'tanks'),
  u(W, 'artillery', 'Artillery regiment', 'army', 80, 'guns'),
  u(W, 'paratroopers', 'Paratroopers', 'army', 4000, 'men'),
  u(W, 'fighters', 'Fighter wing', 'air', 100, 'aircraft'),
  u(W, 'bombers', 'Bomber wing', 'air', 150, 'aircraft'),
  u(W, 'battleships', 'Battleship group', 'navy', 5, 'ships'),
  u(W, 'carriers', 'Aircraft carrier group', 'navy', 3, 'carriers'),
  u(W, 'u-boats', 'U-boat pack', 'sub', 12, 'boats'),
  u(W, 'air-base', 'Air base', 'base', 1, 'base'),
  u(W, 'resistance', 'Resistance cell', 'spy', 30, 'fighters'),

  u(C, 'armoured-division', 'Armoured division', 'army', 300, 'tanks'),
  u(C, 'mechanised-army', 'Mechanised army', 'army', 40000, 'men'),
  u(C, 'special-forces', 'Special forces', 'army', 500, 'men'),
  u(C, 'missile-battery', 'Missile battery', 'missile', 12, 'missiles'),
  u(C, 'icbm-field', 'ICBM silo field', 'missile', 50, 'missiles', { sight: 1200 }),
  u(C, 'strategic-bombers', 'Strategic bombers', 'air', 30, 'bombers'),
  u(C, 'fighter-wing', 'Fighter wing', 'air', 80, 'aircraft'),
  u(C, 'carrier-group', 'Carrier battle group', 'navy', 1, 'group'),
  u(C, 'nuclear-sub', 'Nuclear submarine', 'sub', 4, 'boats'),
  u(C, 'spies', 'Spy network', 'spy', 20, 'agents'),
  u(C, 'air-base', 'Air base', 'base', 1, 'base'),

  u(M, 'brigade', 'Brigade combat team', 'army', 4500, 'troops'),
  u(M, 'special-forces', 'Special forces', 'army', 300, 'troops'),
  u(M, 'peacekeepers', 'Peacekeepers', 'army', 2000, 'troops'),
  u(M, 'air-wing', 'Air wing', 'air', 60, 'aircraft'),
  u(M, 'drones', 'Drone squadron', 'air', 30, 'drones', { sight: 600 }),
  u(M, 'air-defence', 'Air defence battery', 'missile', 8, 'launchers', { sight: 400 }),
  u(M, 'strike-group', 'Carrier strike group', 'navy', 1, 'group'),
  u(M, 'destroyers', 'Destroyer squadron', 'navy', 6, 'ships'),
  u(M, 'subs', 'Submarine flotilla', 'sub', 6, 'boats'),
  u(M, 'intel', 'Intelligence network', 'spy', 15, 'agents'),
  u(M, 'cyber', 'Cyber unit', 'spy', 40, 'operators', { note: 'Works through networks, not on the ground.' }),
  u(M, 'naval-base', 'Naval base', 'base', 1, 'base'),

  u(F, 'dead', 'Army of the Dead', 'army', 10000, 'warriors'),
  u(F, 'orcs', 'Orc horde', 'army', 20000, 'orcs'),
  u(F, 'knights', 'Knights', 'army', 800, 'knights', { sight: 350 }),
  u(F, 'dragons', 'Dragon flight', 'air', 5, 'dragons', { sight: 900 }),
  u(F, 'raiders', 'Sea raiders', 'navy', 30, 'longships'),
  u(F, 'mages', 'Circle of mages', 'spy', 7, 'mages'),
  u(F, 'fortress', 'Fortress', 'base', 1, 'fortress'),
];

export const presetsByEra = (era: string): UnitPreset[] => UNIT_PRESETS.filter((p) => p.era === era);
