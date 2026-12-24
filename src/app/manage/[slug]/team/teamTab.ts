// Which part of Team an address opens. Read by the Team page and by the manage layout,
// which checks the same access for these tabs as for Applications and the Job Board.

export type TeamTab = 'applications' | 'jobs' | 'members';

/** The tab from the URL, null for Your Team; the old Settings links (team, organizers, highlight) open Team Members. */
export function teamTabFrom(sp: URLSearchParams): TeamTab | null {
  const all = sp.getAll('tab');
  if (all.includes('jobs')) return 'jobs';
  if (all.some(t => t === 'members' || t === 'team' || t === 'organizers') || sp.get('highlight')) return 'members';
  // An old link to one application, without its tab.
  return all.includes('applications') || sp.get('app') ? 'applications' : null;
}
