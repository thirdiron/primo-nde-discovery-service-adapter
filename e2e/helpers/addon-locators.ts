import type { Locator, Page } from '@playwright/test';

// Button labels can be renamed per view in Alma (one sandbox view shows "View Article" where
// the add-on default is "Read Article"), so patterns accept the known variants.
export const LABELS = {
  pdf: /Download PDF/i,
  articleLink: /(Read|View) Article/i,
  retraction: /Retract/i,
  // Primo's own availability button, re-rendered in the add-on's stack. The label comes from
  // Primo's translations: "Other online options" when the stack has other links, else "Available Online".
  otherOptions: /Other online options/i,
  availableOnline: /Available Online/i,
};

/** Locators for the add-on's buttons inside `root`: the whole slot, or one row. */
function buttonLocators(root: Locator) {
  return {
    /** Labels of the individual (non-stacked) buttons, in display order. */
    buttonLabels: root.locator('[data-testid="ti-button-text"]'),
    /**
     * The main (always visible) button of each stack. Every stack view row has one, and so does a
     * no-stack row whose Primo links render as a stack.
     */
    stackMainButtons: root.locator('.ti-dropdown-button'),
    /**
     * Arrow that opens a stack's menu of further links. Click it before reading `stackMenuOptions`.
     * In a multi-campus view each campus's toggle name starts with its prefix, so this matches
     * on part of the name.
     */
    stackMenuToggle: root.getByRole('button', { name: 'Open additional links menu' }),
    /**
     * Standalone BrowZine buttons: the no-stack button and the one beside the stack in
     * Stack + BrowZine. BrowZine links inside a stack aren't included.
     */
    browzineButtons: root.locator(
      'custom-browzine-button.ti-single-button, custom-browzine-button.ti-browzine-button-with-stack'
    ),
  };
}

/**
 * Locators for the add-on's output on one record. `recordIndex` counts records in page order
 * from 0. A full-record page has one record; a search results page has one per result.
 */
export function addonLocators(page: Page, recordIndex = 0) {
  // Primo wraps each record in nde-search-result-item-container, on search results and on the
  // full record page alike. Every record gets the slot, even one the add-on leaves empty.
  const record = page.locator('nde-search-result-item-container').nth(recordIndex);

  // The NDE shell names the slot after the add-on's position, e.g.
  // nde-online-availability-before-from-remote-0, so match on the prefix.
  const slot = record
    .locator('xpath=.//*[starts-with(local-name(), "nde-online-availability-before")]')
    .first();

  // One row per campus in a multi-campus view; a single-campus view has one row.
  const rows = slot.locator('.ti-no-stack-container, .ti-stack-options-container');

  return {
    slot,
    ...buttonLocators(slot),
    /** Rendered for the no-stack view option. */
    noStackContainer: slot.locator('.ti-no-stack-container'),
    /** Rendered for the single-stack and stack-plus-browzine view options. */
    stackContainer: slot.locator('.ti-stack-options-container'),
    /** The rows of buttons, one per campus, in campus order. */
    rows,
    /** The button locators scoped to one row (0 = the first campus shown). */
    row: (index: number) => buttonLocators(rows.nth(index)),
    /** Main (first) button of the stacked dropdown, in a single-campus stack view option. */
    stackMainButton: slot.locator('.ti-stack-options-container .ti-dropdown-button'),
    /**
     * Options in the open stacked dropdown menu. The menu is rendered in the add-on's CDK overlay
     * container on document.body (tagged .ti-scope), not inside the slot.
     */
    stackMenuOptions: page.locator('.cdk-overlay-container.ti-scope').getByRole('menuitem'),

    /** Label of the BrowZine button shown beside the stack (stack-plus-browzine view option). */
    browzineButtonWithStack: slot.locator(
      '.ti-browzine-button-with-stack [data-testid="ti-button-text"]'
    ),
    primoOnlineAvailability: record.locator('nde-online-availability').first(),
    /**
     * Primo's direct links (Ex Libris Quick Links and Primo's Unpaywall links) copied into the
     * stack, as main button or menu option. Their labels can match LibKey's ("Download PDF"), so
     * they are found by the Primo PDF/HTML icon only they get. The icon doesn't tell the two
     * sources apart.
     */
    stackQuickLinks: slot
      .locator('.ti-stack-options-container')
      .locator('primo-pdf-icon, primo-html-icon')
      .or(
        page.locator('.cdk-overlay-container.ti-scope').locator('primo-pdf-icon, primo-html-icon')
      ),
  };
}
