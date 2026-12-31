/**
 * Gavelling's own icons (Peter, 29 Dec 2026): one family of 3D objects in forest, ivory, walnut,
 * gold and maroon, modelled in Blender from ~/Documents/Gavelling/Icons/source/icons.py and served
 * from /public/icons/gv as 192 px WebP. They replace the Microsoft emoji that came from a CDN.
 *
 * A delegate is a lanyard badge, never a placard (Peter, 28 Dec 2026).
 * Use one where a picture helps somebody find or understand a thing: 22 px and up, never in a
 * tinted square, never as decoration beside every label. Small controls keep Lucide.
 */

export const GAVEL_ICONS = [
  'badge', 'badges', 'bag', 'ballotbox', 'bell', 'binoculars', 'bolt', 'books', 'briefcase', 'bubble', 'building', 'calendar', 'card',
  'chain', 'chart', 'clipboard', 'clock', 'coins', 'crown', 'door', 'envelope', 'flags', 'folder', 'frame', 'gavel', 'gift',
  'globe', 'gradcap', 'heart', 'hourglass', 'infinity', 'key', 'laptop', 'magnifier', 'medal',
  'megaphone', 'microphone', 'newspaper', 'padlock', 'palette', 'paper', 'parcel', 'pause', 'pin',
  'receipt', 'refresh', 'rocket', 'scales', 'scroll', 'seal', 'seat', 'sliders', 'stop', 'ticket', 'tray', 'trophy',
] as const;
export type GavelIconName = (typeof GAVEL_ICONS)[number];

/** The emoji names older screens still pass, and the object that stands for each. */
export const EMOJI_TO_ICON: Record<string, GavelIconName> = {
  'Alarm clock': 'clock', 'Artist palette': 'palette', 'Ballot box with ballot': 'ballotbox', 'Bar chart': 'chart', Bell: 'bell',
  'Birthday cake': 'gift', Books: 'books', Briefcase: 'briefcase', 'Bust in silhouette': 'badge', 'Busts in silhouette': 'badges',
  Calendar: 'calendar', 'Card index': 'folder', 'Card index dividers': 'folder', Chair: 'seat', 'Chart increasing': 'chart',
  'Check mark button': 'seal', 'Classical building': 'building', Clipboard: 'clipboard', Coin: 'coins', 'Control knobs': 'sliders',
  'Counterclockwise arrows button': 'refresh', 'Credit card': 'card', Crown: 'crown', 'High voltage': 'bolt', Newspaper: 'newspaper', 'Balance scale': 'scales',
  'Speaking head': 'microphone', 'Stop sign': 'stop', 'Left-right arrow': 'refresh', 'Desktop computer': 'laptop', Door: 'door',
  'E-mail': 'envelope', Email: 'envelope', Envelope: 'envelope', Eyes: 'binoculars', 'File cabinet': 'folder', 'File folder': 'folder',
  'Framed picture': 'frame', 'Globe showing europe-africa': 'globe', 'Globe with meridians': 'globe', 'Glowing star': 'medal',
  'Graduation cap': 'gradcap', Hammer: 'gavel', Handshake: 'flags', 'Heart with ribbon': 'heart', 'Hourglass done': 'hourglass',
  'Hourglass not done': 'hourglass', 'Identification card': 'badge', 'Inbox tray': 'tray', Infinity: 'infinity', Key: 'key', Label: 'ticket',
  Link: 'chain', Locked: 'padlock', Loudspeaker: 'megaphone', 'Magnifying glass tilted left': 'magnifier', Megaphone: 'megaphone', Memo: 'clipboard',
  'Money bag': 'coins', 'Money with wings': 'coins', 'Name badge': 'badge', 'Open file folder': 'folder',
  'Open mailbox with raised flag': 'tray', Package: 'parcel', 'Page facing up': 'paper', Paperclip: 'chain', 'Party popper': 'envelope',
  'People hugging': 'badges', Prohibited: 'stop', Receipt: 'receipt', 'Red heart': 'heart', 'Right arrow curving left': 'refresh',
  Rocket: 'rocket', 'Round pushpin': 'pin', School: 'building', Scroll: 'scroll', 'Shopping bags': 'bag', Sparkles: 'medal',
  'Speech balloon': 'bubble', 'Spiral calendar': 'calendar', Stadium: 'building', Stopwatch: 'clock', 'Studio microphone': 'microphone', Ticket: 'ticket',
  Trophy: 'trophy', 'Wrapped gift': 'gift',
};

export const gavelIconSrc = (name: GavelIconName) => `/icons/gv/${name}.webp`;

/** Decorative: the words beside it carry the meaning. */
export function GavelIcon({ name, size = 28, className, style }: {
  name: GavelIconName; size?: number; className?: string; style?: React.CSSProperties;
}) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={gavelIconSrc(name)} alt="" aria-hidden width={size} height={size} draggable={false} decoding="async" className={className}
      style={{ width: size, height: size, flex: 'none', objectFit: 'contain', filter: 'drop-shadow(0 2px 3px rgba(60,44,20,.22))', ...style }}
    />
  );
}
