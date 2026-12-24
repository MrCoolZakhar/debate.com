'use client';

// The maintenance card (owner, 28 Nov 2026): every error screen says we're doing maintenance and will be
// back shortly, with the otter at work. Self-contained on purpose (inline styles, no design-system
// imports, images from the emoji CDN that hide themselves if they fail), so the root error boundary can
// use it even when the layout itself broke.

import { useState } from 'react';

const EMOJI_CDN = 'https://cdn.jsdelivr.net/gh/microsoft/fluentui-emoji@main/assets';
const OTTER = `${EMOJI_CDN}/Otter/3D/otter_3d.png`;
const TOOLS = `${EMOJI_CDN}/Hammer%20and%20wrench/3D/hammer_and_wrench_3d.png`;

const CSS = `
@keyframes gv-otter-bob { 0%, 100% { transform: translateY(0) rotate(-3deg); } 50% { transform: translateY(-6px) rotate(3deg); } }
@keyframes gv-tools-tap { 0%, 60%, 100% { transform: rotate(0deg); } 70% { transform: rotate(-24deg); } 80% { transform: rotate(10deg); } }
.gv-otter { animation: gv-otter-bob 2.4s ease-in-out infinite; transform-origin: 50% 90%; }
.gv-tools { animation: gv-tools-tap 1.2s ease-in-out infinite; transform-origin: 30% 70%; }
@media (prefers-reduced-motion: reduce) { .gv-otter, .gv-tools { animation: none; } }
`;

export default function MaintenanceCard({
  onRetry,
  digest,
  fontFamily = '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif',
  title = 'We’re Doing Some Maintenance',
}: {
  onRetry: () => void;
  digest?: string | null;
  fontFamily?: string;
  title?: string;
}) {
  const [otterOk, setOtterOk] = useState(true);
  const [toolsOk, setToolsOk] = useState(true);
  return (
    <div
      role="alert"
      style={{
        width: '100%', maxWidth: 460, margin: '0 auto', textAlign: 'center', backgroundColor: '#FFFFFF',
        borderRadius: 24, padding: '36px 28px 32px', boxSizing: 'border-box', fontFamily,
        boxShadow: '0 18px 48px rgba(27,56,40,0.14), 0 2px 6px rgba(27,56,40,0.08)',
      }}
    >
      <style>{CSS}</style>
      <div style={{ position: 'relative', width: 112, height: 112, margin: '0 auto 18px' }} aria-hidden>
        {otterOk ? (
          /* eslint-disable-next-line @next/next/no-img-element */
          <img className="gv-otter" src={OTTER} alt="" width={112} height={112} draggable={false} onError={() => setOtterOk(false)} style={{ width: 112, height: 112, display: 'block' }} />
        ) : null}
        {toolsOk ? (
          /* eslint-disable-next-line @next/next/no-img-element */
          <img className="gv-tools" src={TOOLS} alt="" width={48} height={48} draggable={false} onError={() => setToolsOk(false)} style={{ position: 'absolute', right: -14, bottom: -2, width: 48, height: 48 }} />
        ) : null}
      </div>

      <h1 style={{ color: '#1C1410', fontSize: 22, fontWeight: 800, letterSpacing: '-0.01em', margin: '0 0 8px', fontFamily }}>
        {title}
      </h1>
      <p style={{ color: '#5A5046', fontSize: 15, lineHeight: 1.6, margin: '0 0 24px', fontFamily }}>
        We&apos;ll be back shortly
      </p>

      <button
        type="button"
        onClick={onRetry}
        className="focus:outline-none"
        style={{
          padding: '12px 24px', background: '#1B3828', color: '#FFFFFF', boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.16), 0 1px 2px rgba(16,34,24,0.4)',
          fontFamily, fontWeight: 700, fontSize: 14, border: 'none', borderRadius: 12, cursor: 'pointer',
        }}
      >
        Try again
      </button>

      {digest ? (
        <p style={{ color: '#B6A88E', fontFamily: 'ui-monospace, monospace', fontSize: 10.5, margin: '20px 0 0' }}>
          Reference: {digest}
        </p>
      ) : null}
    </div>
  );
}
