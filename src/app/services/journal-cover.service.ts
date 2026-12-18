import { Injectable } from '@angular/core';
import { SearchEntity } from '../types/searchEntity.types';
import { catchError, concat, defer, first, map, Observable, of, take } from 'rxjs';
import { SearchEntityService } from './search-entity.service';
import { EntityType } from '../shared/entity-type.enum';
import { HttpService } from './http.service';
import { ApiResult, ArticleData, JournalData } from '../types/tiData.types';
import { ConfigService } from './config.service';
import { CampusConfig } from '../types/campusConfig.types';

export const DEFAULT_JOURNAL_COVER_INFO = {
  ariaLabel: '',
  buttonText: '',
  color: '',
  entityType: EntityType.Unknown,
  icon: '',
  url: '',
  showBrowzineButton: false,
};

/**
 * This Service is responsible for initiating the call to Third Iron article/journal endpoints
 * to retrieve a Journal Cover image url
 */
@Injectable({
  providedIn: 'root',
})
export class JournalCoverService {
  constructor(
    private httpService: HttpService,
    private searchEntityService: SearchEntityService,
    private configService: ConfigService
  ) {}

  getJournalCoverUrl(entity: SearchEntity): Observable<string> {
    // Route cover enhancement based on cover-eligibility (shouldEnhanceCover) and
    // available identifiers, rather than getEntityType (which is DOI-centric for articles).
    const shouldEnhanceCover = this.searchEntityService.shouldEnhanceCover(entity);
    if (!shouldEnhanceCover) {
      return of('');
    }

    const isArticle = this.searchEntityService.isArticle(entity);
    const doi = this.searchEntityService.getDoi(entity);
    // getIssns, as the buttons use, so both lookups share one cached response (and the API records
    // one problematic-journal impression, not two).
    const issn = this.searchEntityService.getIssns(entity);

    // If a DOI is present, use the article endpoint (it returns the journal via include=journal).
    if (isArticle && doi) {
      return this.firstCampusCover(campus =>
        this.httpService
          .getArticle(doi, campus)
          .pipe(map(res => this.transformRes(res, EntityType.Article)))
      );
    }

    // Otherwise, if an ISSN is present (journals and ISSN-only articles), use the journal endpoint.
    if (issn) {
      return this.firstCampusCover(campus =>
        this.httpService
          .getJournal(issn, campus)
          .pipe(map(res => this.transformRes(res, EntityType.Journal)))
      );
    }

    return of('');
  }

  /**
   * The cover from the first campus, in campus order, that returns one; '' when none does. A
   * single-campus view has one campus, so this is one lookup, as before.
   *
   * Campuses are tried one at a time and only until one has a cover, since covers are expected to
   * match across campuses. A campus whose lookup fails counts as having no cover. The buttons look
   * the record up against every campus, so these responses usually come from HttpService's cache.
   */
  private firstCampusCover(
    lookupCover: (campus: CampusConfig) => Observable<string>
  ): Observable<string> {
    const coverPerCampus$ = this.configService.getCampuses().map(campus =>
      defer(() =>
        lookupCover(campus).pipe(
          take(1),
          catchError(() => of(''))
        )
      )
    );
    return concat(...coverPerCampus$).pipe(first(coverUrl => !!coverUrl, ''));
  }

  transformRes(response: ApiResult, type: EntityType): string {
    const data = this.httpService.getData(response);
    const journal = this.httpService.getIncludedJournal(response);

    // If our response object data isn't an Article and isn't a Journal,
    // we can't proceed, so return empty string
    if (!this.httpService.isArticle(data) && !this.httpService.isJournal(data)) {
      return '';
    }

    const coverImageUrl = this.getCoverImageUrl(type, data, journal);
    const defaultCoverImage = this.isDefaultCoverImage(coverImageUrl);

    if (coverImageUrl && !defaultCoverImage && this.configService.showJournalCoverImages()) {
      return coverImageUrl;
    }

    return '';
  }

  private getCoverImageUrl(
    type: EntityType,
    data: ArticleData | JournalData,
    journal: JournalData | null
  ): string {
    let coverImageUrl = '';

    if (type === EntityType.Journal && this.httpService.isJournal(data)) {
      if (data && data.coverImageUrl) {
        coverImageUrl = data.coverImageUrl;
      }
    }

    if (type === EntityType.Article) {
      if (journal && journal.coverImageUrl) {
        coverImageUrl = journal.coverImageUrl;
      }
    }

    return coverImageUrl;
  }

  private isDefaultCoverImage(coverImageUrl: string): boolean {
    return !!(coverImageUrl && coverImageUrl.toLowerCase().indexOf('default') > -1);
  }
}
