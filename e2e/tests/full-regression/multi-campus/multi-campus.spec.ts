import type { Locator, Page } from '@playwright/test';
import {
  BASE_CONFIG,
  CAMPUSES,
  SCENARIOS,
  campusKeys,
  type AddonConfig,
} from '../../../test-data/addon-configs';
import { articleResponse } from '../../../test-data/article';
import { libraryIdOf } from '../../../helpers/third-iron-api';
import { test, expect } from '../../../helpers/test';

// Plan cases MC-01 to MC-11. They need an add-on build with multi-campus rows (BZ-11023).
// Views can rename buttons in Alma, so these check each label's campus prefix, not its text.

const [NTK, VSCHT, UOCHB] = CAMPUSES;

/** An article with no Third Iron links: no PDF, no article link, so no BrowZine button either. */
const ARTICLE_WITHOUT_LINKS = articleResponse({ fullTextFile: '', contentLocation: '' });

const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const startsWith = (prefix: string) => new RegExp(`^\\s*${escapeRegExp(prefix)} `);

/** Waits for at least one label, then checks that every label starts with the prefix. */
async function expectEachPrefixed(labels: Locator, prefix: string) {
  await expect(labels.first()).toBeVisible();
  for (const label of await labels.all()) {
    await expect(label).toHaveText(startsWith(prefix));
  }
}

/** Records the library ID and API key of each Third Iron article lookup. */
function captureArticleLookups(page: Page) {
  const lookups: { libraryId: string; apiKey: string | null }[] = [];
  page.on('request', request => {
    const url = new URL(request.url());
    if (url.hostname === 'public-api.thirdiron.com' && url.pathname.includes('/articles/doi/')) {
      lookups.push({ libraryId: libraryIdOf(url), apiKey: url.searchParams.get('access_token') });
    }
  });
  return lookups;
}

/** Collects the add-on's config warnings, which it logs to the console as "[TI-NDE] …". */
function captureConfigWarnings(page: Page) {
  const warnings: string[] = [];
  page.on('console', message => {
    if (message.type() === 'warning' && message.text().startsWith('[TI-NDE]')) {
      warnings.push(message.text());
    }
  });
  return warnings;
}

/** A config with the given keys left out, e.g. a campus missing its API key. */
const without = (config: AddonConfig, ...keys: string[]): AddonConfig =>
  Object.fromEntries(Object.entries(config).filter(([key]) => !keys.includes(key)));

test.describe('Full Regression > Multi-campus', () => {
  test(
    'two fully configured campuses each get a row, with every label prefixed',
    { annotation: { type: 'QaseID', description: '281' } },
    async ({ addon }) => {
      await addon.mockApis();
      await addon.useConfig(SCENARIOS.twoCampusNoStack);
      await addon.gotoRecord();

      await expect(addon.rows).toHaveCount(2);
      await expectEachPrefixed(addon.row(0).buttonLabels, NTK.prefix);
      await expectEachPrefixed(addon.row(1).buttonLabels, VSCHT.prefix);
    }
  );

  test(
    'rows follow the campus order in the config, not prefix, library ID or response order',
    { annotation: { type: 'QaseID', description: '293' } },
    async ({ addon }) => {
      // VSCHT is campus 1 and NTK campus 2, so the config order matches neither the prefixes'
      // alphabetical order (NTK, UOCHB, VSCHT) nor the library IDs' order (222, 333, 444).
      const configOrder = [VSCHT, NTK, UOCHB];
      // The answers arrive in reverse config order, all well within the 8 s max wait.
      await addon.mockApis({
        articlesByLibrary: {
          [VSCHT.libraryId]: { delayMs: 2_000 },
          [NTK.libraryId]: { delayMs: 1_000 },
        },
      });
      await addon.useConfig({
        ...BASE_CONFIG,
        ...campusKeys(1, VSCHT),
        ...campusKeys(2, NTK),
        ...campusKeys(3, UOCHB),
      });
      await addon.gotoRecord();

      await expect(addon.rows).toHaveCount(3);
      for (const [index, campus] of configOrder.entries()) {
        await expectEachPrefixed(addon.row(index).buttonLabels, campus.prefix);
      }
    }
  );

  test(
    "each campus's lookup uses its own library ID and API key",
    { annotation: { type: 'QaseID', description: '282' } },
    async ({ addon, page }) => {
      const lookups = captureArticleLookups(page);
      await addon.mockApis();
      await addon.useConfig(SCENARIOS.twoCampusNoStack);
      await addon.gotoRecord();

      await expect(addon.rows).toHaveCount(2);
      expect(lookups).toEqual(
        expect.arrayContaining([
          { libraryId: NTK.libraryId, apiKey: NTK.apiKey },
          { libraryId: VSCHT.libraryId, apiKey: VSCHT.apiKey },
        ])
      );
      for (const { libraryId, apiKey } of lookups) {
        const campus = CAMPUSES.find(c => c.libraryId === libraryId);
        expect(apiKey, `API key sent to library ${libraryId}`).toBe(campus?.apiKey);
      }
    }
  );

  test(
    'a campus with no Third Iron content gets a prefixed row of Primo links only',
    { annotation: { type: 'QaseID', description: '283' } },
    async ({ addon }) => {
      // Needs a record with Primo online links; without them campus 2 has nothing to show.
      await addon.mockApis({
        articlesByLibrary: { [VSCHT.libraryId]: { json: ARTICLE_WITHOUT_LINKS } },
      });
      await addon.useConfig(SCENARIOS.twoCampusNoStack);
      await addon.gotoRecord();

      await expect(addon.rows).toHaveCount(2);
      await expectEachPrefixed(addon.row(0).buttonLabels, NTK.prefix);
      await expect(addon.row(1).buttonLabels).toHaveCount(0);
      await expect(addon.row(1).stackMainButtons).toHaveCount(1);
      await expectEachPrefixed(addon.row(1).stackMainButtons, VSCHT.prefix);
    }
  );

  test(
    'a partly configured campus is skipped, with a console warning',
    { annotation: { type: 'QaseID', description: '284' } },
    async ({ addon, page }) => {
      const warnings = captureConfigWarnings(page);
      await addon.mockApis();
      await addon.useConfig(without(SCENARIOS.threeCampusNoStack, 'campus3LabelPrefix'));
      await addon.gotoRecord();

      await expect(addon.rows).toHaveCount(2);
      await expectEachPrefixed(addon.row(0).buttonLabels, NTK.prefix);
      await expectEachPrefixed(addon.row(1).buttonLabels, VSCHT.prefix);
      expect(warnings).toContainEqual(expect.stringContaining('Skipping campus 3'));
      expect(warnings).toContainEqual(expect.stringContaining('campus3LabelPrefix'));
    }
  );

  test(
    'fewer than two complete campuses falls back to single-campus mode with no prefixes',
    { annotation: { type: 'QaseID', description: '285' } },
    async ({ addon, page }) => {
      const warnings = captureConfigWarnings(page);
      await addon.mockApis();
      await addon.useConfig(without(SCENARIOS.twoCampusNoStack, 'campus2ApiKey'));
      await addon.gotoRecord();

      await expect(addon.rows).toHaveCount(1);
      await expect(addon.buttonLabels.first()).toBeVisible();
      for (const label of await addon.buttonLabels.all()) {
        await expect(label).not.toHaveText(startsWith(NTK.prefix));
      }
      expect(warnings).toContainEqual(expect.stringContaining('Using single-campus mode'));
    }
  );

  test(
    'a campus after a numbering gap is ignored',
    { annotation: { type: 'QaseID', description: '286' } },
    async ({ addon, page }) => {
      const warnings = captureConfigWarnings(page);
      const lookups = captureArticleLookups(page);
      await addon.mockApis();
      await addon.useConfig({ ...BASE_CONFIG, ...campusKeys(1), ...campusKeys(3) });
      await addon.gotoRecord();

      // Campus 3 is ignored, which leaves one campus: single-campus mode, unprefixed.
      await expect(addon.rows).toHaveCount(1);
      await expect(addon.buttonLabels.first()).toBeVisible();
      await expect(addon.buttonLabels.first()).not.toHaveText(startsWith(NTK.prefix));
      expect(warnings).toContainEqual(expect.stringContaining('Ignoring campus 3'));
      expect(lookups.map(lookup => lookup.libraryId)).not.toContain(UOCHB.libraryId);
    }
  );

  test(
    'Stack + BrowZine shows one stack and one prefixed BrowZine button per campus',
    { annotation: { type: 'QaseID', description: '287' } },
    async ({ addon }) => {
      await addon.mockApis();
      await addon.useConfig(SCENARIOS.twoCampusStackPlusBrowzine);
      await addon.gotoRecord();

      await expect(addon.stackContainer).toHaveCount(2);
      for (const [index, campus] of [NTK, VSCHT].entries()) {
        const row = addon.row(index);
        await expect(row.stackMainButtons).toHaveCount(1);
        await expectEachPrefixed(row.stackMainButtons, campus.prefix);
        await expect(row.browzineButtons).toHaveCount(1);
        await expectEachPrefixed(row.buttonLabels, campus.prefix);
      }
    }
  );

  test(
    'Single Stack shows one stack per campus and no separate BrowZine buttons',
    { annotation: { type: 'QaseID', description: '288' } },
    async ({ addon }) => {
      await addon.mockApis();
      await addon.useConfig(SCENARIOS.twoCampusSingleStack);
      await addon.gotoRecord();

      await expect(addon.stackContainer).toHaveCount(2);
      await expect(addon.browzineButtons).toHaveCount(0);
      for (const [index, campus] of [NTK, VSCHT].entries()) {
        await expect(addon.row(index).stackMainButtons).toHaveCount(1);
        await expectEachPrefixed(addon.row(index).stackMainButtons, campus.prefix);
      }

      // The menu's links carry the campus prefix too.
      await addon.row(1).stackMenuToggle.click();
      await expectEachPrefixed(addon.stackMenuOptions, VSCHT.prefix);
    }
  );

  test(
    'a campus slower than the 8 s max wait is dropped, and the others render',
    { annotation: { type: 'QaseID', description: '289' } },
    async ({ addon, page }) => {
      await addon.mockApis({ articlesByLibrary: { [VSCHT.libraryId]: { delayMs: 10_000 } } });
      await addon.useConfig(SCENARIOS.twoCampusNoStack);
      await addon.gotoRecord();
      // Start waiting after gotoRecord(): it can wait and reload when Primo returns no records,
      // which would use up this timeout. Campus 2's response is delayed 10 s, so it can't arrive
      // before this wait starts.
      const lateResponse = page.waitForResponse(
        response => libraryIdOf(response.url()) === VSCHT.libraryId,
        { timeout: 20_000 }
      );

      await expect(addon.rows).toHaveCount(1);
      await expectEachPrefixed(addon.row(0).buttonLabels, NTK.prefix);

      // Campus 2's answer arrives after the render and must not add a row.
      await lateResponse;
      await page.waitForTimeout(1_000);
      await expect(addon.rows).toHaveCount(1);
    }
  );

  test(
    'campuses that fall back to Unpaywall share one Unpaywall request per DOI',
    { annotation: { type: 'QaseID', description: '290' } },
    async ({ addon, page }) => {
      let unpaywallRequests = 0;
      page.on('request', request => {
        if (new URL(request.url()).hostname === 'api.unpaywall.org') unpaywallRequests++;
      });
      // Campus 1 keeps its links so a row renders once every campus has settled; campuses 2 and 3
      // have none and fall back to Unpaywall. The mock's Unpaywall 404 is a final answer.
      const unpaywallFallback = {
        json: articleResponse({ fullTextFile: '', contentLocation: '', unpaywallUsable: true }),
      };
      await addon.mockApis({
        articlesByLibrary: {
          [VSCHT.libraryId]: unpaywallFallback,
          [UOCHB.libraryId]: unpaywallFallback,
        },
      });
      await addon.useConfig({
        ...SCENARIOS.threeCampusNoStack,
        articlePDFDownloadViaUnpaywallEnabled: 'true',
      });
      await addon.gotoRecord();

      await expectEachPrefixed(addon.row(0).buttonLabels, NTK.prefix);
      expect(unpaywallRequests).toBe(1);
    }
  );
});
