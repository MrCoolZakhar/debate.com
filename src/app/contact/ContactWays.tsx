'use client';

// The other ways to reach us: the email (a press copies it), Instagram and a call.

import { useState } from 'react';
import { ArrowUpRight, Check, Copy } from 'lucide-react';
import { GavelIcon } from '@/components/GavelIcon';
import { useFitOneLine } from '@/lib/useFitOneLine';
import { CALL_URL } from '@/lib/contactLinks';
import { TEAM_EMAIL } from './ContactSection';

const CSS = `
.gv-ways{display:grid;gap:12px;margin-top:18px}
@media (min-width:960px){.gv-ways{grid-template-columns:repeat(3,minmax(0,1fr));gap:18px}}
.gv-way{display:flex;align-items:center;gap:14px;min-height:76px;padding:10px 18px;border-radius:20px;border:none;background:#FFFFFF;color:#1C1410;
  text-align:start;text-decoration:none;cursor:pointer;font:inherit;min-width:0;box-shadow:0 1px 2px rgba(60,44,20,.10),0 8px 22px -10px rgba(60,44,20,.22);
  transition:transform 180ms ease-out,box-shadow 180ms ease-out}
.gv-way:hover{transform:translateY(-2px);box-shadow:0 2px 4px rgba(60,44,20,.12),0 18px 34px -14px rgba(60,44,20,.4)}
.gv-way:focus{outline:none}
.gv-way:focus-visible{outline:2px solid #B6871F;outline-offset:2px}
.gv-way-label{display:block;font-size:16px;font-weight:700;line-height:1.3}
@media (prefers-reduced-motion:reduce){.gv-way{transition:none}.gv-way:hover{transform:none}}
`;

/** Instagram's own glyph in its own colours. */
function InstagramLogo({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden style={{ flex: 'none', margin: 3 }}>
      <defs>
        <radialGradient id="gv-ig-warm" cx="0" cy="0" r="1" gradientUnits="userSpaceOnUse" gradientTransform="matrix(0 -47.6 44.2 0 12.75 51.7)">
          <stop stopColor="#FFDD55" /><stop offset=".1" stopColor="#FFDD55" /><stop offset=".5" stopColor="#FF543E" /><stop offset="1" stopColor="#C837AB" />
        </radialGradient>
        <radialGradient id="gv-ig-cool" cx="0" cy="0" r="1" gradientUnits="userSpaceOnUse" gradientTransform="matrix(4.17 20.8 -85.8 17.2 -8.04 3.46)">
          <stop stopColor="#3771C8" /><stop offset=".128" stopColor="#3771C8" /><stop offset="1" stopColor="#6600FF" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="48" height="48" rx="11.5" fill="url(#gv-ig-warm)" />
      <rect width="48" height="48" rx="11.5" fill="url(#gv-ig-cool)" />
      <g fill="none" stroke="#FFFFFF" strokeWidth="3.4">
        <rect x="8.6" y="8.6" width="30.8" height="30.8" rx="9" />
        <circle cx="24" cy="24" r="7.3" />
      </g>
      <circle cx="33.2" cy="14.8" r="2.1" fill="#FFFFFF" />
    </svg>
  );
}

function EmailWay() {
  const [copied, setCopied] = useState(false);
  // The address stays on one line: it shrinks a little before it would wrap.
  const addressRef = useFitOneLine<HTMLSpanElement>(TEAM_EMAIL, 16, 12);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(TEAM_EMAIL);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      window.location.href = `mailto:${TEAM_EMAIL}`;
    }
  };
  return (
    <button type="button" className="gv-way" onClick={copy} aria-label={copied ? 'Email address copied' : `Copy ${TEAM_EMAIL}`}>
      <GavelIcon name="envelope" size={54} />
      <span className="min-w-0 flex-1"><span ref={addressRef} className="gv-way-label">{TEAM_EMAIL}</span></span>
      <span aria-live="polite" className="inline-flex items-center gap-1.5 shrink-0" style={{ fontSize: 14, fontWeight: 700, color: copied ? '#1B3828' : '#5A5046' }}>
        {copied ? <><Check size={18} strokeWidth={2.6} aria-hidden />Copied</> : <Copy size={18} strokeWidth={2} aria-hidden />}
      </span>
    </button>
  );
}

const OUT = <ArrowUpRight size={19} strokeWidth={2} aria-hidden style={{ color: '#5A5046', flexShrink: 0 }} />;

export default function ContactWays() {
  return (
    <section aria-label="Other ways to reach us" className="gv-ways">
      <style>{CSS}</style>
      <EmailWay />
      <a className="gv-way" href="https://instagram.com/wearegavelling" target="_blank" rel="noopener noreferrer" aria-label="@wearegavelling on Instagram">
        <InstagramLogo size={48} />
        <span className="min-w-0 flex-1 gv-way-label">@wearegavelling</span>
        {OUT}
      </a>
      <a className="gv-way" href={CALL_URL} target="_blank" rel="noopener noreferrer">
        <GavelIcon name="calendar" size={54} />
        <span className="min-w-0 flex-1 gv-way-label">Book a 30 minute call</span>
        {OUT}
      </a>
    </section>
  );
}
