import type { Locator, Page } from '@playwright/test';

// Button labels can be renamed per view in Alma (one sandbox view shows "View Article" where
// the add-on default is "Read Article"), so patterns accept the known variants.
export const LABELS = {
  pdf: /Download PDF/i,
  articleLink: /(Read|View) Article/i,
  retraction: /Retract/i,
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
    /** The toggle that opens a stack's menu of further links. Click it before reading `menuItems`. */
    menuToggles: root.getByRole('button', { name: 'Open additional links menu' }),
    /**
     * Standalone BrowZine buttons: the no-stack button and the one beside the stack in
     * Stack + BrowZine. BrowZine links inside a stack aren't included.
     */
    browzineButtons: root.locator(
      'custom-browzine-button.ti-single-button, custom-browzine-button.ti-browzine-button-with-stack'
    ),
  };
}

/** Locators for the add-on's output on the first record on the page. */
export function addonLocators(page: Page) {
  // The NDE shell names the slot after the add-on's position, e.g.
  // nde-online-availability-before-from-remote-0, so match on the prefix.
  const slot = page
    .locator('xpath=//*[starts-with(local-name(), "nde-online-availability-before")]')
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
    /**
     * Items in the open stack menu. Angular CDK renders the menu in an overlay at the end of
     * <body>, outside the slot; the add-on tags its overlay container with `ti-scope`.
     */
    menuItems: page.locator('.cdk-overlay-container.ti-scope [role="menuitem"]'),
  };
}
