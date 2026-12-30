import { test as base, expect, type Locator, type Page } from '@playwright/test';
import type { AddonConfig } from '../test-data/addon-configs';
import { addonLocators } from './addon-locators';
import { gotoPrimo } from './goto-primo';
import { routeAddonConfig, type RouteOptions } from './route-addon-config';
import { mockThirdIronApis, type MockApisOptions } from './third-iron-api';

export type AddonHarness = {
  /** Serve this config to the add-on instead of the Alma one. Call before gotoRecord(). */
  useConfig(config: AddonConfig, opts?: RouteOptions): Promise<void>;
  /** Mock the Third Iron and Unpaywall APIs. Call before gotoRecord(). */
  mockApis(opts?: MockApisOptions): Promise<void>;
  /**
   * Open the article record page set in E2E_RECORD_URL. This and the other goto helpers wait and
   * reload when the Primo sandbox returns no records, up to three times (see helpers/goto-primo.ts).
   */
  gotoRecord(): Promise<void>;
  /** Open the journal record page set in E2E_JOURNAL_RECORD_URL. */
  gotoJournalRecord(): Promise<void>;
  /** Open the search results page set in E2E_SEARCH_URL. */
  gotoSearch(): Promise<void>;
  /**
   * Clicks `locator`, waits for the new tab the click opens, and checks the tab's URL. Returns
   * the tab. Call `mockApis()` first: it answers the fixtures' links with a blank page, so the
   * tab loads nothing external.
   */
  expectNewTab(locator: Locator, url: string | RegExp): Promise<Page>;
  /**
   * The locators below for record `index` on the page, counting from 0. The top-level locators
   * are record 0, so use this for the other records on a search results page.
   */
  record(index: number): ReturnType<typeof addonLocators>;
} & ReturnType<typeof addonLocators>;

type RecordUrlVar = 'E2E_RECORD_URL' | 'E2E_JOURNAL_RECORD_URL' | 'E2E_SEARCH_URL';

function recordUrl(name: RecordUrlVar): string {
  const url = process.env[name];
  if (!url) {
    throw new Error(`Set ${name} in e2e/.env (see e2e/.env.example).`);
  }
  if (url.includes('\\')) {
    throw new Error(
      `${name} contains backslashes, likely added by the shell on paste. Set it in e2e/.env.`
    );
  }
  return url;
}

/**
 * Playwright `test` with an `addon` fixture for driving the LibKey add-on inside Primo.
 * Import `test` and `expect` from here instead of from '@playwright/test'.
 */
export const test = base.extend<{ addon: AddonHarness }>({
  addon: async ({ page }, use, testInfo) => {
    const routes: { swapped: number }[] = [];
    const goto = (name: RecordUrlVar) => gotoPrimo(page, testInfo, recordUrl(name), name);

    await use({
      useConfig: async (config, opts) => {
        routes.push(await routeAddonConfig(page, config, opts));
      },
      mockApis: async opts => mockThirdIronApis(page, opts),
      gotoRecord: () => goto('E2E_RECORD_URL'),
      gotoJournalRecord: () => goto('E2E_JOURNAL_RECORD_URL'),
      gotoSearch: () => goto('E2E_SEARCH_URL'),
      expectNewTab: async (locator, url) => {
        const [tab] = await Promise.all([page.waitForEvent('popup'), locator.click()]);
        await expect(tab, 'new tab URL').toHaveURL(url);
        return tab;
      },
      record: index => addonLocators(page, index),
      ...addonLocators(page),
    });

    // A test that passed while its config was never swapped would have been testing the
    // Alma config instead, so fail it.
    if (testInfo.status === 'passed') {
      const message = 'Primo configuration request was never intercepted';
      for (const stats of routes) {
        expect(stats.swapped, message).toBeGreaterThan(0);
      }
    }
  },
});

export { expect };
