import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { realtimeFallback } from './realtimeTransport';

let _client: SupabaseClient | null = null;

/** Public project URL and publishable (anon) key. Exported for the few callers that talk to
 *  the REST endpoints directly (chat attachments upload through XHR for progress + abort). */
export const SUPABASE_URL = 'https://luruhkwrgisytejswlas.supabase.co';
export const SUPABASE_ANON_KEY = 'sb_publishable_k7NdduzaXK358z8ew18ZKA_vBSieDlV';

function getClient(): SupabaseClient {
  if (!_client) {
    _client = createClient(
      SUPABASE_URL,
      SUPABASE_ANON_KEY,
      {
        ...realtimeFallback(),
        auth: {
          persistSession: false,
          autoRefreshToken: false,
          detectSessionInUrl: false,
        },
      },
    );
  }
  return _client;
}

// Lazy proxy — client is created on first property access, not at module load.
// This prevents the "supabaseUrl is required" throw during static prerendering.
export const supabase = new Proxy({} as SupabaseClient, {
  get(_target, prop) {
    const client = getClient();
    const value = (client as unknown as Record<PropertyKey, unknown>)[prop];
    return typeof value === 'function' ? value.bind(client) : value;
  },
});
 
// ── TypeScript types that match our database tables ──────────────────────────
// These mirror the types.ts file Peter wrote, but shaped for the DB schema.
 
 
 
 
 
 
 
 
 
export type DbCaucus = {
  active: boolean;
  type: 'moderated' | 'unmoderated';
  totalTime: number;
  remainingTime: number;
  speakingTime: number;
  speakerTimeRemaining: number;
  purpose: string;
  currentSpeaker: string | null;
  proposedBy: string;
  proposerPosition: 'first' | 'last' | null;
  spokenCountries: string[];
};
