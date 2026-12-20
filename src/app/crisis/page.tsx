import type { Metadata } from 'next';
import { pageMetadata } from '@/lib/seo';
import CrisisLanding from './landing/CrisisLanding';

// /crisis: the public page of Gavelling Crisis (owner, 14 Dec 2026), indexable. The old "my crises" list and the personal code entry
// live on as the strip under the hero (landing/YourCrises.tsx); /crisis?next=... and /crisis?code=... still open the code entry.
// The crisis workspaces under /crisis/<conference>/<crisis> stay noindex (next.config.ts).
export const metadata: Metadata = pageMetadata({
  title: { absolute: 'Gavelling Crisis: MUN Crisis Committee Software, Free Until 24 Feb 2027' },
  description:
    'The #1 crisis committee tool for Model UN. Directives, a backroom that answers back, a live map with units, cabinet resources and crisis updates, built into your Gavelling conference. Try the Cuban Missile Crisis demo now.',
  path: '/crisis',
  image: 'https://gavelling.com/crisis/crisis-og.jpg?v=1',
  imageAlt: 'Gavelling Crisis: the Crisis Command dashboard for the Cuban Missile Crisis',
  imageSize: { width: 1200, height: 630 },
});

const softwareSchema = {
  '@context': 'https://schema.org',
  '@type': 'SoftwareApplication',
  name: 'Gavelling Crisis',
  alternateName: 'Gavelling MUN Crisis Committee Software',
  applicationCategory: 'EducationalApplication',
  applicationSubCategory: 'Model United Nations crisis committee software',
  operatingSystem: 'Web',
  url: 'https://gavelling.com/crisis',
  image: 'https://gavelling.com/crisis/crisis-og.jpg?v=1',
  description:
    'Crisis committee software for Model UN: directives, a backroom, an interactive map with units, cabinet resources, crisis updates, live rooms and a full export.',
  featureList: [
    'Personal, joint and cabinet directives',
    'Backroom replies that change resources, units and borders',
    'Interactive crisis map with units and fog of war',
    'Crisis updates to every room at once',
    'Crisis Director command dashboard',
    'Live committee rooms with the Gavelling chair console',
    'Excel export of the whole crisis',
  ],
  offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD', priceValidUntil: '2027-02-24', description: 'Free until 24 February 2027' },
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
