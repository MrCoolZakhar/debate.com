import type { Metadata } from 'next';
import ExploreShell, { exploreMetadata } from '../../conferences/explore/ExploreShell';

// Explore's opening page (Christian, 23 Dec 2026). The whole list is /explore/conferences.
export const revalidate = 3600;

export function generateMetadata(): Promise<Metadata> {
  return exploreMetadata('home');
}

export default function ExplorePage() {
  return <ExploreShell mode="home" />;
}
