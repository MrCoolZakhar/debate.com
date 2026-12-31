'use client';

// ── Open roles on Explore (Peter's Round 4, 22 Dec 2026) ────────────────────
// The Job Board left the top bar and lives here: a white card beside the
// conferences on desktop, holding every role and scrolling on its own, and the same list
// under the Roles switch on phones. The flag on each logo is the conference's country. Same read as /jobs (`job_board`); a role
// opens on /jobs?listing=<id>.

import IntentLink from '../IntentLink';
import { LogoDisc } from '@/components/LogoDisc';
import { CircleFlag } from '@/components/CircleFlag';
import AmbassadorJobCard, { useAmbassadorProgramOpen } from '@/app/jobs/AmbassadorJobCard';
import { jobOfferChips, type JobCard } from '@/lib/jobBoard';

export const OPEN_ROLES_CSS = `
.gx-roles { display: flex; flex-direction: column; background: #FFFFFF; border-radius: 20px; padding: 12px 16px; box-shadow: 0 1px 2px rgba(60,44,20,0.10), 0 10px 26px -14px rgba(60,44,20,0.26); font-family: var(--font-brand), sans-serif; }
.gx-roles > * { flex: none; }
.gx-role { display: flex; align-items: center; gap: 11px; padding: 8px 0; color: #1C1410; text-decoration: none; border-radius: 12px; }
.gx-role.is-spot { padding: 10px 12px; margin: 5px -4px; border-radius: 14px; background: #FFFDF5; box-shadow: 0 0 0 2px #E0B94A, 0 0 16px 1px rgba(224,185,74,0.45); }
.gx-role:focus-visible { outline: 3px solid #1B3828; outline-offset: 2px; }
.gx-role-logo { position: relative; flex: none; line-height: 0; margin-right: 5px; }
.gx-role-flag { position: absolute !important; right: -7px; bottom: -4px; box-shadow: 0 0 0 2px #FFFFFF, 0 1px 4px rgba(28,20,16,0.4); }
.gx-role-txt { flex: 1 1 auto; min-width: 0; line-height: 1.3; }
.gx-role-t { display: block; font-size: 15px; font-weight: 700; overflow-wrap: anywhere; }
.gx-role-p { display: block; font-size: 13px; font-weight: 700; color: #8A6614; }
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

/** Promoted roles shown with the glow. */
const SPOTS = 3;

export default function OpenRoles({ jobs }: {
  /** null while they are being read: grey rows stand in. */
  jobs: JobCard[] | null;
}) {
  // Applications to become a Gavelling Ambassador are pinned first while they are open.
  const ambassador = useAmbassadorProgramOpen();
  // Promoted roles lead with a gold glow, three at most, so they are on the first screen (Christian, 27 Dec 2026).
  const spots = (jobs ?? []).filter((j) => j.promoted).slice(0, SPOTS);
  const ordered = [...spots, ...(jobs ?? []).filter((j) => !spots.includes(j))];
  return (
    <div className="gx-roles">
      {ambassador && (
        <AmbassadorJobCard compact />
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
      {ordered.map((j) => {
        const c = j.conference;
        const place = c.format === 'online' ? 'online' : c.city?.trim();
        const why = reason(j);
        return (
          <IntentLink key={j.id} href={`/explore/jobs?listing=${j.id}`} className={`gx-role${spots.includes(j) ? ' is-spot' : ''}`}>
            <span className="gx-role-logo">
              <LogoDisc src={c.logo_url} alt="" size={44} fallbackText={(c.short || c.name || '').slice(0, 3).toUpperCase()} />
              {c.country && <CircleFlag country={c.country} size={22} ring={false} decorative className="gx-role-flag" />}
            </span>
            <span className="gx-role-txt">
              <span className="gx-role-t">{j.title}</span>
              <span className="gx-role-c">{c.short || c.name}{place ? `, ${place}` : ''}</span>
              {spots.includes(j) && <span className="gx-role-p">Promoted</span>}
            </span>
            {(why.big || why.end) && <span className="gx-role-o">{why.big && <b>{why.big}</b>}{why.end}</span>}
          </IntentLink>
        );
      })}
    </div>
  );
}
