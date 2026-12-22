// The /crisis landing page: the shared tokens and the demo crisis it draws (The Cuban Missile Crisis, 1962, the demo every
// signed-in visitor can try). Names, emblems, portraits and numbers are the demo's own; the pictures are redraws, never
// screenshots. Plain constants (no 'use client'), so the server components can read them.

export const MEDIA = 'https://luruhkwrgisytejswlas.supabase.co/storage/v1/object/public/crisis-media/a752264b-2a6f-4719-b71d-992a2d6423c4';
export const face = (file: string) => `${MEDIA}/characters/${file}.jpg`;
export const EXCOMM_LOGO = `${MEDIA}/cabinets/us-president.png`;
export const PRESIDIUM_LOGO = `${MEDIA}/cabinets/ussr.png`;
export const NEWS_BANNER = `${MEDIA}/news/1792926753123-banner.jpg`;
export const CRISIS_EMBLEM = '/committee-emblems/crisis.svg';
export const MAP_SVG = '/crisis/auth-map.svg';

/** The crisis kit's colours (src/app/crisis/crisisKit.tsx), copied because that file is a client module. */
export const C = {
  page: '#FAF8F3',
  ivory: '#F4EEE4',
  card: '#FFFFFF',
  ink: '#1C1410',
  inkSoft: '#4E463C',
  muted: '#7A6E5E',
  forest: '#1B3828',
  red: '#8E2424',
  red2: '#6E1A1A',
  redDeep: '#3A0E0F',
  danger: '#A3412F',
  ok: '#3D7A52',
  gold: '#EED98A',
  goldDeep: '#9A6E14',
  hair: 'rgba(110,30,30,0.12)',
  well: 'rgba(142,36,36,0.055)',
  cream: '#FFF4E6',
  redGrad: 'linear-gradient(165deg, #9A2A2A 0%, #6A1919 52%, #3A0E0F 100%)',
  redBtn: 'linear-gradient(180deg, #A83030, #741C1C)',
  greenBtn: 'linear-gradient(180deg, #2C5440, #1B3828)',
  redWash: 'linear-gradient(180deg, #FBEDE7 0%, #FFFFFF 150px)',
  shadow: 'inset 0 1px 0 rgba(255,255,255,0.75), 0 0 0 1px rgba(27,56,40,0.07), 6px 7px 18px rgba(27,56,40,0.13), 0 1px 2px rgba(27,56,40,0.05)',
  shadowSm: 'inset 0 1px 0 rgba(255,255,255,0.5), 0 1px 2px rgba(27,56,40,0.10), 0 3px 7px -2px rgba(27,56,40,0.15)',
  font: 'var(--font-brand), Inter, system-ui, sans-serif',
} as const;

/** The two cabinets: ExComm in green, the Presidium in red, as on the demo's map. */
export const EXCOMM = '#3D7A52';
export const PRESIDIUM = '#8E2424';

/** The demo's units around Cuba on the 440 x 190 map (the same positions as the sign-in panel's map). */
export const UNITS = [
  { kind: 'missile', name: 'R-12 site, Sagua la Grande', strength: 15, color: PRESIDIUM, x: 156.3, y: 108.3 },
  { kind: 'navy', name: 'Destroyer group Essex', strength: 6, color: EXCOMM, x: 263.4, y: 117.1 },
  { kind: 'air', name: 'Strategic Air Command, Key West', strength: 24, color: EXCOMM, x: 120.8, y: 66 },
  { kind: 'sub', name: 'Submarine B-59', strength: 1, color: PRESIDIUM, x: 355.9, y: 26 },
] as const;

/** Castro's portrait pin at Havana. */
export const CASTRO_PIN = { x: 108.3, y: 101.1 };

export const EXCOMM_PEOPLE: Array<[string, string]> = [
  ['John F. Kennedy', 'jfk'], ['Robert F. Kennedy', 'rfk'], ['Robert McNamara', 'mcnamara'], ['Dean Rusk', 'rusk'], ['McGeorge Bundy', 'bundy'], ['Adlai Stevenson', 'stevenson'],
];
export const PRESIDIUM_PEOPLE: Array<[string, string]> = [
  ['Nikita Khrushchev', 'khrushchev'], ['Fidel Castro', 'castro'], ['Andrei Gromyko', 'gromyko'], ['Che Guevara', 'guevara'], ['Anatoly Dobrynin', 'dobrynin'],
];

export const MAILTO = 'mailto:info@gavelling.com?subject=Gavelling%20Crisis';
export const SETUP_HREF = '/conferences/new';
/** Try it now: the shared demo crisis (any signed-in account can open it and try it as anyone in it). */
export const DEMO_HREF = '/crisis/gavelling-test-mun-2027/jcc';
export const DEMO_ID = 'a752264b-2a6f-4719-b71d-992a2d6423c4';
