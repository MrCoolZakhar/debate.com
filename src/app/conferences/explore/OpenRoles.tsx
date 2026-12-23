'use client';

// ── Open roles on Explore (Peter's Round 4, 22 Dec 2026) ────────────────────
// The Job Board left the top bar and lives here: a white card beside the
// conferences on desktop, ending level with them (the page draws See all), and the whole list
// under the Roles switch on phones. Same read as /jobs (`job_board`); a role
// opens on /jobs?listing=<id>.

import IntentLink from '../IntentLink';
import { LogoDisc } from '@/components/LogoDisc';
import { useAmbassadorProgramOpen } from '@/app/jobs/AmbassadorJobCard';
import { jobOfferChips, type JobCard } from '@/lib/jobBoard';

export const OPEN_ROLES_CSS = `
.gx-roles { display: flex; flex-direction: column; justify-content: space-between; background: #FFFFFF; border-radius: 20px; padding: 12px 16px; box-shadow: 0 1px 2px rgba(60,44,20,0.10), 0 10px 26px -14px rgba(60,44,20,0.26); font-family: var(--font-brand), sans-serif; }
.gx-role { display: flex; align-items: center; gap: 11px; padding: 7px 0; color: #1C1410; text-decoration: none; border-radius: 12px; }
.gx-role.is-amb { background: #FBF4DC; box-shadow: inset 0 0 0 2px #EED98A; padding: 11px 12px; margin: 0 -4px 2px; border-radius: 14px; }
.gx-role:focus-visible { outline: 3px solid #1B3828; outline-offset: 2px; }
.gx-role-txt { flex: 1 1 auto; min-width: 0; line-height: 1.3; }
.gx-role-t { display: block; font-size: 15px; font-weight: 700; overflow-wrap: anywhere; }
.gx-role-c { display: block; font-size: 13.5px; color: #5C5248; overflow-wrap: anywhere; }
.gx-role-o { flex: 0 0 auto; max-width: 116px; text-align: right; line-height: 1.3; font-size: 13.5px; color: #5C5248; } .gx-role-o b { display: block; font-size: 14px; font-weight: 700; color: #8A6614; }
.gx-role:hover .gx-role-t { text-decoration: underline; text-underline-offset: 3px; }
@media (max-width: 639px) { .gx-roles { padding: 6px 14px 16px; border-radius: 20px; } }
`;

function closes(iso: string | null): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : `by ${d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}`;
}

/** What makes a role worth pressing, on the right: money or a free stay, then the deadline. */
function reason(j: JobCard): { big: string | null; end: string | null } {
  const o = jobOfferChips(j.offers);
  const big = o.find((c) => c.key === 'paid') ?? o.find((c) => c.key === 'accommodation' || c.key === 'travel') ?? o[0];
  const label = big ? big.label.split(' · ').pop() ?? big.label : null;
  return { big: label, end: closes(j.closes_at) };
}

export default function OpenRoles({ jobs, limit }: {
  /** null while they are being read: grey rows stand in. */
  jobs: JobCard[] | null;
  limit?: number;
}) {
  // Applications to become a Gavelling Ambassador are pinned first while they are open.
  const ambassador = useAmbassadorProgramOpen();
  return (
    <div className="gx-roles">
      {ambassador && (
        <IntentLink href="/ambassadors/apply" className="gx-role is-amb">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/icon.png" alt="" width={40} height={40} style={{ borderRadius: 9999, flexShrink: 0 }} />
          <span className="gx-role-txt">
            <span className="gx-role-t">Gavelling Ambassador</span>
            <span className="gx-role-c">Free Unlimited. Closes 15 January</span>
          </span>
        </IntentLink>
      )}
      {jobs === null && Array.from({ length: 5 }).map((_, i) => (
        <span key={i} aria-hidden className="gx-role animate-pulse">
          <span style={{ width: 40, height: 40, borderRadius: 9999, background: '#E9E2D3', flexShrink: 0 }} />
          <span className="gx-role-txt">
            <span style={{ display: 'block', width: '62%', height: 15, borderRadius: 7, background: '#E9E2D3' }} />
            <span style={{ display: 'block', width: '40%', height: 12, borderRadius: 7, background: '#E9E2D3', marginTop: 8 }} />
          </span>
        </span>
      ))}
      {(limit ? (jobs ?? []).slice(0, limit) : jobs ?? []).map((j) => {
        const c = j.conference;
        const place = c.format === 'online' ? 'online' : c.city?.trim();
        const why = reason(j);
        return (
          <IntentLink key={j.id} href={`/jobs?listing=${j.id}`} className="gx-role">
            <LogoDisc src={c.logo_url} alt="" size={40} fallbackText={(c.short || c.name || '').slice(0, 3).toUpperCase()} />
            <span className="gx-role-txt">
              <span className="gx-role-t">{j.title}</span>
              <span className="gx-role-c">{c.short || c.name}{place ? `, ${place}` : ''}</span>
            </span>
            {(why.big || why.end) && <span className="gx-role-o">{why.big && <b>{why.big}</b>}{why.end}</span>}
          </IntentLink>
        );
      })}
    </div>
  );
}
