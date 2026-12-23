'use client';

// ── Open roles on Explore (Peter's Round 4, 22 Dec 2026) ────────────────────
// The Job Board left the top bar and lives here: a white card beside the
// conferences on desktop (six roles, See all opens /jobs), and the whole list
// under the Roles switch on phones. Same read as /jobs (`job_board`); a role
// opens on /jobs?listing=<id>.

import { useRouter } from 'next/navigation';
import IntentLink from '../IntentLink';
import CrispButton from '@/components/CrispButton';
import { LogoDisc } from '@/components/LogoDisc';
import { useAuth } from '@/components/AuthProvider';
import { openAuth } from '@/lib/authModal';
import { jobOfferChips, type JobCard } from '@/lib/jobBoard';

export const OPEN_ROLES_CSS = `
.gx-roles { background: #FFFFFF; border-radius: 22px; padding: 12px 22px 22px; box-shadow: 0 1px 2px rgba(60,44,20,0.10), 0 10px 26px -14px rgba(60,44,20,0.26); font-family: var(--font-brand), sans-serif; }
.gx-role { display: flex; align-items: center; gap: 12px; padding: 13px 0; color: #1C1410; text-decoration: none; border-radius: 12px; }
.gx-role:focus-visible { outline: 3px solid #1B3828; outline-offset: 2px; }
.gx-role-txt { flex: 1 1 auto; min-width: 0; line-height: 1.32; }
.gx-role-t { display: block; font-size: 16px; font-weight: 700; overflow-wrap: anywhere; }
.gx-role-c { display: block; font-size: 14px; color: #5C5248; overflow-wrap: anywhere; } .gx-role-c b { color: #1C1410; font-weight: 700; }
.gx-role-o { display: block; font-size: 14px; font-weight: 700; color: #8A6614; overflow-wrap: anywhere; }
.gx-role-go { flex-shrink: 0; display: inline-flex; align-items: center; height: 36px; padding: 0 14px; border-radius: 11px; font-size: 14px; font-weight: 700; background: #FFFFFF; box-shadow: inset 0 0 0 1px rgba(28,20,16,0.18), 0 1px 1px rgba(28,20,16,0.06); transition: background-color 150ms ease; }
.gx-role:hover .gx-role-go { background: #FAF8F3; }
@media (max-width: 639px) { .gx-roles { padding: 6px 14px 16px; border-radius: 20px; } }
`;

function closes(iso: string | null): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : `closes ${d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}`;
}

/** The one line that makes a role worth pressing: money or a free stay, then the deadline, then the papers. */
function reason(j: JobCard): string {
  const o = jobOfferChips(j.offers);
  const big = o.find((c) => c.key === 'paid' || c.key === 'accommodation' || c.key === 'travel');
  const end = closes(j.closes_at);
  const line = big
    ? [big.label.replace(' · ', ', '), end].filter(Boolean).join(', ')
    : end ?? o.map((c, i) => (i ? c.label.toLowerCase() : c.label)).join(' and ');
  return line.charAt(0).toUpperCase() + line.slice(1);
}

export default function OpenRoles({ jobs, limit }: { jobs: JobCard[]; limit?: number }) {
  const router = useRouter();
  const { user } = useAuth();
  // /jobs opens its own posting pop-up when this press was remembered.
  const post = () => {
    try { window.sessionStorage.setItem('gavelling-job-post-pending', '1'); } catch { /* they press it there */ }
    router.push('/jobs');
    if (!user) openAuth();
  };
  return (
    <div className="gx-roles">
      {(limit ? jobs.slice(0, limit) : jobs).map((j) => {
        const c = j.conference;
        const place = c.format === 'online' ? 'online' : c.city?.trim();
        const why = reason(j);
        return (
          <IntentLink key={j.id} href={`/jobs?listing=${j.id}`} className="gx-role">
            <LogoDisc src={c.logo_url} alt="" size={52} fallbackText={(c.short || c.name || '').slice(0, 3).toUpperCase()} />
            <span className="gx-role-txt">
              <span className="gx-role-t">{j.title}</span>
              <span className="gx-role-c"><b>{c.short || c.name}</b>{place ? `, ${place}` : ''}</span>
              {why && <span className="gx-role-o">{why}</span>}
            </span>
            <span className="gx-role-go">View</span>
          </IntentLink>
        );
      })}
      <CrispButton tone="line" size={48} onClick={post} style={{ width: '100%', marginTop: 10 }}>Post a role</CrispButton>
    </div>
  );
}
