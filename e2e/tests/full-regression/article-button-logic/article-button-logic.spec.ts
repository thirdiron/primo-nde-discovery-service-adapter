import { BASE_CONFIG } from '../../../test-data/addon-configs';
import { articleResponse } from '../../../test-data/article';
import { test, expect } from '../../../helpers/test';

// Notice links live on e2e.example.org, which mockApis() answers with a blank page, so the new
// tab loads nothing external. The real notices open on LibKey.
const EOC_NOTICE_URL = 'https://e2e.example.org/expression-of-concern-notice';
const PROBLEMATIC_JOURNAL_NOTICE_URL = 'https://e2e.example.org/problematic-journal-notice';

// Both cases run on the Option 1 No Stack config (BASE_CONFIG), which has the alerts enabled.
test.describe('Full Regression > Automation ReOrg > Article button logic', () => {
  test(
    'User can view an Expression of Concern article',
    {
      annotation: { type: 'QaseID', description: '202' },
    },
    async ({ addon }) => {
      // The case searches by DOI. Like the other specs, this opens the mocked record page instead
      // (gotoRecord), so the article data comes from the fixture, not from the real DOI.
      await addon.mockApis({
        article: articleResponse({ expressionOfConcernNoticeUrl: EOC_NOTICE_URL }),
      });
      await addon.useConfig(BASE_CONFIG);
      await addon.gotoRecord();

      // Record displays in the search results; Expression of Concern option displays.
      const expressionOfConcern = addon.buttonLabels.filter({ hasText: /Expression of Concern/i });
      await expect(expressionOfConcern).toBeVisible();

      // Click the Expression of Concern; the notice displays in LibKey (a new tab).
      await addon.expectNewTab(expressionOfConcern, EOC_NOTICE_URL);
    }
  );

  test(
    'User can view a Problematic Journal article',
    {
      annotation: { type: 'QaseID', description: '203' },
    },
    async ({ addon }) => {
      // The case searches by DOI and needs a Problematic Journal subscription on the E2E library.
      // The mocked article carries the notice link the API returns for a flagged journal, so no
      // subscription is needed.
      await addon.mockApis({
        article: articleResponse({
          problematicJournalArticleNoticeUrl: PROBLEMATIC_JOURNAL_NOTICE_URL,
        }),
      });
      await addon.useConfig(BASE_CONFIG);
      await addon.gotoRecord();

      // Record displays in the search results; Problematic Journal option displays.
      const problematicJournal = addon.buttonLabels.filter({ hasText: /Problematic Journal/i });
      await expect(problematicJournal).toBeVisible();

      // Click the Problematic Journal; the notice displays in LibKey (a new tab).
      await addon.expectNewTab(problematicJournal, PROBLEMATIC_JOURNAL_NOTICE_URL);
    }
  );
});
