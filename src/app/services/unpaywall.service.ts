import { Injectable } from '@angular/core';
import { catchError, defer, from, map, Observable, of, tap } from 'rxjs';
import { ApiResult } from '../types/tiData.types';
import { EntityType } from '../shared/entity-type.enum';
import { ButtonType } from '../shared/button-type.enum';
import { DisplayWaterfallResponse } from '../types/displayWaterfallResponse.types';
import { ConfigService } from './config.service';
import { HttpService } from './http.service';
import { DEFAULT_DISPLAY_WATERFALL_RESPONSE } from '../shared/displayWaterfall.constants';
import { UnpaywallUrls } from '../types/unpaywall.types';
import { DebugLogService } from './debug-log.service';
import { ResponseCache } from '../shared/response-cache';
// eslint-disable-next-line @typescript-eslint/ban-ts-comment
// @ts-ignore - external library without TypeScript definitions
import * as UnpaywallLib from 'es6-3i-unpaywall';

// Recorded when the Unpaywall request fails before any HTTP response (e.g. offline, CORS).
const NETWORK_ERROR_STATUS = 0;
// Unpaywall's answer to an email it does not accept ("Please use your own email address in API
// calls"), e.g. a placeholder or malformed address.
const EMAIL_REJECTED_STATUS = 422;

/**
 * This Service is responsible for initiating the call to the Unpaywall endpoint
 * through the es6-3i-unpaywall library. The library will process the response to determine
 * what type of button we will display
 */
@Injectable({
  providedIn: 'root',
})
export class UnpaywallService {
  static readonly MAX_CACHED_RESPONSES = 200;

  private unpaywallClient: any;

  // Unpaywall results keyed by DOI. They do not depend on the library, so in a multi-campus view
  // every campus that falls back to Unpaywall shares one request per DOI. Only definitive answers
  // (200, or 404 for an unknown DOI) are cached; transient failures are retried.
  private readonly unpaywallCache = new ResponseCache(
    HttpService.CACHE_TTL_MS,
    UnpaywallService.MAX_CACHED_RESPONSES
  );

  // HTTP status of each Unpaywall response, keyed by decoded DOI. The library resolves every
  // failure (404, 5xx, 429, network error) as an empty result, so our fetcher records the status
  // to tell a definitive answer apart from a transient failure.
  private readonly responseStatusByDoi = new Map<string, number>();

  // The rejected-email warning is logged once per page load, not once per lookup.
  private emailRejectionWarned = false;

  constructor(
    private configService: ConfigService,
    private httpService: HttpService,
    private debugLog: DebugLogService
  ) {
    this.unpaywallClient = null;
  }

  makeUnpaywallCall(
    articleResponse: ApiResult,
    displayInfo: DisplayWaterfallResponse,
    doi: string
  ): Observable<DisplayWaterfallResponse> {
    this.initUnpaywallClient();

    const doiUnencoded = this.decodeDoiForUnpaywall(doi);

    if (!this.unpaywallClient?.getUnpaywallUrls) {
      this.debugLog.warn('Unpaywall.makeUnpaywallCall.skip_client_not_ready', {
        doi,
        doiUnencoded,
        clientReady: false,
      });
      return of(displayInfo);
    }

    const data = this.httpService.getData(articleResponse);
    const avoidUnpaywallPublisherLinks = !!(
      this.httpService.isArticle(data) && data?.avoidUnpaywallPublisherLinks
    );

    this.debugLog.debug('Unpaywall.makeUnpaywallCall.start', {
      doi,
      doiUnencoded,
      clientReady: true,
      avoidUnpaywallPublisherLinks,
    });

    // `getUnpaywallUrls()` returns a Promise, so we wrap it with `defer(() => from(...))`
    // to convert it into an Observable that fits cleanly into this RxJS pipeline.
    // Cached by DOI: `avoidUnpaywallPublisherLinks` comes from this campus's own article response
    // and is applied below, so sharing the raw URLs across campuses is safe.
    const unpaywallUrls$ = this.unpaywallCache.get(doiUnencoded, () =>
      defer(() => {
        this.debugLog.debug('Unpaywall.getUnpaywallUrls.invoke', { doi, doiUnencoded });
        // IMPORTANT: the underlying library constructs the Unpaywall URL and (typically)
        // URL-encodes the DOI. Our upstream `SearchEntityService.getDoi()` returns an encoded DOI
        // for TI API paths, so we decode here to prevent double-encoding (%2F -> %252F).
        return from(this.unpaywallClient.getUnpaywallUrls(doiUnencoded) as Promise<UnpaywallUrls>);
      }).pipe(map(unpaywallUrls => this.failIfNotDefinitive(doiUnencoded, unpaywallUrls)))
    );

    return unpaywallUrls$.pipe(
      tap(unpaywallUrls => {
        this.debugLog.debug('Unpaywall.getUnpaywallUrls.result', {
          doi,
          doiUnencoded,
          articlePDFUrl: unpaywallUrls?.articlePDFUrl,
          articleLinkUrl: unpaywallUrls?.articleLinkUrl,
          manuscriptPDFUrl: unpaywallUrls?.manuscriptArticlePDFUrl,
          manuscriptLinkUrl: unpaywallUrls?.manuscriptArticleLinkUrl,
          linkHostType: unpaywallUrls?.linkHostType,
        });
      }),
      map(unpaywallUrls =>
        this.unpaywallUrlsToDisplayInfo(unpaywallUrls, avoidUnpaywallPublisherLinks)
      ),
      map(unpaywallButtonInfo => {
        const usedUnpaywall = !!(unpaywallButtonInfo.mainUrl && unpaywallButtonInfo.mainUrl !== '');

        this.debugLog.debug('Unpaywall.applyResult', {
          doi,
          avoidUnpaywallPublisherLinks,
          usedUnpaywall,
          unpaywallMainButtonType: (unpaywallButtonInfo as any)?.mainButtonType,
          originalMainButtonType: (displayInfo as any)?.mainButtonType,
        });

        if (usedUnpaywall) {
          // Preserve any non-main-button display info (e.g., Browzine / secondary button)
          // while overriding only the main button fields from the Unpaywall result.
          return { ...displayInfo, ...unpaywallButtonInfo };
        }
        return displayInfo;
      }),
      catchError(err => {
        this.debugLog.warn('Unpaywall.getUnpaywallUrls.error', {
          doi,
          doiUnencoded,
          err: this.debugLog.safeError(err),
        });
        return of(displayInfo);
      })
    );
  }

  private initUnpaywallClient(): void {
    if (this.unpaywallClient) {
      return;
    }

    // In some test environments `fetch` may not be available; fail gracefully.
    if (typeof fetch !== 'function') {
      this.unpaywallClient = null;
      this.debugLog.warn('Unpaywall.initClient.noFetch', {});
      return;
    }

    // Adapter to let the es6-3i-unpaywall library use the browser fetch API. It also sends our
    // email (see withUnpaywallEmail) and records each response's status, which the
    // library does not expose (see failIfNotDefinitive).
    const fetcher = {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      fetch: (input: any, init?: any) =>
        fetch(this.withUnpaywallEmail(input), init).then(
          response => {
            this.recordResponseStatus(input, response.status);
            return response;
          },
          error => {
            this.recordResponseStatus(input, NETWORK_ERROR_STATUS);
            throw error;
          }
        ),
    };

    const lib: any = UnpaywallLib as any;
    this.unpaywallClient = lib.Unpaywall ? new lib.Unpaywall(false, fetcher) : null;
    this.debugLog.debug('Unpaywall.initClient', {
      ready: !!this.unpaywallClient?.getUnpaywallUrls,
    });
  }

  /**
   * The library hard-codes `email=info@thirdiron.com` on every Unpaywall request. Replace it with
   * the email from getUnpaywallEmail(); with no email to send, keep the library's default, because
   * Unpaywall requires one.
   */
  private withUnpaywallEmail(input: RequestInfo | URL): RequestInfo | URL {
    const email = this.getUnpaywallEmail();
    if (!email || typeof input !== 'string') {
      return input;
    }
    try {
      const url = new URL(input);
      url.searchParams.set('email', email);
      return url.toString();
    } catch {
      return input;
    }
  }

  /**
   * The configured `unpaywallEmailAddressKey`, or else `support+libkey<libraryId>@thirdiron.com`.
   *
   * One Unpaywall request per DOI is shared by every campus, so the fallback uses one library ID
   * for the whole view: the top-level `libraryId` (campus 1), or the first configured campus when
   * campus 1 has none. Returns '' when there is no library ID either.
   */
  private getUnpaywallEmail(): string {
    const configured = this.getConfiguredEmail();
    if (configured) {
      return configured;
    }
    const libraryId =
      this.configService.getLibraryId() || this.configService.getCampuses()[0]?.libraryId;
    return libraryId ? `support+libkey${libraryId}@thirdiron.com` : '';
  }

  private getConfiguredEmail(): string {
    return String(this.configService.getEmailAddressKey() ?? '').trim();
  }

  private recordResponseStatus(input: unknown, status: number): void {
    const url = typeof input === 'string' ? input : (input as { url?: string })?.url;
    // The library requests `/v2/<encodeURIComponent(doi)>?email=…`.
    const encodedDoi = /\/v2\/([^?#]+)/.exec(url ?? '')?.[1];
    if (encodedDoi) {
      this.responseStatusByDoi.set(this.decodeDoiForUnpaywall(encodedDoi), status);
    }
  }

  /**
   * Passes the result through when the Unpaywall request got a definitive answer: 200, or 404
   * (Unpaywall has no record of the DOI). Otherwise (5xx, 429, 422, network error) throws, so the
   * result is not cached and the next lookup for this DOI retries. A 422 means Unpaywall rejected
   * our email, which also logs a config warning. When no status was recorded (the client did not
   * go through our fetcher), there is nothing to go on, so the result is kept.
   */
  private failIfNotDefinitive(doiUnencoded: string, unpaywallUrls: UnpaywallUrls): UnpaywallUrls {
    const status = this.responseStatusByDoi.get(doiUnencoded);
    this.responseStatusByDoi.delete(doiUnencoded);
    if (status === EMAIL_REJECTED_STATUS) {
      this.warnEmailRejected();
    }
    if (status !== undefined && status !== 200 && status !== 404) {
      const error: Error & { status?: number } = new Error(
        `Unpaywall request failed with status ${status}`
      );
      error.status = status;
      throw error;
    }
    return unpaywallUrls;
  }

  /** Logs once per page load, with the email that was sent and where it came from. */
  private warnEmailRejected(): void {
    if (this.emailRejectionWarned) {
      return;
    }
    this.emailRejectionWarned = true;
    const email = this.getUnpaywallEmail();
    const source = this.getConfiguredEmail()
      ? `the email "${email}" from unpaywallEmailAddressKey`
      : `the fallback email "${email}"`;
    // eslint-disable-next-line no-console
    console.warn(
      `[TI-NDE] Unpaywall rejected ${source} (HTTP ${EMAIL_REJECTED_STATUS}), so Unpaywall links ` +
        'cannot be shown. Set unpaywallEmailAddressKey to a valid institutional email address.'
    );
  }

  private unpaywallUrlsToDisplayInfo(
    unpaywallUrls: UnpaywallUrls,
    avoidUnpaywallPublisherLinks: boolean
  ): DisplayWaterfallResponse {
    if (avoidUnpaywallPublisherLinks && unpaywallUrls?.linkHostType === 'publisher') {
      return DEFAULT_DISPLAY_WATERFALL_RESPONSE;
    }

    const articlePDFUrl = unpaywallUrls?.articlePDFUrl || '';
    const articleLinkUrl = unpaywallUrls?.articleLinkUrl || '';
    const manuscriptPDFUrl = unpaywallUrls?.manuscriptArticlePDFUrl || '';
    const manuscriptLinkUrl = unpaywallUrls?.manuscriptArticleLinkUrl || '';

    let buttonType: ButtonType = ButtonType.None;
    let mainUrl = '';

    if (articlePDFUrl && this.configService.showUnpaywallDirectToPDFLink()) {
      buttonType = ButtonType.UnpaywallDirectToPDF;
      mainUrl = articlePDFUrl;
    } else if (articleLinkUrl && this.configService.showUnpaywallArticleLink()) {
      buttonType = ButtonType.UnpaywallArticleLink;
      mainUrl = articleLinkUrl;
    } else if (manuscriptPDFUrl && this.configService.showUnpaywallManuscriptPDFLink()) {
      buttonType = ButtonType.UnpaywallManuscriptPDF;
      mainUrl = manuscriptPDFUrl;
    } else if (manuscriptLinkUrl && this.configService.showUnpaywallManuscriptArticleLink()) {
      buttonType = ButtonType.UnpaywallManuscriptLink;
      mainUrl = manuscriptLinkUrl;
    }

    if (!mainUrl) {
      return DEFAULT_DISPLAY_WATERFALL_RESPONSE;
    }

    return {
      mainButtonType: buttonType,
      entityType: EntityType.Article,
      mainUrl,
    };
  }

  private decodeDoiForUnpaywall(input: string): string {
    const trimmed = (input ?? '').trim();
    try {
      // For the normal case: "10.1038%2F..." -> "10.1038/..."
      return decodeURIComponent(trimmed);
    } catch {
      // If input has malformed percent-encoding, fall back to original.
      return trimmed;
    }
  }
}
