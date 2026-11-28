'use client';

import { useEffect } from 'react';
import { SUPABASE_URL, SUPABASE_ANON_KEY } from '@/lib/supabase';
import { visitorId } from '@/lib/reportCrash';

/**
 * Freeze alarm (owner, 28 Nov 2026). The browser already times every request it makes, so this
 * reads those timings (PerformanceObserver, no wrapping of fetch) and reports a database request
 * that took over 8 seconds to report_slow_request. When more than 5 different visitors report one
 * inside 10 minutes, the database emails info@gavelling.com (at most once an hour).
 * Sends only the request path, the page path (no query strings), the time and the per-tab visitor
 * id the crash reporter already uses. At most one report per tab every 2 minutes.
 */
const SLOW_MS = 8000;
const GAP_MS = 2 * 60 * 1000;

export default function SlowRequestWatch() {
  useEffect(() => {
    if (process.env.NODE_ENV !== 'production') return;
    if (typeof PerformanceObserver === 'undefined') return;
    const host = window.location.hostname;
    if (host === 'localhost' || host.endsWith('.vercel.app')) return;
    let lastSent = 0;
    const restPrefix = `${SUPABASE_URL}/rest/v1/`;
    const observer = new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        if (entry.duration < SLOW_MS || !entry.name.startsWith(restPrefix)) continue;
        const path = entry.name.slice(SUPABASE_URL.length).split('?')[0];
        // our own report, and admin reads that are slow by design
        if (path.includes('report_slow_request') || path.includes('/rpc/admin_')) continue;
        if (document.visibilityState !== 'visible') continue;
        const now = Date.now();
        if (now - lastSent < GAP_MS) continue;
        const visitor = visitorId();
        if (!visitor) continue;
        lastSent = now;
        try {
          void fetch(`${SUPABASE_URL}/rest/v1/rpc/report_slow_request`, {
            method: 'POST',
            headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${SUPABASE_ANON_KEY}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({ p_visitor: visitor, p_path: path, p_ms: Math.round(entry.duration), p_page: window.location.pathname }),
            keepalive: true,
          }).catch(() => { /* best effort */ });
        } catch { /* never break the page */ }
      }
    });
    try { observer.observe({ type: 'resource', buffered: false }); } catch { return; }
    return () => observer.disconnect();
  }, []);
  return null;
}
