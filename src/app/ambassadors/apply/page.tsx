import type { Metadata } from 'next';
import { pageMetadata } from '@/lib/seo';
import AmbassadorApplyClient from './AmbassadorApplyClient';

// /ambassadors/apply: the Gavelling Ambassador application (gift 15, 6 Dec 2026). A four-step flow built
// like a conference application; the answers go to submit_ambassador_application.

export const metadata: Metadata = pageMetadata({
  title: 'Become a Gavelling Ambassador',
  description: 'Bring Gavelling to MUNers in your part of the world. Applications are open until 15 January.',
  path: '/ambassadors/apply',
  image: '/ambassadors/ambassador-og.jpg?v=1',
  imageAlt: 'Become a Gavelling Ambassador',
  imageSize: { width: 1200, height: 630 },
});

export default function AmbassadorApplyPage() {
  return <AmbassadorApplyClient />;
}
