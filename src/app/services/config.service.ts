import { Injectable, Inject, Optional } from '@angular/core';
import { ViewOptionType } from '../shared/view-option.enum';
import { DebugLogService } from './debug-log.service';
import { CampusConfig } from '../types/campusConfig.types';

/** Hard cap on campuses per view (campus 1 plus at most 2 more), set by Product in BZ-11023. */
export const MAX_CAMPUSES = 3;

/** Multi-campus mode needs at least this many fully configured campuses. */
const MIN_MULTI_CAMPUSES = 2;

const EXTRA_CAMPUS_KEY_PATTERN = /^campus(\d+)(LibraryId|ApiKey|LabelPrefix)$/;

type CampusField = 'libraryId' | 'apiKey' | 'labelPrefix';
const CAMPUS_FIELDS: CampusField[] = ['libraryId', 'apiKey', 'labelPrefix'];

/**
 * Third Iron API base URLs, chosen by the internal `apiEnvironment` config key. QA sets it to
 * "staging" (with staging library IDs and API keys) for manual testing; everyone else gets
 * production. An allowlist rather than a free-form URL, so API keys only go to our own hosts.
 */
const API_BASE_URLS = {
  production: 'https://public-api.thirdiron.com/public/v1/libraries',
  staging: 'https://staging-public-api.thirdiron.com/public/v1/libraries',
} as const;

type ApiEnvironment = keyof typeof API_BASE_URLS;

interface ResolvedCampuses {
  campuses: CampusConfig[];
  multiCampus: boolean;
}

/**
 * This Service is responsible for getting config values from the corresponding
 * configuration dataset associated with the account.
 */

@Injectable({
  providedIn: 'root',
})
export class ConfigService {
  private resolvedCampuses?: ResolvedCampuses;
  private resolvedApiEnvironment?: ApiEnvironment;

  constructor(
    @Inject('MODULE_PARAMETERS') public moduleParameters: any,
    @Optional() private debugLog?: DebugLogService
  ) {
    // Debug-only: emit full MODULE_PARAMETERS for troubleshooting.
    this.debugLog?.debug?.('ConfigService.moduleParameters', {
      moduleParameters: this.moduleParameters,
    });
  }

  private getParam(paramName: string): any {
    return this.moduleParameters?.[paramName];
  }

  private getBooleanParam(paramName: string): boolean {
    try {
      const parsedValue = JSON.parse(this.getParam(paramName));
      return parsedValue === true;
    } catch {
      return false;
    }
  }

  // Whether a config element is present (configured) at all, regardless of its value.
  // Used so newer elements can take priority over legacy ones only when they are actually set.
  private hasParam(paramName: string): boolean {
    const value = this.getParam(paramName);
    return value !== undefined && value !== null;
  }

  getIsUnpaywallEnabled(): boolean {
    return (
      this.getBooleanParam('articlePDFDownloadViaUnpaywallEnabled') ||
      this.getBooleanParam('articleLinkViaUnpaywallEnabled') ||
      this.getBooleanParam('articleAcceptedManuscriptPDFViaUnpaywallEnabled') ||
      this.getBooleanParam('articleAcceptedManuscriptArticleLinkViaUnpaywallEnabled')
    );
  }
  showDirectToPDFLink(): boolean {
    return this.getBooleanParam('articlePDFDownloadLinkEnabled');
  }

  showArticleLink(): boolean {
    return this.getBooleanParam('articleLinkEnabled');
  }

  showFormatChoice(): boolean {
    return this.getBooleanParam('showFormatChoice');
  }

  showRetractionWatch(): boolean {
    return this.getBooleanParam('articleRetractionWatchEnabled');
  }

  showProblematicJournal(): boolean {
    return this.getBooleanParam('problematicJournalEnabled');
  }

  showExpressionOfConcern(): boolean {
    return this.getBooleanParam('articleExpressionOfConcernEnabled');
  }

  showUnpaywallDirectToPDFLink(): boolean {
    return this.getBooleanParam('articlePDFDownloadViaUnpaywallEnabled');
  }

  showUnpaywallArticleLink(): boolean {
    return this.getBooleanParam('articleLinkViaUnpaywallEnabled');
  }

  showUnpaywallManuscriptPDFLink(): boolean {
    return this.getBooleanParam('articleAcceptedManuscriptPDFViaUnpaywallEnabled');
  }

  showUnpaywallManuscriptArticleLink(): boolean {
    return this.getBooleanParam('articleAcceptedManuscriptArticleLinkViaUnpaywallEnabled');
  }

  showJournalBrowZineWebLinkText() {
    return this.getBooleanParam('journalBrowZineWebLinkTextEnabled');
  }

  showArticleBrowZineWebLinkText() {
    return this.getBooleanParam('articleBrowZineWebLinkTextEnabled');
  }

  showJournalCoverImages() {
    return this.getBooleanParam('journalCoverImagesEnabled');
  }

  showDocumentDeliveryFulfillment() {
    return this.getBooleanParam('documentDeliveryFulfillmentEnabled');
  }

  showLinkResolverLink() {
    return this.getBooleanParam('showLinkResolverLink');
  }

  // The newer `showLinkResolverLinkOnArticles` element TAKES PRIORITY over the legacy `showLinkResolverLink` -
  // if the newer value is not present, fall back to the legacy value for backwards compatibility.
  showLinkResolverLinkOnArticles(): boolean {
    return this.hasParam('showLinkResolverLinkOnArticles')
      ? this.getBooleanParam('showLinkResolverLinkOnArticles')
      : this.getBooleanParam('showLinkResolverLink');
  }

  // The newer `showLinkResolverLinkOnJournals` element TAKES PRIORITY over the legacy `showLinkResolverLink` -
  // if the newer value is not present, fall back to the legacy value for backwards compatibility.
  showLinkResolverLinkOnJournals(): boolean {
    return this.hasParam('showLinkResolverLinkOnJournals')
      ? this.getBooleanParam('showLinkResolverLinkOnJournals')
      : this.getBooleanParam('showLinkResolverLink');
  }

  enableLinkOptimizer() {
    return this.getBooleanParam('enableLinkOptimizer');
  }

  /** API URL for a campus. With no campus, uses the top-level `libraryId` (campus 1). */
  getApiUrl(campus?: CampusConfig): string {
    return `${API_BASE_URLS[this.getApiEnvironment()]}/${this.getLibraryId(campus)}`;
  }

  /**
   * Which Third Iron API to call: "staging" only when `apiEnvironment` says so (case and
   * surrounding spaces ignored), otherwise "production". Resolved once per service instance, so
   * the staging warning is logged once per page load.
   */
  getApiEnvironment(): ApiEnvironment {
    if (this.resolvedApiEnvironment) {
      return this.resolvedApiEnvironment;
    }

    const value = this.getTrimmedParam('apiEnvironment').toLowerCase();
    if (value === 'staging') {
      this.resolvedApiEnvironment = 'staging';
      this.warnConfig('Using the STAGING Third Iron API (apiEnvironment is "staging").');
    } else {
      if (value && value !== 'production') {
        this.warnConfig(
          'Ignoring apiEnvironment: it must be "production" or "staging". Using the production Third Iron API.'
        );
      }
      this.resolvedApiEnvironment = 'production';
    }
    return this.resolvedApiEnvironment;
  }

  // With no campus, the library ID and API key are trimmed exactly as getCampuses() trims
  // campus 1. HttpService caches by library ID, so the same library ID must always mean the same
  // credentials, whether or not the caller passed a campus.

  /** Library ID for a campus. With no campus, uses the top-level `libraryId` (campus 1), trimmed. */
  getLibraryId(campus?: CampusConfig): string {
    return campus ? campus.libraryId : this.getTrimmedParam('libraryId');
  }

  /** API key for a campus. With no campus, uses the top-level `apiKey` (campus 1), trimmed. */
  getApiKey(campus?: CampusConfig): string {
    return campus ? campus.apiKey : this.getTrimmedParam('apiKey');
  }

  /**
   * The campuses to look records up against, in campus-number order.
   *
   * - Multi-campus mode: every fully configured campus (library ID, API key and label prefix),
   *   when there are at least two of them. Campuses after a gap (a campus number with no keys
   *   at all) are ignored, and partly configured campuses are skipped.
   * - Otherwise single-campus mode: campus 1 from `libraryId` / `apiKey`, with no label prefix.
   *
   * Resolved once per service instance, so config warnings are logged once per page load.
   */
  getCampuses(): CampusConfig[] {
    return this.resolveCampuses().campuses;
  }

  isMultiCampus(): boolean {
    return this.resolveCampuses().multiCampus;
  }

  private resolveCampuses(): ResolvedCampuses {
    if (this.resolvedCampuses) {
      return this.resolvedCampuses;
    }

    this.warnAboutCampusesOverCap();

    const fullyConfigured: CampusConfig[] = [];
    let campus1MissingKeys: string[] = [];
    let extraCampusConfigured = false;
    let firstGap: number | null = null;

    for (let index = 1; index <= MAX_CAMPUSES; index++) {
      const keyNames = this.getCampusKeyNames(index);
      const values = {
        libraryId: this.getTrimmedParam(keyNames.libraryId),
        apiKey: this.getTrimmedParam(keyNames.apiKey),
        labelPrefix: this.getTrimmedParam(keyNames.labelPrefix),
      };
      const missingKeys = CAMPUS_FIELDS.filter(field => !values[field]).map(
        field => keyNames[field]
      );
      const hasAnyKey = missingKeys.length < CAMPUS_FIELDS.length;

      if (index > 1) {
        if (!hasAnyKey) {
          firstGap ??= index;
          continue;
        }
        if (firstGap !== null) {
          this.warnConfig(
            `Ignoring campus ${index} (${this.describeKeys(keyNames)}): campus ${firstGap} has no keys. ` +
              'Campuses must be numbered without gaps.'
          );
          continue;
        }
        extraCampusConfigured = true;
      }

      if (missingKeys.length === 0) {
        fullyConfigured.push({ index, ...values });
      } else if (index === 1) {
        campus1MissingKeys = missingKeys;
      } else {
        this.warnConfig(`Skipping campus ${index}: missing ${missingKeys.join(', ')}.`);
      }
    }

    if (fullyConfigured.length >= MIN_MULTI_CAMPUSES) {
      if (campus1MissingKeys.length) {
        this.warnConfig(
          `Skipping campus 1: missing ${campus1MissingKeys.join(', ')}. ` +
            'In multi-campus mode every campus needs a library ID, API key, and label prefix.'
        );
      }
      this.resolvedCampuses = { campuses: fullyConfigured, multiCampus: true };
    } else {
      if (extraCampusConfigured) {
        this.warnConfig(
          `Multi-campus mode needs at least ${MIN_MULTI_CAMPUSES} fully configured campuses ` +
            '(library ID, API key, and label prefix). Using single-campus mode with libraryId and apiKey.'
        );
      }
      this.resolvedCampuses = {
        campuses: [
          {
            index: 1,
            libraryId: this.getTrimmedParam('libraryId'),
            apiKey: this.getTrimmedParam('apiKey'),
            labelPrefix: '',
          },
        ],
        multiCampus: false,
      };
    }

    this.debugLog?.debug?.('ConfigService.campuses', {
      multiCampus: this.resolvedCampuses.multiCampus,
      campuses: this.resolvedCampuses.campuses.map(({ index, libraryId, labelPrefix }) => ({
        index,
        libraryId,
        labelPrefix,
      })),
    });

    return this.resolvedCampuses;
  }

  private getCampusKeyNames(index: number): Record<CampusField, string> {
    return index === 1
      ? { libraryId: 'libraryId', apiKey: 'apiKey', labelPrefix: 'campusLabelPrefix' }
      : {
          libraryId: `campus${index}LibraryId`,
          apiKey: `campus${index}ApiKey`,
          labelPrefix: `campus${index}LabelPrefix`,
        };
  }

  private describeKeys(keyNames: Record<CampusField, string>): string {
    return CAMPUS_FIELDS.map(field => keyNames[field]).join(', ');
  }

  // Primo delivers every value as a string, but tolerate numbers (e.g. a bare library ID).
  private getTrimmedParam(paramName: string): string {
    const value = this.getParam(paramName);
    return value === undefined || value === null ? '' : String(value).trim();
  }

  private warnAboutCampusesOverCap() {
    const ignoredKeys = Object.keys(this.moduleParameters ?? {}).filter(key => {
      const match = EXTRA_CAMPUS_KEY_PATTERN.exec(key);
      return !!match && Number(match[1]) > MAX_CAMPUSES;
    });
    if (ignoredKeys.length) {
      this.warnConfig(
        `Ignoring ${ignoredKeys.join(', ')}: at most ${MAX_CAMPUSES} campuses are supported.`
      );
    }
  }

  // Config problems are always logged (not only in debug mode) so librarians can self-diagnose.
  // Messages name config keys only, never their values.
  private warnConfig(message: string) {
    // eslint-disable-next-line no-console
    console.warn(`[TI-NDE] ${message}`);
  }

  getEmailAddressKey(): string {
    return this.getParam('unpaywallEmailAddressKey');
  }

  getViewOption(): ViewOptionType {
    const viewOption = this.getParam('viewOption');
    return Object.values(ViewOptionType).includes(viewOption)
      ? viewOption
      : ViewOptionType.StackPlusBrowzine;
  }
}
