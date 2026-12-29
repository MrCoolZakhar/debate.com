// The four topics of /contact and what each one shows (Peter, 29 Dec 2026: "info based on the option they choose").
// Help links are entry ids of src/lib/helpContent.ts, so their wording has one home.

import type { GavelIconName } from '@/components/GavelIcon';
import { CALL_URL } from '@/lib/contactLinks';

export type TopicLink = { icon: GavelIconName } & ({ help: string } | { label: string; href: string });

export interface Topic {
  id: 'conference' | 'session' | 'press' | 'general';
  label: string;
  /** What /api/contact receives as the subject. */
  subject: string;
  /** What to put in the message. */
  tell: string;
  links: TopicLink[];
}

const CALL: TopicLink = { icon: 'calendar', label: 'Book a 30 minute call', href: CALL_URL };

export const TOPICS: Topic[] = [
  {
    id: 'conference', label: 'My conference', subject: 'Conference partnership',
    tell: 'Tell us its name, when it runs and what you need',
    links: [{ icon: 'building', help: 'list-a-conference' }, { icon: 'seal', help: 'setup-checklist' }, CALL],
  },
  {
    id: 'session', label: 'A session or my account', subject: 'Support',
    tell: 'Tell us what happened, and which conference or session code it was',
    links: [{ icon: 'door', help: 'join-a-session' }, { icon: 'clock', help: 'session-deleted' }, { icon: 'key', label: 'Reset your password', href: '/auth/forgot' }],
  },
  {
    id: 'press', label: 'Press or partnership', subject: 'Press and media',
    tell: 'Tell us who you are and what you have in mind',
    links: [{ icon: 'globe', label: 'About us', href: '/about' }, { icon: 'medal', label: 'Become a Gavelling Ambassador', href: '/ambassadors/apply' }, CALL],
  },
  {
    id: 'general', label: 'Something else', subject: 'General enquiry',
    tell: 'One of these may answer it already',
    links: [{ icon: 'ticket', help: 'apply-to-a-conference' }, { icon: 'receipt', help: 'refund-conference-fee' }, { icon: 'coins', help: 'how-much' }],
  },
];

export const HELP_IDS = TOPICS.flatMap((t) => t.links.flatMap((l) => ('help' in l ? [l.help] : [])));
