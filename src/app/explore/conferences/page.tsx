import type { Metadata } from 'next';
import ExploreShell, { exploreMetadata } from '../../conferences/explore/ExploreShell';

// All Conferences: the whole list, every filter in the address (?country= ?search= and so on).
export const revalidate = 3600;

export function generateMetadata(): Promise<Metadata> {
  return exploreMetadata('all');
}

export default function AllConferencesPage() {
  return <ExploreShell mode="all" />;
}
