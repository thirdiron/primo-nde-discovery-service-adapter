// Add-on configs served to the add-on in place of the config.json uploaded to Alma.
//
// Each scenario is a complete config, so results never depend on what is currently uploaded
// for the view. Primo delivers every value as a string, flags included ("true", not true),
// so these do the same. See src/app/services/config.service.ts for what each key controls.

export type AddonConfig = Record<string, string>;

export const BASE_CONFIG: AddonConfig = {
  apiKey: 'e2e-test-key',
  libraryId: '222',
  viewOption: 'no-stack',
  articlePDFDownloadLinkEnabled: 'true',
  articleLinkEnabled: 'true',
  showFormatChoice: 'false',
  articleRetractionWatchEnabled: 'true',
  articleExpressionOfConcernEnabled: 'true',
  problematicJournalEnabled: 'true',
  journalBrowZineWebLinkTextEnabled: 'true',
  articleBrowZineWebLinkTextEnabled: 'true',
  journalCoverImagesEnabled: 'true',
  documentDeliveryFulfillmentEnabled: 'false',
  showLinkResolverLinkOnArticles: 'true',
  showLinkResolverLinkOnJournals: 'true',
  enableLinkOptimizer: 'false',
  printRecordsIntegrationEnabled: 'false',
  unpaywallEmailAddressKey: 'e2e@example.org',
  articlePDFDownloadViaUnpaywallEnabled: 'false',
  articleLinkViaUnpaywallEnabled: 'false',
  articleAcceptedManuscriptPDFViaUnpaywallEnabled: 'false',
  articleAcceptedManuscriptArticleLinkViaUnpaywallEnabled: 'false',
};

// Multi-campus: up to 3 campuses, each with a library ID, an API key and a label prefix.
// Campus 1 keeps BASE_CONFIG's library and key, so the article mocks for 222 still apply.
export const CAMPUSES = [
  { libraryId: BASE_CONFIG['libraryId'], apiKey: BASE_CONFIG['apiKey'], prefix: 'NTK:' },
  { libraryId: '333', apiKey: 'e2e-campus-2-key', prefix: 'VSCHT:' },
  { libraryId: '444', apiKey: 'e2e-campus-3-key', prefix: 'UOCHB:' },
] as const;

export type Campus = (typeof CAMPUSES)[number];

/**
 * The config keys for one campus: `libraryId`, `apiKey` and `campusLabelPrefix` for campus 1,
 * `campus<n>LibraryId`, `campus<n>ApiKey` and `campus<n>LabelPrefix` for campuses 2 and 3.
 * By default slot n holds CAMPUSES[n - 1]; pass `campus` to put another campus in that slot.
 */
export function campusKeys(slot: 1 | 2 | 3, campus: Campus = CAMPUSES[slot - 1]): AddonConfig {
  const { libraryId, apiKey, prefix } = campus;
  return slot === 1
    ? { libraryId, apiKey, campusLabelPrefix: prefix }
    : {
        [`campus${slot}LibraryId`]: libraryId,
        [`campus${slot}ApiKey`]: apiKey,
        [`campus${slot}LabelPrefix`]: prefix,
      };
}

const TWO_CAMPUSES: AddonConfig = { ...BASE_CONFIG, ...campusKeys(1), ...campusKeys(2) };

export const SCENARIOS = {
  // "Read Article" only appears next to "Download PDF" when showFormatChoice is on.
  noStackWithFormatChoice: { ...BASE_CONFIG, showFormatChoice: 'true' },
  noStackPdfLinkDisabled: { ...BASE_CONFIG, articlePDFDownloadLinkEnabled: 'false' },
  noStackRetractionDisabled: { ...BASE_CONFIG, articleRetractionWatchEnabled: 'false' },
  stackPlusBrowzineBase: { ...BASE_CONFIG, viewOption: 'stack-plus-browzine' },
  // With the link optimizer on, Primo's Quick Links are left out of the stack.
  stackPlusBrowzineLinkOptimizer: {
    ...BASE_CONFIG,
    viewOption: 'stack-plus-browzine',
    enableLinkOptimizer: 'true',
  },

  // multi-campus scenarios
  twoCampusNoStack: TWO_CAMPUSES,
  threeCampusNoStack: { ...TWO_CAMPUSES, ...campusKeys(3) },
  twoCampusStackPlusBrowzine: { ...TWO_CAMPUSES, viewOption: 'stack-plus-browzine' },
  twoCampusSingleStack: { ...TWO_CAMPUSES, viewOption: 'single-stack' },
} satisfies Record<string, AddonConfig>;
