import { test as base, expect, type Locator } from '@playwright/test';
import type { AddonConfig } from '../test-data/addon-configs';
import { addonLocators } from './addon-locators';
import { routeAddonConfig, type RouteOptions } from './route-addon-config';
import { mockThirdIronApis } from './third-iron-api';

export type AddonHarness = {
  /** Serve this config to the add-on instead of the Alma one. Call before gotoRecord(). */
  useConfig(config: AddonConfig, opts?: RouteOptions): Promise<void>;
  /** Mock the Third Iron and Unpaywall APIs. Call before gotoRecord(). */
  mockApis(opts?: { article?: object; journal?: object }): Promise<void>;
  /** Open the article record page set in E2E_RECORD_URL. */
  gotoRecord(): Promise<void>;
  /** Open the journal record page set in E2E_JOURNAL_RECORD_URL. */
  gotoJournalRecord(): Promise<void>;
  /** Open the search results page set in E2E_SEARCH_URL. */
  gotoSearch(): Promise<void>;
  /**
   * The locators below for record `index` on the page, counting from 0. The top-level locators
   * are record 0, so use this for the other records on a search results page.
   */
  record(index: number): ReturnType<typeof addonLocators>;
  slot: Locator;
  buttonLabels: Locator;
  noStackContainer: Locator;
  stackContainer: Locator;
  stackMainButton: Locator;
  stackMenuToggle: Locator;
  stackMenuOptions: Locator;
  browzineButtonWithStack: Locator;
  primoOnlineAvailability: Locator;
  stackQuickLinks: Locator;
};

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

    await use({
      useConfig: async (config, opts) => {
        routes.push(await routeAddonConfig(page, config, opts));
      },
      mockApis: async opts => mockThirdIronApis(page, opts?.article, opts?.journal),
      gotoRecord: async () => {
        await page.goto(recordUrl('E2E_RECORD_URL'));
      },
      gotoJournalRecord: async () => {
        await page.goto(recordUrl('E2E_JOURNAL_RECORD_URL'));
      },
      gotoSearch: async () => {
        await page.goto(recordUrl('E2E_SEARCH_URL'));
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
