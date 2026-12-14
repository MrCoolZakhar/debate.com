import type { Metadata } from 'next';
import { pageMetadata } from '@/lib/seo';
import CrisisLanding from './landing/CrisisLanding';

// /crisis: the public page of Gavelling Crisis (owner, 14 Dec 2026), indexable. The old "my crises" list and the personal code entry
// live on as the strip at its top (landing/YourCrises.tsx); /crisis?next=... and /crisis?code=... still open the code entry.
// The crisis workspaces under /crisis/<conference>/<crisis> stay noindex (next.config.ts).
export const metadata: Metadata = pageMetadata({
  title: { absolute: 'Gavelling Crisis: Crisis Committee Software for MUN' },
  description:
    'Run Model UN crisis committees live: directives, a backroom that answers back, an interactive map, cabinet resources and crisis updates, built into your Gavelling conference.',
  path: '/crisis',
  image: 'https://gavelling.com/crisis/crisis-og.jpg?v=1',
  imageAlt: 'Gavelling Crisis: the Crisis Command dashboard for the Cuban Missile Crisis',
  imageSize: { width: 1200, height: 630 },
});

const softwareSchema = {
  '@context': 'https://schema.org',
  '@type': 'SoftwareApplication',
  name: 'Gavelling Crisis',
  applicationCategory: 'EducationalApplication',
  operatingSystem: 'Web',
  url: 'https://gavelling.com/crisis',
  description: 'Crisis committee software for Model UN: directives, backroom, interactive map, resources and crisis updates.',
  author: { '@type': 'Organization', name: 'Gavelling', url: 'https://gavelling.com' },
};

export default function CrisisPage() {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(softwareSchema) }} />
      <CrisisLanding />
    </>
  );
}
