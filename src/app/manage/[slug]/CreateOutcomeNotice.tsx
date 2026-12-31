'use client';

// Right after the creation wizard (owner, 22 Nov 2026): the wizard lands here with
// `&publish_failed=1` when the conference was created but the Publish write was refused (it stays
// private; `=conference_name` when its name is not a real one), and `&invites_failed=N` when some
// chair invites did not go out. Says so once in the glass pill and takes the flags off the address
// in place. Writes nothing.

import { useEffect } from 'react';
import { notifyErr } from '@/lib/appNotify';
import { constraintMessage } from '@/lib/friendlyError';
import { replaceUrlInPlace } from '@/lib/replaceUrlInPlace';

export default function CreateOutcomeNotice() {
  useEffect(() => {
    const url = new URL(window.location.href);
    const why = url.searchParams.get('publish_failed');
    const publishFailed = why === '1' || why === 'conference_name';
    const invitesFailed = Number(url.searchParams.get('invites_failed') ?? 0);
    if (!publishFailed && !(invitesFailed > 0)) return;
    if (publishFailed) {
      notifyErr(
        why === 'conference_name'
          ? `Your conference was made and is private. ${constraintMessage('conference_name_not_real')}`
          : 'Your conference was made but could not be published, so it is private. Press Publish at the top to try again.',
        'create-publish',
      );
    }
    if (invitesFailed > 0) {
      notifyErr(
        invitesFailed === 1
          ? 'One chair invite did not go out. Invite them again from Committees.'
          : `${invitesFailed} chair invites did not go out. Invite them again from Committees.`,
        'create-invites',
      );
    }
    url.searchParams.delete('publish_failed');
    url.searchParams.delete('invites_failed');
    replaceUrlInPlace(url.pathname + url.search + url.hash);
  }, []);
  return null;
}
