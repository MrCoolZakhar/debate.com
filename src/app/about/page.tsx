import type { Metadata } from 'next';
import { pageMetadata, JSONLD_PUBLISHER } from '@/lib/seo';
import AboutClient from './AboutClient';

export const metadata: Metadata = pageMetadata({
  title: 'About Us: Built for the MUN Community',
  description:
    'Meet the team behind Gavelling: MUN practitioners building the modern infrastructure for Model UN sessions and conferences worldwide.',
  path: '/about',
  ogTitle: 'About Gavelling: Built for the MUN Community',
  image: 'https://gavelling.com/og/about.jpg?v=1',
  imageAlt: 'Gavelling, made by those who love MUN',
  imageSize: { width: 1200, height: 630 },
});

const aboutSchema = {
  '@context': 'https://schema.org',
  '@type': 'AboutPage',
  name: 'About Gavelling',
  description: 'Meet the team behind Gavelling: MUN practitioners building the modern infrastructure for Model UN sessions and conferences worldwide.',
  url: 'https://gavelling.com/about',
  publisher: JSONLD_PUBLISHER,
};

const breadcrumbSchema = {
  '@context': 'https://schema.org',
  '@type': 'BreadcrumbList',
  itemListElement: [
    { '@type': 'ListItem', position: 1, name: 'Home', item: 'https://gavelling.com' },
    { '@type': 'ListItem', position: 2, name: 'About', item: 'https://gavelling.com/about' },
  ],
};

export default function AboutPage() {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(aboutSchema) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbSchema) }} />
      <AboutClient />
    </>
  );
}
