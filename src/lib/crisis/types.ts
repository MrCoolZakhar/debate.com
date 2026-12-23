// Gavelling Crisis: row types (mirror docs/crisis/sql/*.sql) and settings with their defaults.

import { readZoneTypes, type ZoneType } from './zones';
import { readCustomUnitTypes, type CustomUnitType } from './unitTypes';
import { readStartView } from './mapPresets';

export type CrisisRole = 'director' | 'assistant_director' | 'backroomer' | 'chair' | 'press' | 'delegate' | 'organiser';

export const STAFF_ROLES: CrisisRole[] = ['director', 'assistant_director', 'organiser', 'backroomer'];
export const DIRECTOR_ROLES: CrisisRole[] = ['director', 'assistant_director', 'organiser'];
export const isStaff = (r: CrisisRole | null | undefined) => !!r && STAFF_ROLES.includes(r);
export const isDirector = (r: CrisisRole | null | undefined) => !!r && DIRECTOR_ROLES.includes(r);

export const ROLE_LABEL: Record<CrisisRole, string> = {
  director: 'Crisis Director',
  assistant_director: 'Assistant Crisis Director',
  backroomer: 'Backroomer',
  chair: 'Chair',
  press: 'Press',
  delegate: 'Delegate',
  organiser: 'Organiser',
};

export interface CrisisSettings {
  cooldownSeconds: number;          // between two directives from one delegate; 0 = off
  wordLimit: number;                // 0 = no limit
  messages: 'free' | 'approval' | 'off';
  otherCabinets: 'hidden' | 'names' | 'profiles';  // what delegates see of the other cabinets' characters
  backroomPowers: { map: boolean; resources: boolean; fog: boolean; units: boolean; seeAll: boolean; news: boolean; characters: boolean };
  points?: Partial<import('./points').PointsConfig>;
  newsNeedsApproval: boolean;
  meetingsNeedApproval: boolean;
  chairReadsPersonal: boolean;
  /** A cabinet directive waits for its cabinet's chair before the backroom sees it (docs/crisis/sql/017). */
  chairApprovesCabinetDirectives: boolean;
  /** New cabinet directives are assigned to the Crisis Director first (docs/crisis/sql/027); off = the backroomer who owns the writer's character. Default on. */
  cabinetDirectivesToDirector: boolean;
  queueOrder: 'fair' | 'oldest' | 'newest';
  /** Staff map edits wait in a shared draft until someone presses Send to delegates (docs/crisis/sql/020). */
  mapChangesWait: boolean;
  /** Delegates also see where the other cabinets' characters stand on the map. Their own cabinet's are always shown. */
  delegatesSeeOtherCharacters: boolean;
  /** On: delegates do NOT see where the other characters of their own cabinet stand on the map (their own character always shows). Default off. */
  hideCabinetLocations: boolean;
  /** The zone types the Crisis Director defined (at most 20): a name, a colour and a description each. */
  zoneTypes: ZoneType[];
  /** Custom troop types (a name, a picture, a sight range, details) a unit on the map can be made from (docs/crisis/sql/029, part 32). */
  customUnitTypes: CustomUnitType[];
  /** Chairs also see the other cabinets' characters, nothing else: never their directives or meetings (docs/crisis/sql/037, 039). Default on (13 Nov 2026). */
  chairsSeeAllCabinets: boolean;
  /** Delegates may ask characters of another cabinet to a meeting (docs/crisis/sql/037). Default on. */
  crossCabinetMeetings: boolean;
  /** Owners on the map that are neither a cabinet nor a delegate (docs/crisis/sql/037). Written only by crisis_add_party / crisis_edit_party / crisis_remove_party. */
  thirdParties: ThirdParty[];
  /** An old map drawn under the crisis map: 'etatmajor' = IGN's État-major map of France (1820 to 1866), served by /api/crisis-tiles. */
  historicalMap: 'none' | 'etatmajor';
  /** Named places on the map (a club, a palace, a newspaper office), shown to everyone with their description. */
  landmarks: Landmark[];
  /** Delegates mark each directive Public or Private and staff see the mark (docs/crisis/sql/051). Default off. */
  publicPrivateDirectives: boolean;
  /** A joint directive waits until every co-author accepts it (docs/crisis/sql/054). Default on. */
  coauthorsMustAccept: boolean;
  /** How the cabinet chair decides a cabinet directive in the live room: 'decide' = Introduce, Approve or Reject; 'vote' = the room votes one delegation at a time. Default 'decide'. */
  directiveVoting: 'decide' | 'vote';
  /** How big units and characters are drawn on the map, for everyone (owner, 4 Dec 2026). They also grow a little as you zoom in. */
  mapMarkerSize: 'small' | 'normal' | 'large';
  /** The map the crisis is played on (owner, 14 Dec 2026). Missing = the modern world. */
  baseMap: BaseMap;
  /** Where the map opens while nothing is on it yet: [west, south, east, north]. Set by a map preset (14 Dec 2026). null = the whole world. */
  mapStartView: [number, number, number, number] | null;
}

/** The base map. year: a per-year TopoJSON file under /crisis/basemaps (public/crisis/basemaps/index.json lists them);
 *  custom: an uploaded picture laid over `bounds` = [west, south, east, north]. */
export type BaseMap =
  | { kind: 'modern' }
  | { kind: 'year'; year: number; file: string; attribution?: string }
  | { kind: 'custom'; imageUrl: string; bounds: [number, number, number, number]; opacity?: number };

export function readBaseMap(raw: unknown): BaseMap {
  if (!raw || typeof raw !== 'object') return { kind: 'modern' };
  const o = raw as Record<string, unknown>;
  if (o.kind === 'year' && typeof o.year === 'number' && Number.isFinite(o.year) && typeof o.file === 'string' && /^\/crisis\/basemaps\/[A-Za-z0-9._-]+\.json$/.test(o.file)) {
    return { kind: 'year', year: o.year, file: o.file, ...(typeof o.attribution === 'string' && o.attribution ? { attribution: o.attribution.slice(0, 200) } : {}) };
  }
  if (o.kind === 'custom' && typeof o.imageUrl === 'string' && /^https?:\/\//.test(o.imageUrl) && Array.isArray(o.bounds) && o.bounds.length === 4) {
    const b = o.bounds.map(Number);
    if (b.every((n) => Number.isFinite(n)) && b[0] < b[2] && b[1] < b[3] && b[1] >= -85.06 && b[3] <= 85.06) {
      const op = typeof o.opacity === 'number' && Number.isFinite(o.opacity) ? Math.min(1, Math.max(0.05, o.opacity)) : undefined;
      return { kind: 'custom', imageUrl: o.imageUrl, bounds: [b[0], b[1], b[2], b[3]], ...(op !== undefined ? { opacity: op } : {}) };
    }
  }
  return { kind: 'modern' };
}

/** A named place on the map. */
export interface Landmark { id: string; name: string; description: string; lng: number; lat: number }

export function readLandmarks(s: { landmarks?: unknown }): Landmark[] {
  const raw = Array.isArray(s.landmarks) ? s.landmarks : [];
  const out: Landmark[] = [];
  for (const e of raw) {
    if (!e || typeof e !== 'object') continue;
    const o = e as Record<string, unknown>;
    if (typeof o.id !== 'string' || typeof o.name !== 'string' || !o.name.trim()) continue;
    if (typeof o.lng !== 'number' || typeof o.lat !== 'number' || !Number.isFinite(o.lng) || !Number.isFinite(o.lat)) continue;
    out.push({ id: o.id, name: o.name.trim(), description: typeof o.description === 'string' ? o.description.trim() : '', lng: o.lng, lat: o.lat });
  }
  return out;
}

/** A third party on the map: owns land, areas, zones and units through owner_cabinet_id like a cabinet does. */
export interface ThirdParty { id: string; name: string; color: string }

export function readThirdParties(s: { thirdParties?: unknown }): ThirdParty[] {
  const raw = Array.isArray(s.thirdParties) ? s.thirdParties : [];
  const out: ThirdParty[] = [];
  for (const e of raw) {
    if (!e || typeof e !== 'object') continue;
    const o = e as Record<string, unknown>;
    if (typeof o.id !== 'string' || typeof o.name !== 'string' || !o.name.trim()) continue;
    const color = typeof o.color === 'string' && /^#[0-9A-Fa-f]{6}$/.test(o.color) ? o.color : '#7A6F5A';
    out.push({ id: o.id, name: o.name.trim(), color });
  }
  return out;
}

export const DEFAULT_SETTINGS: CrisisSettings = {
  cooldownSeconds: 180,
  wordLimit: 300,
  messages: 'free',
  otherCabinets: 'hidden',
  backroomPowers: { map: true, resources: true, fog: true, units: true, seeAll: true, news: false, characters: false },
  newsNeedsApproval: true,
  meetingsNeedApproval: true,
  chairReadsPersonal: true,
  chairApprovesCabinetDirectives: true,
  cabinetDirectivesToDirector: true,
  queueOrder: 'fair',
  mapChangesWait: true,
  delegatesSeeOtherCharacters: false,
  hideCabinetLocations: false,
  zoneTypes: [],
  customUnitTypes: [],
  chairsSeeAllCabinets: true,
  crossCabinetMeetings: true,
  thirdParties: [],
  historicalMap: 'none',
  landmarks: [],
  publicPrivateDirectives: false,
  coauthorsMustAccept: true,
  directiveVoting: 'decide',
  mapMarkerSize: 'normal',
  baseMap: { kind: 'modern' },
  mapStartView: null,
};

export function readSettings(raw: unknown): CrisisSettings {
  const s = (raw && typeof raw === 'object' ? raw : {}) as Partial<CrisisSettings>;
  const other = (s as { otherCabinets?: string }).otherCabinets;
  return {
    ...DEFAULT_SETTINGS,
    ...s,
    otherCabinets: other === 'names' ? 'names' : other === 'profiles' || other === 'full' ? 'profiles' : 'hidden',
    backroomPowers: { ...DEFAULT_SETTINGS.backroomPowers, ...(s.backroomPowers ?? {}) },
    hideCabinetLocations: s.hideCabinetLocations === true,
    zoneTypes: readZoneTypes(s),
    customUnitTypes: readCustomUnitTypes(s),
    chairsSeeAllCabinets: s.chairsSeeAllCabinets !== false,
    // On unless the Crisis Director switched it off (owner, 3 Dec 2026); the read rule in the database has the same default.
    chairReadsPersonal: s.chairReadsPersonal !== false,
    crossCabinetMeetings: s.crossCabinetMeetings !== false,
    thirdParties: readThirdParties(s),
    historicalMap: (s as { historicalMap?: unknown }).historicalMap === 'etatmajor' ? 'etatmajor' : 'none',
    landmarks: readLandmarks(s),
    publicPrivateDirectives: s.publicPrivateDirectives === true,
    coauthorsMustAccept: s.coauthorsMustAccept !== false,
    directiveVoting: s.directiveVoting === 'vote' ? 'vote' : 'decide',
    mapMarkerSize: s.mapMarkerSize === 'small' || s.mapMarkerSize === 'large' ? s.mapMarkerSize : 'normal',
    baseMap: readBaseMap((s as { baseMap?: unknown }).baseMap),
    mapStartView: readStartView((s as { mapStartView?: unknown }).mapStartView),
  };
}

export interface Crisis {
  id: string;
  conference_id: string;
  slug: string;
  name: string;
  kind: 'single' | 'joint';
  package: 'basic' | 'full';
  features: Record<string, unknown>;
  settings: Record<string, unknown>;
  scenario_at: string | null;        // in-world date/time, ISO without zone, static until the CD changes it
  directives_open: boolean;
  directives_paused_note: string | null;
  next_directive_no: number;
  is_demo?: boolean;                 // the shared demo anyone signed in may try (part 48)
  created_at: string;
  updated_at: string;
}

export interface Cabinet {
  id: string;
  crisis_id: string;
  conference_committee_id: string | null;
  name: string;
  short_name: string | null;
  color: string;
  sort: number;
  logo_url: string | null;      // the cabinet's logo or seal (docs/crisis/sql/010)
  directives_open?: boolean;    // false = directives paused for this cabinet only (docs/crisis/sql/029b)
  directives_paused_note?: string | null;
}

export interface Member {
  id: string;
  crisis_id: string;
  user_id: string | null;
  role: Exclude<CrisisRole, 'organiser'>;
  cabinet_id: string | null;
  character_id: string | null;
  display_name: string;
  email: string | null;
  access_code: string | null;
  last_seen_at: string | null;
  created_at: string;
  picture_url: string | null;   // staff picture (delegates show their character's)
}
/** Columns a client may select from crisis_members (the hashes are not granted). */
export const MEMBER_COLUMNS = 'id, crisis_id, user_id, role, cabinet_id, character_id, display_name, email, access_code, last_seen_at, created_at, picture_url';

export type CharacterStatus = 'active' | 'spare' | 'dead' | 'arrested' | 'missing';
export interface Character {
  id: string;
  crisis_id: string;
  cabinet_id: string | null;
  name: string;
  title: string | null;
  bio: string | null;
  picture_url: string | null;
  powers: string | null;
  location: string | null;
  status: CharacterStatus;
  status_note: string | null;
  owner_member_id: string | null;   // responsible backroomer
  slot_id: string | null;
  sort: number;
  guide_url: string | null;    // the character guide the CD attaches (docs/crisis/sql/008)
  guide_name: string | null;
  location_lng?: number | null;   // where the character stands on the map (docs/crisis/sql/017); staff see it
  location_lat?: number | null;
  /** How big the character's map pin is drawn (1 = normal, up to 5). */
  map_scale?: number | null;
}

export interface CharacterSecret {
  character_id: string;
  crisis_id: string;
  goals: string | null;
  staff_notes: string | null;
}

export type DirectiveKind = 'personal' | 'joint' | 'committee' | 'press_release' | 'communique';
export type DirectiveStatus = 'awaiting_coauthors' | 'awaiting_chair' | 'changes_requested' | 'rejected' | 'queued' | 'claimed' | 'clarify' | 'answered' | 'withdrawn';
export type DirectiveOutcome = 'approved' | 'partial' | 'denied' | 'clarify' | 'later';

export const KIND_LABEL: Record<DirectiveKind, string> = {
  personal: 'Personal directive',
  joint: 'Joint directive',
  committee: 'Cabinet directive',
  press_release: 'Press release',
  communique: 'Communiqué',
};
export const OUTCOME_LABEL: Record<DirectiveOutcome, string> = {
  approved: 'Approved',
  partial: 'Partly works',
  denied: 'Denied',
  clarify: 'More detail needed',
  later: 'Answer coming later',
};
export const THEMES = ['Military', 'Intelligence', 'Diplomatic', 'Economic', 'Press', 'Personal', 'Political', 'Covert'] as const;

export interface Directive {
  id: string;
  crisis_id: string;
  no: number;                  // crisis-wide sequence (internal)
  cabinet_no: number | null;   // the number people see: per cabinet (docs/crisis/sql/012)
  kind: DirectiveKind;
  cabinet_id: string | null;
  author_member_id: string | null;
  author_character_id: string | null;
  title: string;
  receiver: string | null;
  themes: string[];
  body: string;
  resources_used: string | null;
  goal: string | null;
  affects: string | null;
  covert: boolean;
  /** Public or Private, chosen by the delegate while settings.publicPrivateDirectives is on (docs/crisis/sql/051); null otherwise. */
  visibility?: 'public' | 'private' | null;
  status: DirectiveStatus;
  outcome: DirectiveOutcome | null;
  reply: string | null;
  assigned_member_id: string | null;
  claimed_at: string | null;
  answered_at: string | null;
  answered_by: string | null;
  waiting_since: string;
  word_count: number;
  /** Who is typing a reply right now, and when they last typed (docs/crisis/sql/020). Within 5 minutes = being written. */
  drafting_member?: string | null;
  drafting_at?: string | null;
  created_at: string;
  updated_at: string;
}

export interface DirectiveNote {
  id: string;
  directive_id: string;
  crisis_id: string;
  member_id: string | null;
  body: string;
  internal: boolean;
  created_at: string;
  /** Set when the author changed their clarification (docs/crisis/sql/029, part 36). */
  edited_at?: string | null;
}

export interface News {
  id: string;
  crisis_id: string;
  title: string;
  body: string;
  source_label: string | null;
  image_url: string | null;
  audience_cabinet_id: string | null;  // null = every room
  status: 'draft' | 'published' | 'rejected'; // 'rejected' is only a press release a director turned down
  author_member_id: string | null;
  published_by: string | null;
  published_at: string | null;
  directive_id: string | null;
  numbers: Record<string, number>;  // news number per cabinet id (an all-rooms story is numbered in every cabinet)
  banner_url: string | null;        // a wide image above the story (and the live-room pop-up image)
  attachment_url: string | null;    // one file to download
  attachment_name: string | null;
  created_at: string;
}

export interface ResourceType {
  id: string;
  crisis_id: string;
  name: string;
  unit: string | null;
  scope: 'character' | 'cabinet';
  sort: number;
  /** docs/crisis/sql/082. count (or missing) = each holder's own amount; shared = `total` split between the cabinets;
   *  land and units = set by the map, never typed. */
  kind?: ResourceKind;
  /** shared: the fixed total. */
  total?: number | null;
  /** units: which units on the map are added up. */
  unit_kinds?: UnitKind[] | null;
  /** Pinned by the backroom (083): drawn big. */
  pinned_at?: string | null;
}

export type ResourceKind = 'count' | 'shared' | 'land' | 'units';

export interface Resource {
  id: string;
  crisis_id: string;
  type_id: string;
  character_id: string | null;
  cabinet_id: string | null;
  amount: number;
  updated_at: string;
}

export interface MapRegion {
  crisis_id: string;
  region_key: string;              // ISO 3166 numeric id from world-atlas for countries
  owner_cabinet_id: string | null;
  /** An edited outline for this country in this crisis (docs/crisis/sql/017); null = the world map's own. */
  geometry?: RegionGeometry | null;
  updated_at?: string;
}

/** A country or area outline: GeoJSON Polygon or MultiPolygon (an empty MultiPolygon = all its land was taken). */
export interface RegionGeometry { type: 'Polygon' | 'MultiPolygon'; coordinates: number[][][] | number[][][][] }

export type UnitKind = 'army' | 'navy' | 'air' | 'missile' | 'base' | 'spy' | 'sub' | 'custom';
export interface MapUnit {
  id: string;
  crisis_id: string;
  owner_cabinet_id: string | null;
  kind: UnitKind;
  name: string;
  strength: number;
  lng: number;
  lat: number;
  note: string | null;
  revealed_to: string[];
  suspected_by: string[];
  /** How far it sees, in km (0..5000); null = the default for its kind (docs/crisis/sql/019). */
  sight_km?: number | null;
  /** Custom troops (docs/crisis/sql/029, part 32): a key into settings.customUnitTypes, its own picture and details. */
  custom_type?: string | null;
  picture_url?: string | null;
  details?: string | null;
}

export interface MapShape {
  id: string;
  crisis_id: string;
  /** 'area' is territory (one cabinet's land); 'zone' is an overlay (a blockade, a no-fly zone) that is not territory. */
  kind: 'line' | 'area' | 'zone';
  owner_cabinet_id: string | null;
  label: string | null;
  color: string | null;
  geometry: { type: 'LineString' | 'Polygon' | 'MultiPolygon'; coordinates: unknown };
  public: boolean;
  revealed_to: string[];
  /** Up to 2000 characters (docs/crisis/sql/023_024). */
  description?: string | null;
  /** A zone's type: an id from settings.zoneTypes. */
  zone_type?: string | null;
}

/** What crisis_resolve answers for /crisis/<conference>/<crisis>. */
export interface ResolvedCrisis {
  found: boolean;
  allowed?: boolean;
  /** True for an archived crisis (docs/crisis/sql/061): staff still get in, everyone else is refused with allowed false. */
  archived?: boolean;
  crisis_id?: string;
  role?: CrisisRole;
  member_id?: string | null;
  cabinet_id?: string | null;
  character_id?: string | null;
  display_name?: string | null;
  conference?: { id: string; slug: string; name: string; acronym: string; logo_url: string | null };
}

/** A meeting between characters (docs/crisis/sql/010). Happens in person; the app holds the request. */
export type MeetingStatus = 'awaiting_delegates' | 'pending' | 'approved' | 'declined' | 'held' | 'cancelled';
export interface Meeting {
  id: string;
  crisis_id: string;
  requested_by_member: string | null;
  requested_by_character: string | null;
  character_ids: string[];
  intention: string;
  duration_minutes: number;
  wanted_time: string | null;
  status: MeetingStatus;
  decided_by: string | null;
  decided_at: string | null;
  staff_note: string | null;
  outcome_note: string | null;
  started_at: string | null;   // the meeting clock (docs/crisis/sql/014): set by Start, cleared by Reset
  ended_at: string | null;
  paused_at?: string | null;       // null = running; set while paused (docs/crisis/sql/019)
  paused_seconds?: number | null;  // total seconds spent paused
  created_at: string;
  updated_at: string;
}
export const MEETING_STATUS_LABEL: Record<MeetingStatus, string> = {
  awaiting_delegates: 'Waiting for the others to answer', pending: 'Waiting for approval', approved: 'Approved', declined: 'Declined', held: 'Held', cancelled: 'Cancelled',
};

/** A bell notification for one member, written by database triggers (docs/crisis/sql/011). */
export type NotificationKind = 'directive_answer' | 'directive_new' | 'directive_note' | 'news' | 'unit' | 'reveal' | 'territory' | 'meeting' | 'status' | 'message' | 'resource';
export interface CrisisNotification {
  id: string;
  crisis_id: string;
  member_id: string;
  kind: NotificationKind;
  title: string;
  body: string | null;
  link: string | null;   // path inside the crisis: '' (home), 'map', 'news', 'meetings', 'directives?d=<id>', '?d=<id>'
  ref_id: string | null;   // 'unit' and 'reveal': the unit id; a directive: its id
  ref_key: string | null;  // 'territory' about a country: its region key (ISO numeric)
  read_at: string | null;
  created_at: string;
}
