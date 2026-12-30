import { BASE_CONFIG } from '../../../test-data/addon-configs';
import { ARTICLE } from '../../../test-data/article';
import { LABELS } from '../../../helpers/addon-locators';
import { test, expect } from '../../../helpers/test';

test.describe('Full Regression > Automation ReOrg > Clicks and navigation', () => {
  test(
    'User can click "Download PDF" on an article record',
    {
      annotation: { type: 'QaseID', description: '194' },
    },
    async ({ addon }) => {
      // The default article has a PDF, so No Stack (BASE_CONFIG) shows Download PDF.
      await addon.mockApis();
      await addon.useConfig(BASE_CONFIG);
      await addon.gotoRecord();

      const downloadPdf = addon.buttonLabels.filter({ hasText: LABELS.pdf });
      await expect(downloadPdf).toBeVisible();

      // The PDF opens in a new tab. mockApis() answers the fixture URL with a blank page.
      await addon.expectNewTab(downloadPdf, ARTICLE.fullTextFile);
    }
  );
});
