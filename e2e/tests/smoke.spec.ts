import type { Locator } from '@playwright/test';
import { test, expect } from '../helpers/test';

/** Title of the search result that holds `slot`, read from the DOM around the slot itself. */
const recordTitleOf = (slot: Locator) =>
  slot.evaluate(
    el =>
      el.closest('nde-search-result-item-container')?.querySelector('nde-record-title')
        ?.textContent ?? ''
  );

// No config swap and no API mocks: the add-on runs with the config.json uploaded in Alma and
// live Third Iron data. This keeps the real Alma -> Primo -> add-on path covered.
// Assertions stay loose because both the Alma config and the live data can change.
test('add-on renders with the Alma config and live data', async ({ addon }) => {
  await addon.gotoRecord();

  await expect(addon.noStackContainer.or(addon.stackContainer)).toBeVisible();
});

test('add-on renders on a journal record', async ({ addon }) => {
  await addon.gotoJournalRecord();

  await expect(addon.noStackContainer.or(addon.stackContainer)).toBeVisible();
});

test.describe('search results', () => {
  test('add-on renders on the first record', async ({ addon }) => {
    await addon.gotoSearch();

    await expect(addon.noStackContainer.or(addon.stackContainer)).toBeVisible();
  });

  // E2E_SEARCH_URL names two DOIs and sorts by title, so the order is fixed (see .env.example).
  test('record index 1 targets the second record, not the first', async ({ addon, page }) => {
    await addon.gotoSearch();
    const records = page.locator('nde-search-result-item-container');
    await expect(records).toHaveCount(2);

    const second = addon.record(1);
    await expect(second.noStackContainer.or(second.stackContainer)).toBeVisible();
    expect(await recordTitleOf(second.slot)).toMatch(/Changes of lake/);
    expect(await recordTitleOf(addon.slot)).toMatch(/AtmoSwing/);
  });
});
