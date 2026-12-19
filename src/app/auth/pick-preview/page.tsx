// /auth/pick-preview: the "Pick 3 or more conferences" sign-up step on its own,
// for trying it on localhost (Peter, 19 Dec 2026). It does not exist in
// production (404), and it never reads or writes anyone's picks.

import { notFound } from 'next/navigation';
import PickPreviewClient from './PickPreviewClient';

export const metadata = { title: 'Conference picker preview', robots: { index: false, follow: false } };

export default function PickPreviewPage() {
  if (process.env.NODE_ENV === 'production') notFound();
  return <PickPreviewClient />;
}
