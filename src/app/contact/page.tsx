import type { Metadata } from 'next';
import { pageMetadata } from '@/lib/seo';
import { HELP_SECTIONS } from '@/lib/helpContent';
import ContactClient from './ContactClient';
import { HELP_IDS } from './topics';

export const metadata: Metadata = pageMetadata({
  title: 'Contact',
  description: 'Get in touch with the Gavelling team for partnership enquiries, feedback, or support.',
  path: '/contact',
  ogTitle: 'Contact Gavelling',
  ogDescription: 'Get in touch with the Gavelling team.',
});

export default function ContactPage() {
  // The questions keep the help center's own wording; only the few shown here reach the browser.
  const questions = Object.fromEntries(
    HELP_SECTIONS.flatMap((s) => s.entries).filter((e) => HELP_IDS.includes(e.id)).map((e) => [e.id, e.question]),
  );
  return <ContactClient questions={questions} />;
}
