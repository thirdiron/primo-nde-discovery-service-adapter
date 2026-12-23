import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { JournalCoverService } from './journal-cover.service';
import { MOCK_MODULE_PARAMETERS } from './config.service.spec';
import { SearchEntity } from '../types/searchEntity.types';
import { HttpService } from './http.service';
import { ConfigService } from './config.service';

describe('JournalCoverService', () => {
  let httpTesting: HttpTestingController;
  let service: JournalCoverService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        JournalCoverService,
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: 'MODULE_PARAMETERS',
          useValue: MOCK_MODULE_PARAMETERS,
        },
      ],
    });
    httpTesting = TestBed.inject(HttpTestingController);
    service = TestBed.inject(JournalCoverService);
  });

  afterEach(() => {
    httpTesting.verify();
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('fetches a journal cover for an ISSN-only article (article without DOI but with ISSN)', () => {
    const entity = {
      pnx: {
        display: { type: ['article'] },
        addata: { issn: ['1234-5678'] },
      },
    } as unknown as SearchEntity;

    let actual = 'UNSET';
    service.getJournalCoverUrl(entity).subscribe(url => {
      actual = url;
    });

    // Should use the journal search endpoint (ISSN is normalized to "12345678")
    const req = httpTesting.expectOne(
      r => r.url.includes('/search') && r.url.includes('issns=12345678')
    );
    expect(req.request.method).toBe('GET');

    req.flush({
      data: [
        {
          browzineEnabled: true,
          coverImageUrl: 'https://example.com/cover.jpg',
          id: 1,
          issn: '12345678',
          sjrValue: 0,
          title: 'Test Journal',
          type: 'journal',
        },
      ],
    });

    expect(actual).toBe('https://example.com/cover.jpg');
  });

  it('fetches an article by DOI and returns the included journal cover image', () => {
    const entity = {
      pnx: {
        display: { type: ['article'] },
        addata: { doi: ['10.1234/abc'] },
      },
    } as unknown as SearchEntity;

    let actual = 'UNSET';
    service.getJournalCoverUrl(entity).subscribe(url => {
      actual = url;
    });

    const req = httpTesting.expectOne(
      r => r.url.includes('/articles/doi/') && r.url.includes('10.1234%2Fabc')
    );
    expect(req.request.method).toBe('GET');

    req.flush({
      data: {
        doi: '10.1234/abc',
      },
      included: [
        {
          issn: '12345678',
          coverImageUrl: 'https://example.com/article-journal-cover.jpg',
        },
      ],
    });

    expect(actual).toBe('https://example.com/article-journal-cover.jpg');
  });

  it('returns empty string and makes no HTTP calls when shouldEnhanceCover is false', () => {
    const entity = {
      pnx: {
        display: { type: ['article'] },
        addata: {},
      },
    } as unknown as SearchEntity;

    let actual = 'UNSET';
    service.getJournalCoverUrl(entity).subscribe(url => {
      actual = url;
    });

    httpTesting.expectNone(() => true);
    expect(actual).toBe('');
  });

  it('returns empty string when article cover lookup errors', () => {
    const entity = {
      pnx: {
        display: { type: ['article'] },
        addata: { doi: ['10.1234/abc'] },
      },
    } as unknown as SearchEntity;

    let actual = 'UNSET';
    service.getJournalCoverUrl(entity).subscribe(url => {
      actual = url;
    });

    const req = httpTesting.expectOne(
      r => r.url.includes('/articles/doi/') && r.url.includes('10.1234%2Fabc')
    );
    req.flush(
      { message: 'not found' },
      {
        status: 404,
        statusText: 'Not Found',
      }
    );

    expect(actual).toBe('');
  });

  it('returns empty string when journal cover lookup errors', () => {
    const entity = {
      pnx: {
        display: { type: ['journal'] },
        addata: { issn: ['1234-5678'] },
      },
    } as unknown as SearchEntity;

    let actual = 'UNSET';
    service.getJournalCoverUrl(entity).subscribe(url => {
      actual = url;
    });

    const req = httpTesting.expectOne(
      r => r.url.includes('/search') && r.url.includes('issns=12345678')
    );
    req.flush(
      { message: 'server error' },
      {
        status: 500,
        statusText: 'Server Error',
      }
    );

    expect(actual).toBe('');
  });

  it('looks a journal up by its print ISSN and eISSN, sharing the request the buttons make', () => {
    const entity = {
      pnx: {
        display: { type: ['journal'] },
        addata: { issn: ['1941-5923'], eissn: ['1941-5924'] },
      },
    } as unknown as SearchEntity;
    const coverUrl = 'https://assets.thirdiron.com/images/covers/1941-5923.png';

    // The buttons look the record up first (ButtonInfoService passes getIssns to getJournal).
    TestBed.inject(HttpService).getJournal('19415923%2C19415924').subscribe();
    httpTesting
      .expectOne(r => r.url.includes('/search?issns=19415923%2C19415924'))
      .flush({
        data: [{ id: 42999, issn: '19415923', browzineEnabled: true, coverImageUrl: coverUrl }],
      });

    let actual = 'UNSET';
    service.getJournalCoverUrl(entity).subscribe(url => (actual = url));

    // One request per record: a second one would also double the API's problematic-journal impressions.
    httpTesting.expectNone(() => true);
    expect(actual).toBe(coverUrl);
  });

  describe('multi-campus', () => {
    const MULTI_CAMPUS_PARAMETERS = {
      ...MOCK_MODULE_PARAMETERS,
      campusLabelPrefix: 'NTK:',
      campus2LibraryId: '333',
      campus2ApiKey: 'campus-2-key',
      campus2LabelPrefix: 'VSCHT:',
      campus3LibraryId: '444',
      campus3ApiKey: 'campus-3-key',
      campus3LabelPrefix: 'UOCHB:',
    };

    const articleEntity = {
      pnx: {
        display: { type: ['article'] },
        addata: { doi: ['10.1234/abc'] },
      },
    } as unknown as SearchEntity;

    const journalEntity = {
      pnx: {
        display: { type: ['journal'] },
        addata: { issn: ['1234-5678'] },
      },
    } as unknown as SearchEntity;

    const useParameters = (parameters: Record<string, unknown>) => {
      TestBed.resetTestingModule();
      TestBed.configureTestingModule({
        providers: [
          JournalCoverService,
          provideHttpClient(),
          provideHttpClientTesting(),
          { provide: 'MODULE_PARAMETERS', useValue: parameters },
        ],
      });
      httpTesting = TestBed.inject(HttpTestingController);
      service = TestBed.inject(JournalCoverService);
    };

    const articleRequest = (libraryId: string) =>
      httpTesting.expectOne(r => r.url.includes(`/libraries/${libraryId}/articles/doi/`));
    const journalRequest = (libraryId: string) =>
      httpTesting.expectOne(r => r.url.includes(`/libraries/${libraryId}/search?issns=`));
    const noRequestFor = (libraryId: string) =>
      httpTesting.expectNone(r => r.url.includes(`/libraries/${libraryId}/`));

    const articleWithCover = (coverImageUrl: string) => ({
      data: { doi: '10.1234/abc' },
      included: [{ issn: '12345678', coverImageUrl }],
    });
    const journalWithCover = (coverImageUrl: string) => ({
      data: [{ id: 1, issn: '12345678', type: 'journal', browzineEnabled: true, coverImageUrl }],
    });
    const DEFAULT_COVER = 'https://assets.thirdiron.com/images/covers/default.png';

    const subscribe = (entity: SearchEntity) => {
      const result = { url: 'UNSET', completed: false };
      service.getJournalCoverUrl(entity).subscribe({
        next: url => (result.url = url),
        complete: () => (result.completed = true),
      });
      return result;
    };

    beforeEach(() => useParameters(MULTI_CAMPUS_PARAMETERS));

    it("uses campus 1's cover without looking the record up against the other campuses", () => {
      const result = subscribe(articleEntity);

      articleRequest('222').flush(articleWithCover('https://example.com/ntk.jpg'));

      noRequestFor('333');
      noRequestFor('444');
      expect(result).toEqual({ url: 'https://example.com/ntk.jpg', completed: true });
    });

    it("falls back to campus 2's cover when campus 1 returns the default cover", () => {
      const result = subscribe(articleEntity);

      articleRequest('222').flush(articleWithCover(DEFAULT_COVER));
      articleRequest('333').flush(articleWithCover('https://example.com/vscht.jpg'));

      noRequestFor('444');
      expect(result.url).toBe('https://example.com/vscht.jpg');
    });

    it('tries the next campus when a lookup fails or the record is not found', () => {
      const result = subscribe(articleEntity);

      articleRequest('222').flush(
        { message: 'server error' },
        { status: 500, statusText: 'Server Error' }
      );
      articleRequest('333').flush(
        { message: 'not found' },
        { status: 404, statusText: 'Not Found' }
      );
      articleRequest('444').flush(articleWithCover('https://example.com/uochb.jpg'));

      expect(result.url).toBe('https://example.com/uochb.jpg');
    });

    it('does not look up the next campus until the previous one has answered', () => {
      subscribe(articleEntity);

      const campus1 = articleRequest('222');
      noRequestFor('333');

      campus1.flush(articleWithCover(DEFAULT_COVER));
      articleRequest('333').flush(articleWithCover('https://example.com/vscht.jpg'));
    });

    it('returns an empty string when no campus has a cover', () => {
      const result = subscribe(articleEntity);

      articleRequest('222').flush(articleWithCover(DEFAULT_COVER));
      articleRequest('333').flush(articleWithCover(''));
      articleRequest('444').flush(
        { message: 'not found' },
        { status: 404, statusText: 'Not Found' }
      );

      expect(result).toEqual({ url: '', completed: true });
    });

    it('falls back through campuses for journal records too', () => {
      const result = subscribe(journalEntity);

      journalRequest('222').flush(journalWithCover(DEFAULT_COVER));
      journalRequest('333').flush(journalWithCover('https://example.com/vscht-journal.jpg'));

      noRequestFor('444');
      expect(result.url).toBe('https://example.com/vscht-journal.jpg');
    });

    it('sends each campus its own API key', () => {
      subscribe(articleEntity);

      const campus1 = articleRequest('222');
      expect(campus1.request.url).toContain(`access_token=${MOCK_MODULE_PARAMETERS.apiKey}`);
      campus1.flush(articleWithCover(DEFAULT_COVER));

      const campus2 = articleRequest('333');
      expect(campus2.request.url).toContain('access_token=campus-2-key');
      campus2.flush(articleWithCover('https://example.com/vscht.jpg'));
    });

    it('reuses the responses the buttons already fetched for each campus', () => {
      const httpService = TestBed.inject(HttpService);
      const [campus1, campus2] = TestBed.inject(ConfigService).getCampuses();
      httpService.getArticle('10.1234%2Fabc', campus1).subscribe();
      httpService.getArticle('10.1234%2Fabc', campus2).subscribe();
      articleRequest('222').flush(articleWithCover(DEFAULT_COVER));
      articleRequest('333').flush(articleWithCover('https://example.com/vscht.jpg'));

      const result = subscribe(articleEntity);

      httpTesting.expectNone(() => true);
      expect(result.url).toBe('https://example.com/vscht.jpg');
    });

    it('starts from the first configured campus when campus 1 is skipped', () => {
      spyOn(console, 'warn'); // "Skipping campus 1" config warning
      useParameters({ ...MULTI_CAMPUS_PARAMETERS, campusLabelPrefix: undefined });

      const result = subscribe(articleEntity);

      noRequestFor('222');
      articleRequest('333').flush(articleWithCover('https://example.com/vscht.jpg'));
      expect(result.url).toBe('https://example.com/vscht.jpg');
    });
  });
});
