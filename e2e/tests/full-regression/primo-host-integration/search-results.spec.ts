import { BASE_CONFIG } from '../../../test-data/addon-configs';
import { articleResponse } from '../../../test-data/article';
import { LABELS } from '../../../helpers/addon-locators';
import { test, expect } from '../../../helpers/test';

// E2E_SEARCH_URL names these two DOIs and sorts by title, so record 0 and record 1 are fixed.
const RECORD_0 = { doi: '10.5194/gmd-12-2915-2019', title: /AtmoSwing/ };
const RECORD_1 = { doi: '10.1186/s13021-021-00191-6', title: /Changes of lake/ };

test.describe('Full Regression > Automation ReOrg > Primo host integration', () => {
  test(
    'Each record on a search results page gets its own LibKey buttons',
    {
      annotation: { type: 'QaseID', description: '234' },
    },
    async ({ addon, page }) => {
      await addon.mockApis({
        articlesByDoi: {
          [RECORD_0.doi]: articleResponse({ doi: RECORD_0.doi }),
          // No PDF, so this record gets only the article link.
          [RECORD_1.doi]: articleResponse({ doi: RECORD_1.doi, fullTextFile: '' }),
        },
      });
      await addon.useConfig(BASE_CONFIG);
      await addon.gotoSearch();

      // If the sandbox data changes, fail here with a clear message rather than on the buttons.
      const records = page.locator('nde-search-result-item-container');
      await expect(records, 'E2E_SEARCH_URL should return its two records').toHaveCount(2);
      await expect(records.nth(0)).toContainText(RECORD_0.title);
      await expect(records.nth(1)).toContainText(RECORD_1.title);

      const first = addon.record(0);
      await expect(first.buttonLabels.first()).toHaveText(LABELS.pdf);

      const second = addon.record(1);
      await expect(second.buttonLabels.first()).toHaveText(LABELS.articleLink);
      await expect(second.buttonLabels.filter({ hasText: LABELS.pdf })).toHaveCount(0);
    }
  );
});
