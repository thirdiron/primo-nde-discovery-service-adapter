import { SCENARIOS } from '../../../../../test-data/addon-configs';
import { LABELS } from '../../../../../helpers/addon-locators';
import { test, expect } from '../../../../../helpers/test';
import { journalResponse } from '../../../../../test-data/article';

test.describe('Full Regression > Option 1 > Stack + BrowZine Link > Link Resolver & Quick Links', () => {
  test(
    'Alma link resolver link displays on an article record that has a LibKey link',
    {
      annotation: { type: 'QaseID', description: '168' },
    },
    async ({ addon }) => {
      // Mocked article (test-data/article.ts) has a PDF, so LibKey provides "Download PDF".
      // The Alma link resolver link comes from Primo itself: the record in E2E_RECORD_URL must
      // have online availability, or "Other online options" won't render.
      await addon.mockApis();
      // stackPlusBrowzineBase has showLinkResolverLinkOnArticles = 'true'
      await addon.useConfig(SCENARIOS.stackPlusBrowzineBase);

      // navigate to the article
      await addon.gotoRecord();

      // Record displays in the search results; Download PDF dropdown displays
      await expect(addon.stackContainer).toBeVisible();
      await expect(addon.stackMainButton).toHaveText(LABELS.pdf);
      await expect(addon.stackMenuToggle).toBeVisible();

      // Click the PDF dropdown
      await addon.stackMenuToggle.click();

      // Other online options display
      await expect(addon.stackMenuOptions.filter({ hasText: LABELS.otherOptions })).toBeVisible();
    }
  );

  test(
    'Alma link resolver link displays on a journal record that has a BrowZine link',
    {
      annotation: { type: 'QaseID', description: '169' },
    },
    async ({ addon }) => {
      await addon.mockApis({ journal: journalResponse() });
      // stackPlusBrowzineBase has showLinkResolverLinkOnJournals = 'true'
      await addon.useConfig(SCENARIOS.stackPlusBrowzineBase);

      // navigate to the journal record
      await addon.gotoJournalRecord();

      // Record displays in the search results
      await expect(addon.stackContainer).toBeVisible();

      // "Available online" + "View Journal Contents" display
      // With only Primo's availability link in the stack, it's labelled "Available Online".
      await expect(addon.browzineButtonWithStack).toHaveText(/View Journal Contents/i);
      await expect(addon.stackMainButton).toHaveText(LABELS.availableOnline);
    }
  );

  test(
    'Ex Libris Quick Links are suppressed when the link optimizer is enabled',
    // related test case
    // https://app.qase.io/case/PRIMONDE-170
    {
      annotation: { type: 'QaseID', description: '170' },
    },
    async ({ addon }) => {
      // Mocked article (test-data/article.ts) has a PDF, so LibKey provides a link.
      await addon.mockApis();
      // TODO: the record in E2E_RECORD_URL has no Ex Libris Quick Links, only Primo's Unpaywall
      // link, so this doesn't yet prove a Quick Link is removed. Once stack buttons carry their
      // source, mock a Quick Link into Primo's record response and check for it by source.

      // Quick Links are only suppressed when the link optimizer is on.
      await addon.useConfig(SCENARIOS.stackPlusBrowzineLinkOptimizer);

      // navigate to the record
      await addon.gotoRecord();

      // Download PDF (LibKey) displays as the main stack button
      await expect(addon.stackContainer).toBeVisible();
      await expect(addon.stackMainButton).toHaveText(LABELS.pdf);

      // Open the stack dropdown
      await addon.stackMenuToggle.click();

      // Only "Other online options" is in the menu (showLinkResolverLinkOnArticles is on)
      await expect(addon.stackMenuOptions).toHaveCount(1);
      await expect(addon.stackMenuOptions.first()).toHaveText(LABELS.otherOptions);
      // ...and none of Primo's direct links (Quick Links, Unpaywall) appear in the stack or its menu
      await expect(addon.stackQuickLinks).toHaveCount(0);

      // Primo's own availability block, where it shows Quick Links, is hidden too
      await expect(addon.primoOnlineAvailability).toContainClass('ti-online-availability-hidden');
      await expect(addon.primoOnlineAvailability).toBeHidden();
    }
  );
});
