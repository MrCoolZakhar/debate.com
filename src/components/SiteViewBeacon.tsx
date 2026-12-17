'use client';

// Counts one anonymous view per page key per browser session across the
// site, the same way ConferenceViewBeacon counts a conference page. What is
// sent is { page, source } and nothing else. Nothing is counted on localhost,
// 127.0.0.1 or *.vercel.app (they share the production database). Mounted
// once in the root layout. See src/lib/siteView.ts.
//
// Straight to the database (Vercel cost, owner 3 Dec 2026): the view is the
// anon RPC record_site_view, called from the browser, instead of a POST to
// /api/site-view that woke a Vercel function to make the same call (about
// 40,000 requests a day). The route stays for pages still open on an older
// bundle. The database keeps its own guards (page key pattern, 200,000 views
// per page per day); the bot check the route did on the user agent is done
// here, plus automated browsers (navigator.webdriver). No token matters: the
// RPC records nothing about who is viewing.

import { useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { sitePageKey, siteSourceWord } from '@/lib/siteView';
import { supabase } from '@/lib/supabase';
import { isPreviewFrame } from '@/lib/previewFrame';

// The same list /api/site-view drops.
const BOT_UA = /bot|crawl|spider|slurp|preview|facebookexternalhit|embedly|quora link|whatsapp|telegrambot|discordbot|headless|lighthouse|pingdom|monitor|curl|wget|python-requests|httpclient|axios|node-fetch|go-http/i;

function looksAutomated(): boolean {
  try {
    if (navigator.webdriver) return true;
    const ua = navigator.userAgent || '';
    return !ua || BOT_UA.test(ua);
  } catch {
    return true;
  }
}

export default function SiteViewBeacon() {
  const pathname = usePathname();
  useEffect(() => {
    if (!pathname) return;
    // The launch track's phone is the organiser looking at their own page: never a view.
    if (isPreviewFrame()) return;
    const h = window.location.hostname;
    if (h === 'localhost' || h === '127.0.0.1' || h.endsWith('.vercel.app')) return;
    if (looksAutomated()) return;
    const page = sitePageKey(pathname);
    const flag = `gavelling-site-view:${page}`;
    try {
      if (sessionStorage.getItem(flag)) return;
      sessionStorage.setItem(flag, '1');
    } catch {
      return; // no session storage: do not risk counting every render
    }
    const source = siteSourceWord();
    void Promise.resolve(supabase.rpc('record_site_view', { p_page: page, p_source: source }))
      .catch(() => { /* a lost count is fine */ });
  }, [pathname]);
  return null;
}
