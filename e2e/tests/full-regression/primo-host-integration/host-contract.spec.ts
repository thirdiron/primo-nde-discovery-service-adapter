import { BASE_CONFIG } from '../../../test-data/addon-configs';
import { articleResponse } from '../../../test-data/article';
import { LABELS } from '../../../helpers/addon-locators';
import {
  ADDON_NAME,
  CONFIG_REQUEST,
  configMovedMessage,
} from '../../../helpers/route-addon-config';
import { test, expect } from '../../../helpers/test';

const ARTICLE_LOOKUP = /public-api\.thirdiron\.com\/.*\/articles\/doi\//;

test.describe('Full Regression > Automation ReOrg > Primo host integration', () => {
  // No config swap and no API mocks: this checks what Primo itself sends.
  test(
    "Primo's view configuration response still carries ndeAddons.LibKey properties and url",
    {
      annotation: { type: 'QaseID', description: '230' },
    },
    async ({ addon, page }) => {
      // Read the body as soon as it arrives: gotoRecord() may reload the page, which discards it.
      const configs: { url: string; body: any }[] = [];
      page.on('response', async response => {
        if (!CONFIG_REQUEST.test(response.url())) return;
        const body = await response.json().catch(() => null);
        if (body) configs.push({ url: response.url(), body });
      });

      await addon.gotoRecord();

      await expect
        .poll(
          () => configs.length,
          `No readable view configuration response from Primo (${CONFIG_REQUEST}). Primo may have ` +
            'moved the add-on config. Run `npm run e2e:discover` to find it.'
        )
        .toBeGreaterThan(0);
      const [{ url, body }] = configs;

      // Assert on booleans, so a failure doesn't print the config's values.
      const path = `ndeAddons.${ADDON_NAME}`;
      const libKey = body?.ndeAddons?.[ADDON_NAME];
      expect(!!libKey, configMovedMessage(path, url)).toBe(true);

      const { properties, url: addonUrl } = libKey;
      const hasProperties =
        !!properties && typeof properties === 'object' && Object.keys(properties).length > 0;
      expect(hasProperties, configMovedMessage(`${path}.properties`, url)).toBe(true);

      const hasUrl = typeof addonUrl === 'string' && addonUrl !== '';
      expect(hasUrl, configMovedMessage(`${path}.url`, url)).toBe(true);
    }
  );

  test(
    'Native Primo availability button is hidden when LibKey renders buttons',
    {
      annotation: { type: 'QaseID', description: '231' },
    },
    async ({ addon }) => {
      await addon.mockApis();
      await addon.useConfig(BASE_CONFIG);
      await addon.gotoRecord();

      await expect(addon.buttonLabels.first()).toBeVisible();
      await expect(addon.buttonLabels.first()).toHaveText(LABELS.pdf);
      // One set of buttons is one row. It can include Primo's own links, copied into the row.
      await expect(addon.rows).toHaveCount(1);

      // toBeHidden() also passes when nothing matches, so check the element exists first. If Primo
      // renames it, the add-on can't hide it and patrons see two sets of buttons.
      await expect(addon.primoOnlineAvailability).toBeAttached();
      await expect(addon.primoOnlineAvailability).toBeHidden();
    }
  );

  test(
    'Native Primo availability button is restored when Third Iron has no links for the record',
    {
      annotation: { type: 'QaseID', description: '232' },
    },
    async ({ addon, page }) => {
      let articleLookups = 0;
      page.on('response', response => {
        if (ARTICLE_LOOKUP.test(response.url())) articleLookups++;
      });

      await addon.mockApis({
        article: articleResponse({ fullTextFile: '', contentLocation: '', browzineWebLink: '' }),
      });
      await addon.useConfig(BASE_CONFIG);
      await addon.gotoRecord();

      // Primo's button also shows before the add-on loads. The add-on hides it before looking the
      // article up, so once there's a lookup, a visible button is a restored one.
      await expect
        .poll(() => articleLookups, 'the add-on should look the article up')
        .toBeGreaterThan(0);

      // The add-on also restores the button if it's still loading after 8 s (MAX_WAIT_MS). Allow much
      // less than that, so a restore that only the fallback makes fails here.
      await expect(addon.primoOnlineAvailability).toBeVisible({ timeout: 3_000 });
      await expect(addon.rows).toHaveCount(0);
      await expect(addon.buttonLabels).toHaveCount(0);
    }
  );
});
