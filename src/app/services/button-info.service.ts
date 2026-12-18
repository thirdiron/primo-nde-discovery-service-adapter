import { Injectable } from '@angular/core';
import { catchError, map, merge, mergeMap, Observable, of, scan, take, throwError } from 'rxjs';
import { HttpService } from './http.service';
import { SearchEntityService } from './search-entity.service';
import { UnpaywallService } from './unpaywall.service';
import { ConfigService } from './config.service';
import { SearchEntity } from '../types/searchEntity.types';
import { DisplayWaterfallResponse } from '../types/displayWaterfallResponse.types';
import { ApiResult, ArticleData, JournalData } from '../types/tiData.types';
import { EntityType } from '../shared/entity-type.enum';
import { ButtonType } from '../shared/button-type.enum';
import { StackLink, OnlineLink } from '../types/primoViewModel.types';
import { PrimoAvailabilityHost, PrimoViewModel } from '../types/primoViewModel.types';
import { ViewOptionType } from '../shared/view-option.enum';
import { DEFAULT_DISPLAY_WATERFALL_RESPONSE } from '../shared/displayWaterfall.constants';
import { DebugLogService } from './debug-log.service';
import { CampusConfig, CampusDisplayInfo } from '../types/campusConfig.types';
import { applyLabelPrefix } from '../shared/label-prefix';

export type PrimoLinkTextBundle = {
  htmlText: string;
  pdfText: string;
  otherOptions: string;
  availableOnline: string;
  directLinkAriaLabel: string;
};

export const DEFAULT_PRIMO_LINK_LABELS: PrimoLinkTextBundle = {
  htmlText: 'Read Online',
  pdfText: 'Get PDF',
  otherOptions: 'Other online options',
  availableOnline: 'Available Online',
  directLinkAriaLabel: '',
};

/**
 * This Service is responsible for initiating the call to Third Iron article/journal endpoints
 * and processing the response through our 'display waterfall' to determine what type of button
 * we will display
 */
@Injectable({
  providedIn: 'root',
})
export class ButtonInfoService {
  constructor(
    private httpService: HttpService,
    private searchEntityService: SearchEntityService,
    private unpaywallService: UnpaywallService,
    private configService: ConfigService,
    private debugLog: DebugLogService
  ) {}

  /**
   * Runs the display waterfall for every configured campus in parallel.
   *
   * Emits each time a campus settles, with the campuses settled so far in campus order, and
   * completes once every campus has settled (the last emission has them all). This lets the
   * caller render the campuses that have settled when its max-wait passes and drop the rest.
   *
   * A campus whose lookup fails settles with an empty (no Third Iron content) result, so one
   * failing library never hides another.
   */
  getCampusDisplayInfo(entity: SearchEntity): Observable<CampusDisplayInfo[]> {
    const campuses = this.configService.getCampuses();
    const settled$ = campuses.map((campus, position) =>
      this.getDisplayInfo(entity, campus).pipe(
        take(1),
        map(displayInfo => ({ position, result: { campus, displayInfo } }))
      )
    );

    return merge(...settled$).pipe(
      scan(
        (byPosition, { position, result }) => {
          const next = [...byPosition];
          next[position] = result;
          return next;
        },
        [] as (CampusDisplayInfo | undefined)[]
      ),
      map(byPosition => byPosition.filter((result): result is CampusDisplayInfo => !!result))
    );
  }

  /**
   * Runs the display waterfall for one record against one campus. With no campus, uses campus 1
   * (`libraryId` / `apiKey`).
   */
  getDisplayInfo(
    entity: SearchEntity,
    campus?: CampusConfig
  ): Observable<DisplayWaterfallResponse> {
    const entityType = this.searchEntityService.getEntityType(entity);
    this.debugLog.debug('ButtonInfo.getDisplayInfo.start', {
      entityType: entityType ?? null,
      campus: campus?.index ?? null,
      entity: this.debugLog.safeSearchEntityMeta(entity),
    });

    // make API call for article or journal
    if (entityType) {
      if (entityType === EntityType.Article) {
        const rawDoi = entity?.pnx?.addata?.doi?.[0]?.trim?.() ?? '';
        const doi = this.searchEntityService.getDoi(entity);

        this.debugLog.debug('ButtonInfo.getDisplayInfo.article.doi', {
          rawDoi: rawDoi || null,
          encodedDoi: doi || null,
          changed: !!rawDoi && doi !== rawDoi,
        });

        return this.httpService.getArticle(doi, campus).pipe(
          catchError(err => {
            this.debugLog.warn('ButtonInfo.getDisplayInfo.article.error', {
              doi,
              campus: campus?.index ?? null,
              err: this.debugLog.safeError(err),
            });

            // If the TI API 404s, HttpService surfaces it as an error stream before we can
            // run the normal fallback decision path (`shouldMakeUnpaywallCall`).
            // Convert that error into a synthetic 404 ApiResult so the existing waterfall +
            // Unpaywall decision logic can run in one consistent pipeline.
            if (err?.status === 404 && doi) {
              // Keep the pipeline on the ApiResult shape so downstream displayWaterfall + fallback
              // logic can run normally and the component stream does not terminate.
              const fake404Response: ApiResult = {
                status: 404,
                ok: false,
                url: '',
                body: { data: { doi } as any },
              } as any;

              this.debugLog.info('ButtonInfo.getDisplayInfo.article.404_force_unpaywall', {
                doi,
              });

              return of(fake404Response);
            }

            return throwError(() => err);
          }),
          // first, pass article response into display waterfall to get display object
          map((articleResponse): { response: ApiResult; displayInfo: DisplayWaterfallResponse } =>
            this.displayWaterfall(articleResponse, entityType)
          ),
          // second, the result of map above is passed into mergeMap, and based on displayInfo object, determine if we need to fallback to Unpaywall
          mergeMap(
            ({ response: articleRes, displayInfo }): Observable<DisplayWaterfallResponse> =>
              (() => {
                const shouldFallback =
                  this.shouldMakeUnpaywallCall(
                    articleRes,
                    entityType,
                    displayInfo.mainButtonType
                  ) && !!doi;

                this.debugLog.debug('ButtonInfo.getDisplayInfo.unpaywallDecision', {
                  entityType,
                  doi,
                  tiStatus: (articleRes as any)?.status,
                  mainButtonType: displayInfo?.mainButtonType,
                  shouldFallback,
                });

                return shouldFallback
                  ? // fallback to Unpaywall
                    this.unpaywallService.makeUnpaywallCall(articleRes, displayInfo, doi as string)
                  : // no fallback, just return displayInfo from display waterfall
                    of(displayInfo);
              })()
          ),
          catchError(err => {
            this.debugLog.warn('ButtonInfo.getDisplayInfo.article.pipelineError', {
              doi,
              campus: campus?.index ?? null,
              err: this.debugLog.safeError(err),
            });
            return of({
              ...DEFAULT_DISPLAY_WATERFALL_RESPONSE,
              entityType: EntityType.Article,
            });
          })
        );
      }
      if (entityType === EntityType.Journal) {
        const issn = this.searchEntityService.getIssns(entity);
        this.debugLog.debug('ButtonInfo.getDisplayInfo.journal', {
          issn,
          campus: campus?.index ?? null,
        });
        return this.httpService.getJournal(issn, campus).pipe(
          map(journalResponse => {
            const waterfallResponse = this.displayWaterfall(journalResponse, entityType);
            return waterfallResponse.displayInfo;
          }),
          // Includes 404s (journal not in the TI API). Settle with no Third Iron content, as the
          // article branch does, instead of erroring the caller's stream.
          catchError(err => {
            this.debugLog.warn('ButtonInfo.getDisplayInfo.journal.error', {
              issn,
              campus: campus?.index ?? null,
              err: this.debugLog.safeError(err),
            });
            return of({
              ...DEFAULT_DISPLAY_WATERFALL_RESPONSE,
              entityType: EntityType.Journal,
            });
          })
        );
      }
      // if not article or journal, just return empty button info
      // 'of' creates an Observable from the given value
      return of(DEFAULT_DISPLAY_WATERFALL_RESPONSE);
    } else {
      this.debugLog.debug(
        'ButtonInfo.getDisplayInfo.noEntityType',
        this.debugLog.safeSearchEntityMeta(entity)
      );
      return of(DEFAULT_DISPLAY_WATERFALL_RESPONSE);
    }
  }

  /**
   *
   * The waterfall is as follows:
   * - Retraction
   * -- EOC
   * ---- Problematic Journal
   * ------ Direct PDF link
   * -------- Article link
   * - Browzine link check
   *
   * Note: live Unpaywall has a separate waterfall in unpaywall.service.ts - that waterfall
   *       comes into play if we don't find button info from the base article/journal API call
   */
  displayWaterfall(
    response: ApiResult,
    type: EntityType
  ): { response: ApiResult; displayInfo: DisplayWaterfallResponse } {
    const data = this.httpService.getData(response);
    const journal = this.httpService.getIncludedJournal(response);
    const problematicJournalNoticeUrl =
      type === EntityType.Journal ? this.httpService.getProblematicJournalNoticeUrl(response) : '';
    const defaultReturn = {
      response,
      displayInfo: DEFAULT_DISPLAY_WATERFALL_RESPONSE,
    };

    this.debugLog.debug('ButtonInfo.displayWaterfall.start', {
      entityType: type,
      status: (response as any)?.status ?? null,
      hasData: !!data,
      isArticle: this.httpService.isArticle(data),
      isJournal: this.httpService.isJournal(data),
      hasIncludedJournal: !!journal,
    });

    // If our response object data isn't an Article and isn't a Journal,
    // we can't proceed, so return the default empty button info
    if (!this.httpService.isArticle(data) && !this.httpService.isJournal(data)) {
      // getData keeps only BrowZine-enabled journals, so a problematic journal without BrowZine
      // lands here. Its notice still shows, on its own: there just isn't a BrowZine link to go with it.
      if (problematicJournalNoticeUrl && this.configService.showProblematicJournal()) {
        return {
          response,
          displayInfo: {
            ...DEFAULT_DISPLAY_WATERFALL_RESPONSE,
            entityType: type,
            mainButtonType: ButtonType.ProblematicJournal,
            mainUrl: problematicJournalNoticeUrl,
          },
        };
      }
      this.debugLog.debug('ButtonInfo.displayWaterfall.defaultReturn.invalidData', {
        entityType: type,
        status: (response as any)?.status ?? null,
      });
      return defaultReturn;
    }

    const browzineWebLink = this.getBrowZineWebLink(data);
    const browzineEnabled = this.getBrowZineEnabled(type, data, journal);
    const directToPDFUrl = this.getDirectToPDFUrl(type, data);
    const articleLinkUrl = this.getArticleLinkUrl(type, data);
    const articleRetractionUrl = this.getArticleRetractionUrl(type, data);
    const articleEocNoticeUrl = this.getArticleEOCNoticeUrl(type, data);
    const problematicJournalArticleNoticeUrl = this.getProblematicJournalArticleNoticeUrl(
      type,
      data
    );
    const documentDeliveryUrl = this.getDocumentDeliveryFulfillmentUrl(type, data);

    let buttonType = ButtonType.None;
    let showBrowzineButton = false;
    let showSecondaryButton = false;
    let secondaryButtonUrl = '';
    let linkUrl = '';

    // Alert type buttons //
    if (
      articleRetractionUrl &&
      type === EntityType.Article &&
      this.configService.showRetractionWatch()
    ) {
      buttonType = ButtonType.Retraction;
      linkUrl = articleRetractionUrl;
    } else if (
      articleEocNoticeUrl &&
      type === EntityType.Article &&
      this.configService.showExpressionOfConcern()
    ) {
      buttonType = ButtonType.ExpressionOfConcern;
      linkUrl = articleEocNoticeUrl;
    } else if (
      problematicJournalArticleNoticeUrl &&
      type === EntityType.Article &&
      this.configService.showProblematicJournal()
    ) {
      buttonType = ButtonType.ProblematicJournalArticle;
      linkUrl = problematicJournalArticleNoticeUrl;
    } else if (
      problematicJournalNoticeUrl &&
      type === EntityType.Journal &&
      this.configService.showProblematicJournal()
    ) {
      // Journal records: the notice is the main button; the BrowZine journal link still shows after it.
      buttonType = ButtonType.ProblematicJournal;
      linkUrl = problematicJournalNoticeUrl;
    }

    // DirectToPDF
    else if (
      directToPDFUrl &&
      type === EntityType.Article &&
      this.configService.showDirectToPDFLink()
    ) {
      buttonType = ButtonType.DirectToPDF;
      linkUrl = directToPDFUrl;
    }

    // ArticleLink
    else if (
      articleLinkUrl &&
      type === EntityType.Article &&
      // TODO this.configService.showDirectToPDFLink() && // can this be removed? Think it might be a bug
      this.configService.showArticleLink()
    ) {
      buttonType = ButtonType.ArticleLink;
      linkUrl = articleLinkUrl;
    }

    // DocumentDelivery
    else if (
      documentDeliveryUrl &&
      type === EntityType.Article &&
      this.configService.showDocumentDeliveryFulfillment()
    ) {
      buttonType = ButtonType.DocumentDelivery;
      linkUrl = documentDeliveryUrl;
    }

    // Secondary button
    if (
      !this.isAlertButton(buttonType) &&
      // Only add a secondary button when we have a real primary Third Iron main button.
      // We don't want to display a "secondary-only" entry if we don't have a primary button first
      buttonType !== ButtonType.None &&
      linkUrl &&
      linkUrl !== '' &&
      buttonType !== ButtonType.ArticleLink &&
      this.configService.showFormatChoice() &&
      articleLinkUrl &&
      articleLinkUrl !== ''
    ) {
      // If we don't have an alert type button and we aren't already going to
      // display an Article Link button, then
      // we want to show Article Link button AND Download PDF button
      showSecondaryButton = true;
      secondaryButtonUrl = articleLinkUrl;
    }

    // Browzine Journal link check
    if (
      type === EntityType.Journal &&
      browzineWebLink &&
      browzineEnabled &&
      this.configService.showJournalBrowZineWebLinkText()
    ) {
      showBrowzineButton = true;
    }

    // Browzine Article in context link check
    if (
      type === EntityType.Article &&
      browzineWebLink &&
      browzineEnabled &&
      this.configService.showArticleBrowZineWebLinkText() &&
      (directToPDFUrl || articleLinkUrl)
    ) {
      showBrowzineButton = true;
    }

    // Note: live Unpaywall info could be filled in after this displayInfo object is returned (e.g. if we have a buttonType of 'None' here).
    //       See the unpaywall.service.ts file for that waterfall logic.
    const displayInfo: DisplayWaterfallResponse = {
      mainButtonType: buttonType,
      mainUrl: linkUrl,
      entityType: type,
      browzineUrl: browzineWebLink,
      secondaryUrl: secondaryButtonUrl,
      showSecondaryButton,
      showBrowzineButton,
    };

    this.debugLog.debug('ButtonInfo.displayWaterfall.result', {
      entityType: type,
      status: (response as any)?.status ?? null,
      mainButtonType: buttonType,
      mainUrl: linkUrl ? this.debugLog.redactUrlTokens(linkUrl) : '',
      showSecondaryButton,
      secondaryUrl: secondaryButtonUrl ? this.debugLog.redactUrlTokens(secondaryButtonUrl) : '',
      showBrowzineButton,
      browzineUrl: browzineWebLink ? this.debugLog.redactUrlTokens(browzineWebLink) : '',
    });

    return {
      displayInfo,
      response,
    };
  }

  // Wrapper for buildStackOptions to build Primo links
  // entityType is the type of the host record (article/journal). It is needed so the link
  // resolver (Primo availability) link can be shown/hidden per entity type even when there is no
  // Third Iron display info to carry the entity type (the NoStack/Primo-only path).
  // labelPrefix is the campus label prefix (multi-campus mode only; '' otherwise).
  buildPrimoLinks = (
    viewModel: PrimoViewModel,
    labels: PrimoLinkTextBundle = DEFAULT_PRIMO_LINK_LABELS,
    entityType: EntityType = EntityType.Unknown,
    availabilityHost: PrimoAvailabilityHost | null = null,
    labelPrefix: string = ''
  ): StackLink[] => {
    return this.buildStackOptions(
      { ...DEFAULT_DISPLAY_WATERFALL_RESPONSE, entityType },
      viewModel,
      labels,
      availabilityHost,
      labelPrefix
    );
  };

  // Wrapper for buildStackOptions to build combined Third Iron and Primo links
  buildCombinedLinks = (
    displayInfo: DisplayWaterfallResponse,
    viewModel: PrimoViewModel,
    labels: PrimoLinkTextBundle = DEFAULT_PRIMO_LINK_LABELS,
    availabilityHost: PrimoAvailabilityHost | null = null,
    labelPrefix: string = ''
  ): StackLink[] => {
    return this.buildStackOptions(displayInfo, viewModel, labels, availabilityHost, labelPrefix);
  };

  /*
   * Builds the links for stacked view options - either the Third Iron stack option
   * or the Primo stack with quick links and the Primo availability link.
   *
   * @param displayInfo - Third Iron button display object
   * @param viewModel - Primo view model
   * @param labels - Translated text bundle for Primo labels
   * @param availabilityHost - Primo's `nde-online-availability` component, which handles the
   *   availability link click
   * @param labelPrefix - Campus label prefix (multi-campus mode only; '' otherwise). Primo links get
   *   it in their label and aria-label; Third Iron links carry it as `labelPrefix` for the button
   *   component that renders them.
   * @returns an array of StackLink objects
   */
  buildStackOptions(
    displayInfo: DisplayWaterfallResponse,
    viewModel: PrimoViewModel,
    labels: PrimoLinkTextBundle = DEFAULT_PRIMO_LINK_LABELS,
    availabilityHost: PrimoAvailabilityHost | null = null,
    labelPrefix: string = ''
  ): StackLink[] {
    this.debugLog.debug('ButtonInfo.buildStackOptions.start', {
      viewOption: this.configService.getViewOption(),
      enableLinkOptimizer: this.configService.enableLinkOptimizer(),
      showLinkResolverLink: `deprecated: ${this.configService.showLinkResolverLink()}`,
      shouldShowLinkResolverLink: this.shouldShowLinkResolverLink(displayInfo.entityType),
      entityType: displayInfo.entityType,
      hasThirdIronMainButton:
        displayInfo.entityType !== EntityType.Unknown &&
        displayInfo.mainButtonType !== ButtonType.None &&
        !!displayInfo.mainUrl,
      hasThirdIronSecondaryButton: !!displayInfo.showSecondaryButton && !!displayInfo.secondaryUrl,
      hasThirdIronBrowzine: !!displayInfo.showBrowzineButton && !!displayInfo.browzineUrl,
      primoOnlineLinks: viewModel?.onlineLinks,
      primoOnlineAvailability: availabilityHost?.onlineAvailability ?? null,
      hasAvailabilityClickHandler: typeof availabilityHost?.onAvailabilityClicked === 'function',
      labelPrefix,
    });

    const links: StackLink[] = [];

    // Third Iron display options
    if (
      displayInfo.entityType !== EntityType.Unknown &&
      displayInfo.mainButtonType !== ButtonType.None
    ) {
      links.push({
        source: 'thirdIron',
        entityType: displayInfo.entityType,
        mainButtonType: displayInfo.mainButtonType,
        url: displayInfo.mainUrl,
        ariaLabel: '',
        label: '',
      });
    }

    // Secondary Third Iron button
    if (displayInfo.showSecondaryButton && displayInfo.secondaryUrl) {
      links.push({
        source: 'thirdIron',
        entityType: displayInfo.entityType,
        url: displayInfo.secondaryUrl,
        showSecondaryButton: true,
      });
    }

    // BrowZine for SingleStack
    if (
      displayInfo.showBrowzineButton &&
      displayInfo.browzineUrl &&
      this.configService.getViewOption() === ViewOptionType.SingleStack
    ) {
      links.push({
        source: 'thirdIron',
        entityType: displayInfo.entityType,
        mainButtonType: ButtonType.Browzine,
        url: displayInfo.browzineUrl,
      });
    }

    // Primo onlineLinks
    const primoOnlineLinks = this.buildPrimoOnlineLinksBase(viewModel, labels);
    primoOnlineLinks.forEach(link => links.push(link));

    // Primo availability link
    const availabilityLink = this.buildPrimoAvailabilityLink(
      availabilityHost,
      viewModel,
      links.length > 0,
      labels,
      displayInfo.entityType
    );
    if (availabilityLink) {
      links.push(availabilityLink);
    }

    return this.applyCampusPrefix(links, labelPrefix);
  }

  // Third Iron links keep their label empty (the button component translates it), so they carry
  // the prefix for that component to apply. Primo links always render through `stacked-dropdown`
  // (in every view option), whose `stacked-button` and dropdown menu-item wrapper read `label` /
  // `ariaLabel` directly, so those are prefixed here.
  private applyCampusPrefix(links: StackLink[], labelPrefix: string): StackLink[] {
    const prefix = labelPrefix.trim();
    if (!prefix) return links;

    return links.map(link =>
      link.source === 'thirdIron'
        ? { ...link, labelPrefix: prefix }
        : {
            ...link,
            label: applyLabelPrefix(prefix, link.label),
            ariaLabel: applyLabelPrefix(prefix, link.ariaLabel),
          }
    );
  }

  // Resolve whether the link resolver (direct) link should be shown for the given entity type.
  // Article/Journal use their dedicated config values (which fall back to the legacy joint value
  // for either type when unset). Any other/unknown type uses the legacy value directly.
  private shouldShowLinkResolverLink(entityType: EntityType): boolean {
    switch (entityType) {
      case EntityType.Article:
        return this.configService.showLinkResolverLinkOnArticles();
      case EntityType.Journal:
        return this.configService.showLinkResolverLinkOnJournals();
      default:
        return this.configService.showLinkResolverLink();
    }
  }

  private buildPrimoOnlineLinksBase(
    viewModel: PrimoViewModel,
    labels: PrimoLinkTextBundle = DEFAULT_PRIMO_LINK_LABELS
  ): StackLink[] {
    const links: StackLink[] = [];
    if (
      viewModel?.onlineLinks &&
      viewModel.onlineLinks.length > 0 &&
      !this.configService.enableLinkOptimizer()
    ) {
      viewModel.onlineLinks.forEach((link: OnlineLink) => {
        links.push({
          entityType: link.type,
          url: link.url,
          ariaLabel: link.ariaLabel || '',
          source: link.source,
          label: link.type === 'PDF' ? labels.pdfText : labels.htmlText,
        });
      });
    }
    return links;
  }

  // The link that replaces Primo's own "Available Online" / "Other online options" button. Clicking
  // it hands the click to Primo, which decides whether to open a direct link or go to full display.
  // Shown under the same condition as Primo's button: the record has an online availability status.
  private buildPrimoAvailabilityLink(
    availabilityHost: PrimoAvailabilityHost | null,
    viewModel: PrimoViewModel,
    hasOtherLinks: boolean,
    labels: PrimoLinkTextBundle = DEFAULT_PRIMO_LINK_LABELS,
    entityType: EntityType = EntityType.Unknown
  ): StackLink | null {
    if (!this.shouldShowLinkResolverLink(entityType)) return null;
    if (!availabilityHost?.onlineAvailability) return null;
    if (typeof availabilityHost.onAvailabilityClicked !== 'function') {
      this.debugLog.warn('ButtonInfo.buildPrimoAvailabilityLink.missingClickHandler', {
        entityType,
        onlineAvailability: availabilityHost.onlineAvailability,
      });
      return null;
    }

    const linkButtonLabel = hasOtherLinks ? labels.otherOptions : labels.availableOnline;
    // Like Primo's own button, only the "Available Online" label names the record.
    const title = hasOtherLinks
      ? ''
      : (availabilityHost.searchResult?.pnx?.display?.title?.[0] ?? '');
    return {
      entityType: 'primoAvailability',
      url: '',
      action: () => availabilityHost.onAvailabilityClicked!(viewModel?.directLink),
      ariaLabel: [linkButtonLabel, title && `(${title})`, labels.directLinkAriaLabel]
        .filter(Boolean)
        .join(' '),
      source: 'primoAvailability',
      label: linkButtonLabel,
    };
  }

  private getBrowZineWebLink(data: ArticleData | JournalData): string {
    return data?.browzineWebLink ? data.browzineWebLink : '';
  }

  private getBrowZineEnabled(
    type: EntityType,
    data: ArticleData | JournalData,
    journal: JournalData | null
  ): boolean {
    let browzineEnabled = false;

    if (type === EntityType.Journal && this.httpService.isJournal(data)) {
      if (data?.browzineEnabled) {
        browzineEnabled = data.browzineEnabled;
      }
    }

    if (type === EntityType.Article) {
      if (journal?.browzineEnabled) {
        browzineEnabled = journal.browzineEnabled;
      }
    }

    return browzineEnabled;
  }

  private getDirectToPDFUrl(type: EntityType, data: ArticleData | JournalData): string {
    let directToPDFUrl = '';

    if (type === EntityType.Article && this.httpService.isArticle(data)) {
      if (data?.fullTextFile) {
        directToPDFUrl = data.fullTextFile;
      }
    }

    return directToPDFUrl;
  }

  private getArticleLinkUrl(type: EntityType, data: ArticleData | JournalData): string {
    let articleLinkUrl = '';

    if (type === EntityType.Article && this.httpService.isArticle(data)) {
      if (data && data.contentLocation) {
        articleLinkUrl = data.contentLocation;
      }
    }

    return articleLinkUrl;
  }

  private getArticleRetractionUrl(type: EntityType, data: ArticleData | JournalData): string {
    let articleRetractionUrl = '';

    if (type === EntityType.Article && this.httpService.isArticle(data)) {
      if (data && data.retractionNoticeUrl) {
        articleRetractionUrl = data.retractionNoticeUrl;
      }
    }

    return articleRetractionUrl;
  }

  private getArticleEOCNoticeUrl(type: EntityType, data: ArticleData | JournalData): string {
    let articleEocNoticeUrl = '';

    if (type === EntityType.Article && this.httpService.isArticle(data)) {
      if (data && data.expressionOfConcernNoticeUrl) {
        articleEocNoticeUrl = data.expressionOfConcernNoticeUrl;
      }
    }
    return articleEocNoticeUrl;
  }

  private getProblematicJournalArticleNoticeUrl(
    type: EntityType,
    data: ArticleData | JournalData
  ): string {
    let problematicJournalArticleNoticeUrl = '';

    if (type === EntityType.Article && this.httpService.isArticle(data)) {
      if (data && data.problematicJournalArticleNoticeUrl) {
        problematicJournalArticleNoticeUrl = data.problematicJournalArticleNoticeUrl;
      }
    }
    return problematicJournalArticleNoticeUrl;
  }

  private getDocumentDeliveryFulfillmentUrl(
    type: EntityType,
    data: ArticleData | JournalData
  ): string {
    let documentDeliveryUrl = '';

    if (type === EntityType.Article && this.httpService.isArticle(data)) {
      if (data && data.documentDeliveryFulfillmentUrl) {
        documentDeliveryUrl = data.documentDeliveryFulfillmentUrl;
      }
    }
    return documentDeliveryUrl;
  }

  private shouldMakeUnpaywallCall(
    response: ApiResult,
    entityType: EntityType,
    buttonType: ButtonType
  ): boolean {
    const data = this.httpService.getData(response);

    // If we aren't dealing with an Article, don't continue with Unpaywall call
    if (!this.httpService.isArticle(data)) {
      return false;
    }

    // If unpaywall config is not enabled, don't continue with Unpaywall call
    const unpaywallEnabled = this.isUnpaywallEnabled();
    if (!unpaywallEnabled) {
      return false;
    }

    // if we have an alert type button (retraction, EOC, problematic journal),
    // don't continue with Unpaywall call
    if (this.isAlertButton(buttonType)) {
      return false;
    }

    // Doc Delivery should always supersede Unpaywall. If the article response includes a
    // documentDeliveryFulfillmentUrl (and the feature is enabled), do not fall back to Unpaywall
    if (buttonType === ButtonType.DocumentDelivery) {
      return false;
    }

    const shouldAvoidUnpaywall = this.shouldAvoidUnpaywall(response);
    const isUnpaywallUsable = this.getUnpaywallUsable(entityType, data);
    const directToPDFUrl = this.getDirectToPDFUrl(entityType, data);
    const articleLinkUrl = this.getArticleLinkUrl(entityType, data);

    const shouldFallback =
      response.status === 404 ||
      (!directToPDFUrl && !articleLinkUrl && !shouldAvoidUnpaywall && isUnpaywallUsable);

    return shouldFallback;
  }

  private shouldAvoidUnpaywall(response: ApiResult) {
    if (response.hasOwnProperty('meta') && response?.meta?.hasOwnProperty('avoidUnpaywall')) {
      return response.meta.avoidUnpaywall;
    } else {
      return false;
    }
  }

  private getUnpaywallUsable(type: EntityType, data: ArticleData | JournalData) {
    if (type !== EntityType.Article || this.httpService.isJournal(data)) {
      return false;
    }
    if (!data || (this.httpService.isArticle(data) && !data.hasOwnProperty('unpaywallUsable'))) {
      return true;
    }
    return data.unpaywallUsable;
  }

  private isUnpaywallEnabled() {
    return this.configService.getIsUnpaywallEnabled();
  }

  private isAlertButton(buttonType: ButtonType): boolean {
    let isAlertType = false;

    switch (buttonType) {
      case ButtonType.Retraction:
      case ButtonType.ExpressionOfConcern:
      case ButtonType.ProblematicJournalArticle:
      case ButtonType.ProblematicJournal:
        isAlertType = true;
        break;
    }

    return isAlertType;
  }
}
