import type { Page, Response, TestInfo } from '@playwright/test';

// The Primo sandbox sometimes answers a record or search request with HTTP 200 and no records:
// `"info": { "total": 0 }, "docs": []`. The page then shows "Record cannot be displayed", the
// add-on never renders, and whichever test is running fails. The next load usually works, so
// gotoPrimo() reloads when that happens. See BZ-11325.

/** The request that brings the page's records: `/pnxs/<context>/<docid>` or the search `/pnxs?q=…`. */
const RECORDS_REQUEST = /\/primaws\/rest\/pub\/pnxs(\/[^/?]+\/[^/?]+)?(\?|$)/;

/** Loads per page, counting the first. */
const MAX_LOADS = 3;

/** How long to wait for the records request after starting a load. */
const RECORDS_TIMEOUT = 30_000;

/** Test annotation added for each reload, so the report shows how often the sandbox does this. */
export const RELOAD_ANNOTATION = 'primo-empty-record-reloaded';

/**
 * True only for Primo's empty answer: a 200 JSON body with an empty `docs` list and no `pnx`.
 * A record has `pnx` and search results have `docs` entries. Anything else, such as an error
 * status, isn't this problem, so the test goes on and fails on its own terms.
 */
async function isEmptyRecords(response: Response): Promise<boolean> {
  if (response.status() !== 200) return false;
  const body = await response.json().catch(() => null);
  return Array.isArray(body?.docs) && body.docs.length === 0 && !body.pnx;
}

/**
 * Opens a Primo record or search page. If Primo answers with no records, reloads, up to
 * MAX_LOADS loads in all, then fails with a message that says so.
 */
export async function gotoPrimo(page: Page, testInfo: TestInfo, url: string, name: string) {
  for (let load = 1; load <= MAX_LOADS; load++) {
    const records = page.waitForResponse(response => RECORDS_REQUEST.test(response.url()), {
      timeout: RECORDS_TIMEOUT,
    });
    // Without this, a load that fails before the records request would leave `records`
    // rejecting unhandled.
    records.catch(() => {});

    await page.goto(url);

    let response: Response;
    try {
      response = await records;
    } catch {
      throw new Error(
        `Primo's records request (/primaws/rest/pub/pnxs) never came within ` +
          `${RECORDS_TIMEOUT / 1000} s of opening ${name}. Has Primo changed the request?`
      );
    }
    if (!(await isEmptyRecords(response))) return;

    if (load < MAX_LOADS) {
      const description = `${name}: Primo returned no records on load ${load}, reloading`;
      testInfo.annotations.push({ type: RELOAD_ANNOTATION, description });
      console.warn(`[e2e] ${testInfo.title}: ${description}`);
    }
  }
  throw new Error(
    `Primo returned no records for ${name} on all ${MAX_LOADS} loads ` +
      `(HTTP 200 with "docs": []). The sandbox search backend came back empty; ` +
      `this isn't an add-on failure. Try again later.`
  );
}
