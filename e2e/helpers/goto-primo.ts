import type { Page, Response, TestInfo } from '@playwright/test';

// The Primo sandbox sometimes answers a record or search request with HTTP 200 and no records:
// `"info": { "total": 0 }, "docs": []`. The page then shows "Record cannot be displayed", the
// add-on never renders, and whichever test is running fails. A later load usually works, so
// gotoPrimo() waits and reloads when that happens. See BZ-11325.

/** The request that brings the page's records: `/pnxs/<context>/<docid>` or the search `/pnxs?q=…`. */
const RECORDS_REQUEST = /\/primaws\/rest\/pub\/pnxs(\/[^/?]+\/[^/?]+)?(\?|$)/;

/**
 * How long to wait before each reload. In a bad stretch the sandbox stays empty for a while, and
 * reloads a second or two apart all came back empty, so each wait is longer than the last. The
 * number of entries is the number of reloads.
 */
const RELOAD_DELAYS = [5_000, 15_000, 30_000];

/** Loads per page, counting the first. */
const MAX_LOADS = RELOAD_DELAYS.length + 1;

/** Time added to the test's timeout for each reload, on top of its wait, for the load itself. */
const RELOAD_ALLOWANCE = 20_000;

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
 * Opens a Primo record or search page. If Primo answers with no records, waits and reloads, up
 * to MAX_LOADS loads in all, then fails with a message that says so. Each reload extends the
 * test's timeout by its wait plus RELOAD_ALLOWANCE, so the waits don't use up the test's own time.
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
      const delay = RELOAD_DELAYS[load - 1];
      const description = `${name}: Primo returned no records on load ${load}, reloading in ${delay / 1000} s`;
      testInfo.annotations.push({ type: RELOAD_ANNOTATION, description });
      console.warn(`[e2e] ${testInfo.title}: ${description}`);
      // A timeout of 0 means no limit (--debug, --timeout=0), so leave it alone.
      if (testInfo.timeout > 0) testInfo.setTimeout(testInfo.timeout + delay + RELOAD_ALLOWANCE);
      await page.waitForTimeout(delay);
    }
  }
  throw new Error(
    `Primo returned no records for ${name} on all ${MAX_LOADS} loads ` +
      `(HTTP 200 with "docs": []). The sandbox search backend came back empty; ` +
      `this isn't an add-on failure. Try again later.`
  );
}
