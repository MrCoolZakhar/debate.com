// Instant route-level loading UI for the /account/* pages. It renders inside
// the account layout's content column, so switching pages paints the page's
// shape at once: the title and three grey card shapes, instead of leaving the
// previous page frozen while the next one's bundle and data load.

export default function Loading() {
  const bar = (w: string, h: number, extra: React.CSSProperties = {}) => (
    <span className="block rounded-full gv-acct-skel" style={{ width: w, height: h, backgroundColor: 'rgba(27,56,40,0.07)', ...extra }} />
  );
  return (
    <div role="status" aria-label="Loading your account">
      <style>{`
        @keyframes gvAcctSkel{0%,100%{opacity:1}50%{opacity:0.55}}
        .gv-acct-skel{animation:gvAcctSkel 1.4s ease-in-out infinite}
        @media (prefers-reduced-motion:reduce){.gv-acct-skel{animation:none}}
      `}</style>
      {bar('min(280px, 70%)', 40, { borderRadius: 12 })}
      <div className="mt-5 md:mt-6 grid grid-cols-1 md:grid-cols-3 gap-4">
        {[0, 1, 2].map((i) => (
          <div key={i} className="rounded-[20px] p-5" style={{ background: '#FFFFFF', boxShadow: '0 1px 2px rgba(60,44,20,.10), 0 8px 22px -10px rgba(60,44,20,.22)' }}>
            {bar('50%', 34, { borderRadius: 10 })}
            {bar('70%', 12, { marginTop: 10 })}
          </div>
        ))}
      </div>
    </div>
  );
}
