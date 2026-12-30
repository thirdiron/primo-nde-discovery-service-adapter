import type { Page } from '@playwright/test';
import { BASE_CONFIG } from '../../../test-data/addon-configs';
import { ARTICLE, articleResponse } from '../../../test-data/article';
import { LABELS } from '../../../helpers/addon-locators';
import { test, expect, type AddonHarness } from '../../../helpers/test';

// E2E_SEARCH_URL names these two DOIs and sorts by title, so record 0 and record 1 are fixed.
const RECORD_0 = { index: 0, doi: '10.5194/gmd-12-2915-2019', title: /AtmoSwing/ };
const RECORD_1 = { index: 1, doi: '10.1186/s13021-021-00191-6', title: /Changes of lake/ };

type SearchRecord = typeof RECORD_0;
type RecordLocators = ReturnType<AddonHarness['record']>;

const WITH_PDF = { json: articleResponse({ doi: RECORD_0.doi }) };
// No PDF, so this record gets only the article link.
const ARTICLE_LINK_ONLY = { json: articleResponse({ doi: RECORD_1.doi, fullTextFile: '' }) };
const NO_MATCH = { status: 404 };

const recordContainers = (page: Page) => page.locator('nde-search-result-item-container');

/**
 * Checks that the page is the results list with its two records. If the sandbox data changes,
 * this fails with a clear message rather than on the buttons.
 */
async function expectResultsList(page: Page) {
  await expect(page).toHaveURL(/\/nde\/search\?/);
  const records = recordContainers(page);
  await expect(records, 'E2E_SEARCH_URL should return its two records').toHaveCount(2);
  await expect(records.nth(0)).toContainText(RECORD_0.title);
  await expect(records.nth(1)).toContainText(RECORD_1.title);
}

/**
 * Waits until `record` is the only one on the page, so later checks can't read the results list's
 * buttons or run before the page has moved to this record.
 */
async function expectFullRecord(page: Page, record: SearchRecord) {
  await expect(page).toHaveURL(/\/nde\/fulldisplay\?/);
  await expect(recordContainers(page)).toHaveCount(1);
  await expect(recordContainers(page)).toContainText(record.title);
}

/** Opens a record's full record page from the results list by clicking its title. */
async function openFullRecord(page: Page, record: SearchRecord) {
  await recordContainers(page).nth(record.index).locator('a.record-title').click();
  await expectFullRecord(page, record);
}

/**
 * Steps from one full record to the next or previous search result with Primo's arrows, which
 * show on a full record opened from the results list. `record` is the one it should arrive at.
 */
async function stepToRecord(page: Page, arrow: 'next' | 'prev', record: SearchRecord) {
  await page.locator(`[data-qa="${arrow}_record"]`).click();
  await expectFullRecord(page, record);
}

async function expectPdfButton(record: RecordLocators) {
  await expect(record.buttonLabels.first()).toHaveText(LABELS.pdf);
  await expect(record.buttonLabels.filter({ hasText: LABELS.articleLink })).toHaveCount(0);
}

async function expectOnlyArticleLink(record: RecordLocators) {
  await expect(record.buttonLabels.first()).toHaveText(LABELS.articleLink);
  await expect(record.buttonLabels.filter({ hasText: LABELS.pdf })).toHaveCount(0);
}

async function expectNoLibKeyButtons(record: RecordLocators) {
  // The add-on hides Primo's button as soon as it starts, and restores it when there's no match.
  // So once the add-on has loaded into the slot, which gives the slot its ti-scope class, a visible
  // Primo button means it has finished. Allow much less than its 8 s fallback (MAX_WAIT_MS), which
  // also restores the button.
  await expect(record.slot).toHaveClass(/ti-scope/);
  await expect(record.primoOnlineAvailability).toBeVisible({ timeout: 3_000 });
  await expect(record.rows).toHaveCount(0);
  await expect(record.buttonLabels).toHaveCount(0);
}

test.describe('Full Regression > Automation ReOrg > Primo host integration', () => {
  test(
    'Each record on a search results page gets its own LibKey buttons',
    {
      annotation: { type: 'QaseID', description: '234' },
    },
    async ({ addon, page }) => {
      await addon.mockApis({
        articlesByDoi: { [RECORD_0.doi]: WITH_PDF, [RECORD_1.doi]: ARTICLE_LINK_ONLY },
      });
      await addon.useConfig(BASE_CONFIG);
      await addon.gotoSearch();
      await expectResultsList(page);

      await expectPdfButton(addon.record(0));
      await expectOnlyArticleLink(addon.record(1));
    }
  );

  test(
    'Clicking a LibKey button on the results list opens the link without opening the full record',
    {
      annotation: { type: 'QaseID', description: '235' },
    },
    async ({ addon, page }) => {
      await addon.mockApis();
      await addon.useConfig(BASE_CONFIG);
      await addon.gotoSearch();
      await expectResultsList(page);

      const downloadPdf = addon.record(0).buttonLabels.filter({ hasText: LABELS.pdf });
      await addon.expectNewTab(downloadPdf, ARTICLE.fullTextFile);

      // The original tab hasn't moved to the full record.
      await expectResultsList(page);
    }
  );

  // Each test below opens the other record first, then steps to its own with Primo's arrows. Primo
  // keeps the add-on on the page and swaps the record under it, so a button left over from the
  // first record would show.
  test(
    'User sees the correct LibKey button on a record with a PDF link after moving between records',
    {
      annotation: { type: 'QaseID', description: '223' },
    },
    async ({ addon, page }) => {
      await addon.mockApis({
        articlesByDoi: { [RECORD_0.doi]: WITH_PDF, [RECORD_1.doi]: ARTICLE_LINK_ONLY },
      });
      await addon.useConfig(BASE_CONFIG);
      await addon.gotoSearch();
      await expectResultsList(page);

      await openFullRecord(page, RECORD_1);
      await expectOnlyArticleLink(addon.record(0));

      await stepToRecord(page, 'prev', RECORD_0);
      await expectPdfButton(addon.record(0));
    }
  );

  test(
    'User sees the correct LibKey button on a record with an article link after moving between records',
    {
      annotation: { type: 'QaseID', description: '224' },
    },
    async ({ addon, page }) => {
      await addon.mockApis({
        articlesByDoi: { [RECORD_0.doi]: WITH_PDF, [RECORD_1.doi]: ARTICLE_LINK_ONLY },
      });
      await addon.useConfig(BASE_CONFIG);
      await addon.gotoSearch();
      await expectResultsList(page);

      await openFullRecord(page, RECORD_0);
      await expectPdfButton(addon.record(0));

      await stepToRecord(page, 'next', RECORD_1);
      await expectOnlyArticleLink(addon.record(0));
    }
  );

  test(
    "A record with no Third Iron match does not show another record's LibKey button after moving between records",
    {
      annotation: { type: 'QaseID', description: '225' },
    },
    async ({ addon, page }) => {
      await addon.mockApis({
        articlesByDoi: { [RECORD_0.doi]: WITH_PDF, [RECORD_1.doi]: NO_MATCH },
      });
      await addon.useConfig(BASE_CONFIG);
      await addon.gotoSearch();
      await expectResultsList(page);

      await openFullRecord(page, RECORD_0);
      await expectPdfButton(addon.record(0));

      await stepToRecord(page, 'next', RECORD_1);
      await expectNoLibKeyButtons(addon.record(0));
    }
  );
});
