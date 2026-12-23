// /manage/[slug]/awards is retired: awards are set up, reviewed and published
// in Settings → Awards. The route stays so an old bookmark or email link lands
// there instead of a 404.

import { redirect } from 'next/navigation';

export default async function AwardsPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  redirect(`/manage/${slug}/settings?tab=awards`);
}
