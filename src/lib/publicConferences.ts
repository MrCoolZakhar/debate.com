// publicConferences.ts — which public conferences a DISCOVERY surface shows.
//
// `is_public` is the organiser's switch, and a handful of organisers flip it
// on a conference they made to try the product ("test mun", "TestMUN7").
// Those rows are real and stay reachable by their link, but they must not be
// advertised: not in the sitemap, not on /conferences/explore, not on the
// homepage, not on a country hub, not on /organisers. Every one of those
// surfaces filters through `isListedConference`, so the rule lives here once.
//
// The rule, deliberately narrow so a real conference is never hidden:
//   - `is_demo` is true, or
//   - the slug or the full name has a word that STARTS with "test"
//     ("test-mun-2yfzg", "TestMUN7", "Test Conference"), or
//   - a whole word "qa" or "demo" ("QA MUN", "demo-conference").
// "Contest", "Protest", "Attestation" do not match (the word must start with
// "test"). Checked on 23 Sep 2026 against every public conference: it hides
// exactly test-mun-2yfzg and testmun7-fqrry.

export interface ListableConference {
  slug?: string | null;
  full_name?: string | null;
  is_demo?: boolean | null;
}

const TEST_WORD = /(^|[^a-z0-9])(test|qa(?![a-z])|demo(?![a-z]))/i;

/** True for a conference that exists to try the product, not to be attended. */
export function isTestConference(c: ListableConference): boolean {
  if (c.is_demo) return true;
  return TEST_WORD.test(c.slug ?? '') || TEST_WORD.test(c.full_name ?? '');
}

/** A public conference that a discovery surface may list. */
export function isListedConference(c: ListableConference): boolean {
  return !!c.slug && !isTestConference(c);
}

const READ_PAGE = 1000;

/**
 * Every row of a read, not the first 1,000: the database never answers more than 1,000 rows at
 * once and says nothing about the rest (22 Dec 2026: 336 conferences were missing from Explore,
 * the A to Z list and the country pages). `page` asks for one range and must sort by something
 * unique last. The first two pages go together, so a list just over the line costs no extra wait.
 */
export async function readAllRows<T>(
  page: (from: number, to: number) => PromiseLike<{ data: unknown; error: unknown }>,
): Promise<{ data: T[]; error: unknown }> {
  const ask = (n: number) => page(n * READ_PAGE, (n + 1) * READ_PAGE - 1);
  const first = await Promise.all([ask(0), ask(1)]);
  const rows: T[] = [];
  for (const r of first) {
    if (r.error) return { data: [], error: r.error };
    rows.push(...((r.data as T[]) ?? []));
  }
  for (let n = 2; rows.length === n * READ_PAGE && n < 20; n++) {
    const r = await ask(n);
    if (r.error) return { data: [], error: r.error };
    rows.push(...((r.data as T[]) ?? []));
  }
  return { data: rows, error: null };
}
