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

// Locators are grouped by where the element is on the page, one builder per area:
//   buttonLocators(root)     the add-on's buttons, in the button slot or one campus row of it
//   stackMenuLocators(page)  the open stack menu, in an overlay at the end of <body>
//   primoLocators(record)    Primo's own elements in the record, which the add-on hides
//   coverLocators(record)    the add-on's journal cover, in the cover slot
// addonLocators() combines them into one flat set. Names start with their area (stack…,
// primo…, cover…), and plural names can match several elements.

/** Primo's PDF and HTML link icons. Only Primo's own direct links get them. */
const PRIMO_LINK_ICONS = 'primo-pdf-icon, primo-html-icon';

/** The add-on's CDK overlay container on document.body (tagged .ti-scope). */
const stackMenuOverlay = (page: Page) => page.locator('.cdk-overlay-container.ti-scope');

/**
 * The add-on's buttons inside `root`: the whole button slot, or one campus row.
 */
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
 * The open stack menu. It renders in an overlay at the end of <body>, outside every record, so
 * these locators are page-level: there's only one menu open at a time.
 */
function stackMenuLocators(page: Page) {
  return {
    /** Options in the open stack menu. Click `stackMenuToggle` first. */
    stackMenuOptions: stackMenuOverlay(page).getByRole('menuitem'),
  };
}

/**
 * Primo's own elements in `record`. The add-on hides them when it replaces what they show.
 */
function primoLocators(record: Locator) {
  return {
    /**
     * Primo's availability block (nde-online-availability), outside the add-on's slot. While the
     * add-on renders its own buttons it hides this block, so the record has no duplicate buttons.
     */
    primoOnlineAvailability: record.locator('nde-online-availability').first(),
    /**
     * Primo's record image (nde-record-image). The add-on hides it with display: none while it
     * shows a journal cover in its place.
     */
    primoRecordImage: record.locator('nde-record-image').first(),
  };
}

/**
 * The add-on's journal cover in `record`, which renders in its own slot before Primo's image.
 */
function coverLocators(record: Locator) {
  // Named after the add-on's position like the button slot, e.g.
  // nde-record-image-before-from-remote-0, so match on the prefix.
  const coverSlot = record
    .locator('xpath=.//*[starts-with(local-name(), "nde-record-image-before")]')
    .first();

  return {
    /** The slot the NDE shell gives the add-on just before Primo's record image. */
    coverSlot,
    /**
     * The journal cover image. The add-on hides covers whose URL contains "default", so mock a
     * journal with `coverImageUrl: COVER_URL` (test-data/journal.ts) to show one.
     */
    coverImage: coverSlot.locator('img.journal-cover-img'),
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
  const stackContainer = slot.locator('.ti-stack-options-container');

  return {
    // Button slot
    slot,
    ...buttonLocators(slot),
    /** Rendered for the no-stack view option. */
    noStackContainer: slot.locator('.ti-no-stack-container'),
    /** Rendered for the single-stack and stack-plus-browzine view options. */
    stackContainer,
    /** The rows of buttons, one per campus, in campus order. */
    rows,
    /** The button locators scoped to one row (0 = the first campus shown). */
    row: (index: number) => buttonLocators(rows.nth(index)),

    // Stack menu overlay
    ...stackMenuLocators(page),
    /**
     * Primo's direct links (Ex Libris Quick Links and Primo's Unpaywall links) copied into the
     * stack, as main button or menu option, so this spans the slot and the menu overlay. Their
     * labels can match LibKey's ("Download PDF"), so they are found by the Primo PDF/HTML icon
     * only they get. The icon doesn't tell the two sources apart.
     */
    stackQuickLinks: stackContainer
      .locator(PRIMO_LINK_ICONS)
      .or(stackMenuOverlay(page).locator(PRIMO_LINK_ICONS)),

    // Primo's own elements, and the cover slot
    ...primoLocators(record),
    ...coverLocators(record),
  };
}
