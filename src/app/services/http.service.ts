import { Injectable } from '@angular/core';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { catchError, mergeMap, Observable, of, throwError, tap } from 'rxjs';
import { ApiResult, ArticleData, JournalData } from '../types/tiData.types';
import { CampusConfig } from '../types/campusConfig.types';
import { ResponseCache } from '../shared/response-cache';
import { ConfigService } from './config.service';
import { DebugLogService } from './debug-log.service';

// A 404 is a definitive "not in the TI API" answer (it drives the Unpaywall fallback), so it is
// cached like a success. Wrapped in a value because `shareReplay` re-subscribes after errors.
class CachedNotFound {
  constructor(readonly error: unknown) {}
}

/**
 * This Service is responsible for all HTTP requests and includes some
 * helper functions for processing the returned response, error handling
 * and type guard checks
 */
@Injectable({
  providedIn: 'root',
})
export class HttpService {
  // Scaled by campus count, so each campus in a multi-campus view keeps the same hit rate.
  static readonly MAX_CACHED_RESPONSES_PER_CAMPUS = 200;
  // Measured from when the request was first made; reads do not extend it.
  static readonly CACHE_TTL_MS = 60 * 60 * 1000;

  // Article/journal lookups keyed by library and identifier. The buttons and the journal cover
  // both look up the same record, and Primo re-creates our components on every list <-> detail
  // navigation, so without this each visit re-fetches every record twice. The library is part of
  // the key because each campus gets its own response for the same DOI/ISSN.
  private readonly responseCache: ResponseCache;

  constructor(
    private http: HttpClient,
    private configService: ConfigService,
    private debugLog: DebugLogService
  ) {
    this.responseCache = new ResponseCache(
      HttpService.CACHE_TTL_MS,
      HttpService.MAX_CACHED_RESPONSES_PER_CAMPUS * configService.getCampuses().length
    );
  }

  /** Looks an article up for a campus. With no campus, uses campus 1 (`libraryId` / `apiKey`). */
  getArticle(doi: string, campus?: CampusConfig): Observable<any> {
    return this.cached(this.cacheKey(campus, 'article', doi), () => this.fetchArticle(doi, campus));
  }

  /** Looks a journal up for a campus. With no campus, uses campus 1 (`libraryId` / `apiKey`). */
  getJournal(issn: string, campus?: CampusConfig): Observable<any> {
    return this.cached(this.cacheKey(campus, 'journal', issn), () =>
      this.fetchJournal(issn, campus)
    );
  }

  private cacheKey(campus: CampusConfig | undefined, type: string, id: string): string {
    return `${this.configService.getLibraryId(campus)}:${type}:${id}`;
  }

  private fetchArticle(doi: string, campus?: CampusConfig): Observable<any> {
    const apiUrl = this.configService.getApiUrl(campus);
    const endpoint = `${
      apiUrl
    }/articles/doi/${doi}?include=journal,library${this.appendAccessToken(campus)}`;

    return this.http.get(endpoint, { observe: 'response' }).pipe(
      tap(res => {
        this.debugLog.debug('HttpService.getArticle.response', {
          doi,
          status: res?.status,
          statusText: res?.statusText,
          url: this.debugLog.redactUrlTokens(res?.url || endpoint),
          body: res?.body,
        });
      }),
      catchError(err => this.handleError(err, { op: 'getArticle', doi, endpoint }))
    );
  }

  private fetchJournal(issn: string, campus?: CampusConfig): Observable<any> {
    const apiUrl = this.configService.getApiUrl(campus);
    const endpoint = `${apiUrl}/search?issns=${issn}${this.appendAccessToken(campus)}`;
    return this.http.get(endpoint, { observe: 'response' }).pipe(
      tap(res => {
        this.debugLog.debug('HttpService.getJournal.response', {
          issn,
          status: res?.status,
          statusText: res?.statusText,
          url: this.debugLog.redactUrlTokens(res?.url || endpoint),
          body: res?.body,
        });
      }),
      catchError(err => this.handleError(err, { op: 'getJournal', issn, endpoint }))
    );
  }

  getData(response: ApiResult): ArticleData | JournalData | {} {
    let data = {};

    if (Array.isArray(response.body.data)) {
      data =
        response.body.data
          .filter(function (journal: any) {
            return journal?.browzineEnabled === true;
          })
          .pop() || [];
    } else {
      data = response.body.data;
    }

    return data;
  }

  /**
   * The notice URL of the first flagged journal in a journal search response, or ''. Unlike
   * getData, this looks at every journal, not just BrowZine-enabled ones: a journal without
   * BrowZine can still be flagged.
   */
  getProblematicJournalNoticeUrl(response: ApiResult): string {
    const data = response?.body?.data;
    if (!Array.isArray(data)) {
      return '';
    }
    return (
      data.find(journal => journal?.problematicJournalNoticeUrl)?.problematicJournalNoticeUrl ?? ''
    );
  }

  getIncludedJournal(response: ApiResult): JournalData | null {
    let journal = null;

    if (response.body.included) {
      journal = Array.isArray(response.body.included)
        ? response.body.included[0]
        : response.body.included;
    }

    return journal;
  }

  // Type Guard functions
  // TypeScript docs: https://www.typescriptlang.org/docs/handbook/2/narrowing.html#using-type-predicates
  isArticle(data: JournalData | ArticleData | {}): data is ArticleData {
    return (data as ArticleData).doi !== undefined;
  }
  isJournal(data: JournalData | ArticleData | {}): data is JournalData {
    return (data as JournalData).issn !== undefined;
  }

  // Errors other than 404 are not cached, so the next call retries (see ResponseCache).
  private cached<T>(key: string, request: () => Observable<T>): Observable<T> {
    const sharedResponse$ = this.responseCache.get<T | CachedNotFound>(key, () =>
      request().pipe(
        catchError(err =>
          (err as { status?: number })?.status === 404
            ? of(new CachedNotFound(err))
            : throwError(() => err)
        )
      )
    );

    return sharedResponse$.pipe(
      mergeMap(value =>
        value instanceof CachedNotFound ? throwError(() => value.error) : of(value)
      )
    );
  }

  private appendAccessToken(campus?: CampusConfig) {
    const apiKey = this.configService.getApiKey(campus);
    return `&access_token=${apiKey}`;
  }

  private handleError(
    error: HttpErrorResponse,
    context?: {
      op?: 'getArticle' | 'getJournal';
      doi?: string;
      issn?: string;
      endpoint?: string;
    }
  ) {
    const errorMessageRedacted =
      typeof error?.message === 'string' ? this.debugLog.redactUrlTokens(error.message) : undefined;
    this.debugLog.warn('HttpService.handleError', {
      op: context?.op,
      doi: context?.doi,
      issn: context?.issn,
      status: error?.status,
      statusText: error?.statusText,
      url: this.debugLog.redactUrlTokens(error?.url || context?.endpoint || ''),
      errorMessageRedacted,
    });

    // Return an observable with a user-facing error message.
    console.error(`Backend returned code ${error.status}, body was: `, error.error);

    // Preserve the HTTP status code for downstream error handlers (e.g., Unpaywall fallback on 404).
    const e: any = new Error(
      'Something bad in fetching data from the TI API happened; please try again later.'
    );
    e.status = error?.status;
    e.name = error?.name || e.name;
    return throwError(() => e);
  }
}
