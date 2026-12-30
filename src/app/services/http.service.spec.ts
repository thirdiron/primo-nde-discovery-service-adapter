import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';

import { HttpService } from './http.service';
import { MOCK_MODULE_PARAMETERS } from './config.service.spec';
import { CampusConfig } from '../types/campusConfig.types';
import { ConfigService } from './config.service';

describe('HttpService', () => {
  let httpTesting: HttpTestingController;
  let service: HttpService;

  const responseMeta = {
    ok: true,
    status: 200,
    url: 'https://public-api.thirdiron.com/public/v1/libraries/322/search',
    body: {
      data: [],
      included: [
        {
          id: 18126,
          type: 'journals',
          title: 'theBMJ',
          issn: '09598138',
          sjrValue: 2.567,
          coverImageUrl:
            'https://assets.thirdiron.com/images/covers/0959-8138.png',
          browzineEnabled: true,
          browzineWebLink:
            'https://develop.browzine.com/libraries/XXX/journals/18126',
        },
      ],
    },
  };

  const configure = (moduleParameters: Record<string, unknown>) => {
    TestBed.configureTestingModule({
      providers: [
        HttpService,
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: 'MODULE_PARAMETERS',
          useValue: moduleParameters,
        },
      ],
    });
    httpTesting = TestBed.inject(HttpTestingController);
    service = TestBed.inject(HttpService);
  };

  beforeEach(() => {
    configure(MOCK_MODULE_PARAMETERS);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  describe('response caching', () => {
    const articleRequest = (doi: string) => (req: { urlWithParams: string }) =>
      req.urlWithParams.includes(`/articles/doi/${doi}?`);
    const journalRequest = (issn: string) => (req: { urlWithParams: string }) =>
      req.urlWithParams.includes(`/search?issns=${issn}`);

    beforeEach(() => {
      spyOn(console, 'error');
    });

    afterEach(() => {
      httpTesting.verify();
    });

    it('shares one in-flight article request between concurrent callers', () => {
      const results: any[] = [];
      service.getArticle('10.1/a').subscribe(res => results.push(res.body));
      service.getArticle('10.1/a').subscribe(res => results.push(res.body));

      httpTesting.expectOne(articleRequest('10.1/a')).flush(responseMeta.body);

      expect(results).toEqual([responseMeta.body, responseMeta.body]);
    });

    it('reuses a completed article response without another request', () => {
      service.getArticle('10.1/a').subscribe();
      httpTesting.expectOne(articleRequest('10.1/a')).flush(responseMeta.body);

      let body: any;
      service.getArticle('10.1/a').subscribe(res => (body = res.body));

      httpTesting.expectNone(articleRequest('10.1/a'));
      expect(body).toEqual(responseMeta.body);
    });

    it('keeps the request alive for later callers when the first caller unsubscribes', () => {
      const sub = service.getArticle('10.1/a').subscribe();
      const req = httpTesting.expectOne(articleRequest('10.1/a'));
      sub.unsubscribe();

      expect(req.cancelled).toBeFalse();
      req.flush(responseMeta.body);

      let body: any;
      service.getArticle('10.1/a').subscribe(res => (body = res.body));
      expect(body).toEqual(responseMeta.body);
    });

    it('requests different DOIs separately', () => {
      service.getArticle('10.1/a').subscribe();
      service.getArticle('10.1/b').subscribe();

      httpTesting.expectOne(articleRequest('10.1/a')).flush(responseMeta.body);
      httpTesting.expectOne(articleRequest('10.1/b')).flush(responseMeta.body);
    });

    it('caches journal responses by ISSN independently of articles', () => {
      service.getJournal('09598138').subscribe();
      httpTesting.expectOne(journalRequest('09598138')).flush(responseMeta.body);

      service.getJournal('09598138').subscribe();
      httpTesting.expectNone(journalRequest('09598138'));
    });

    it('caches a 404 and replays it as an error with the status preserved', () => {
      const statuses: number[] = [];
      service.getArticle('10.1/missing').subscribe({ error: err => statuses.push(err.status) });
      httpTesting
        .expectOne(articleRequest('10.1/missing'))
        .flush(null, { status: 404, statusText: 'Not Found' });

      service.getArticle('10.1/missing').subscribe({ error: err => statuses.push(err.status) });

      httpTesting.expectNone(articleRequest('10.1/missing'));
      expect(statuses).toEqual([404, 404]);
    });

    it('does not cache other errors, so the next call retries', () => {
      let status: number | undefined;
      service.getArticle('10.1/a').subscribe({ error: err => (status = err.status) });
      httpTesting
        .expectOne(articleRequest('10.1/a'))
        .flush(null, { status: 500, statusText: 'Server Error' });
      expect(status).toBe(500);

      let body: any;
      service.getArticle('10.1/a').subscribe(res => (body = res.body));
      httpTesting.expectOne(articleRequest('10.1/a')).flush(responseMeta.body);

      expect(body).toEqual(responseMeta.body);
    });

    describe('expiration', () => {
      const ttl = HttpService.CACHE_TTL_MS;
      const start = new Date('2026-01-01T00:00:00Z').getTime();
      let now: number;

      beforeEach(() => {
        now = start;
        spyOn(Date, 'now').and.callFake(() => now);
      });

      it('reuses a cached response just before the TTL', () => {
        service.getArticle('10.1/a').subscribe();
        httpTesting.expectOne(articleRequest('10.1/a')).flush(responseMeta.body);

        now = start + ttl - 1;
        service.getArticle('10.1/a').subscribe();
        httpTesting.expectNone(articleRequest('10.1/a'));
      });

      it('re-fetches once the TTL has elapsed', () => {
        service.getArticle('10.1/a').subscribe();
        httpTesting.expectOne(articleRequest('10.1/a')).flush(responseMeta.body);

        now = start + ttl;
        let body: any;
        service.getArticle('10.1/a').subscribe(res => (body = res.body));
        httpTesting.expectOne(articleRequest('10.1/a')).flush(responseMeta.body);
        expect(body).toEqual(responseMeta.body);

        // The fresh response is cached again.
        service.getArticle('10.1/a').subscribe();
        httpTesting.expectNone(articleRequest('10.1/a'));
      });

      it('does not extend the TTL when an entry is read', () => {
        service.getArticle('10.1/a').subscribe();
        httpTesting.expectOne(articleRequest('10.1/a')).flush(responseMeta.body);

        now = start + ttl - 1;
        service.getArticle('10.1/a').subscribe();
        httpTesting.expectNone(articleRequest('10.1/a'));

        now = start + ttl;
        service.getArticle('10.1/a').subscribe();
        httpTesting.expectOne(articleRequest('10.1/a')).flush(responseMeta.body);
      });

      it('expires cached 404s so records added later are picked up', () => {
        service.getJournal('00000000').subscribe({ error: () => {} });
        httpTesting
          .expectOne(journalRequest('00000000'))
          .flush(null, { status: 404, statusText: 'Not Found' });

        now = start + ttl;
        let body: any;
        service.getJournal('00000000').subscribe(res => (body = res.body));
        httpTesting.expectOne(journalRequest('00000000')).flush(responseMeta.body);
        expect(body).toEqual(responseMeta.body);
      });
    });

    it('evicts the least recently used entry beyond the cap', () => {
      const max = HttpService.MAX_CACHED_RESPONSES_PER_CAMPUS;
      for (let i = 0; i < max; i++) {
        service.getArticle(`10.1/${i}`).subscribe();
        httpTesting.expectOne(articleRequest(`10.1/${i}`)).flush(responseMeta.body);
      }

      // Touch the oldest so it becomes most recently used, then push one more in.
      service.getArticle('10.1/0').subscribe();
      service.getArticle('10.1/new').subscribe();
      httpTesting.expectOne(articleRequest('10.1/new')).flush(responseMeta.body);

      service.getArticle('10.1/0').subscribe();
      httpTesting.expectNone(articleRequest('10.1/0'));

      service.getArticle('10.1/1').subscribe();
      httpTesting.expectOne(articleRequest('10.1/1')).flush(responseMeta.body);
    });
  });
  describe('campuses', () => {
    const apiBase = 'https://public-api.thirdiron.com/public/v1/libraries';
    const campus1: CampusConfig = {
      index: 1,
      libraryId: MOCK_MODULE_PARAMETERS.libraryId,
      apiKey: MOCK_MODULE_PARAMETERS.apiKey,
      labelPrefix: 'A:',
    };
    const campus2: CampusConfig = {
      index: 2,
      libraryId: '333',
      apiKey: 'campus-2-key',
      labelPrefix: 'B:',
    };
    const requestTo = (libraryId: string, path: string) => (req: { urlWithParams: string }) =>
      req.urlWithParams.startsWith(`${apiBase}/${libraryId}/${path}`);

    afterEach(() => {
      httpTesting.verify();
    });

    it('requests an article with the campus library ID and API key', () => {
      service.getArticle('10.1/a', campus2).subscribe();

      const req = httpTesting.expectOne(requestTo('333', 'articles/doi/10.1/a?'));
      expect(req.request.urlWithParams).toContain('access_token=campus-2-key');
      req.flush(responseMeta.body);
    });

    it('requests a journal with the campus library ID and API key', () => {
      service.getJournal('09598138', campus2).subscribe();

      const req = httpTesting.expectOne(requestTo('333', 'search?issns=09598138'));
      expect(req.request.urlWithParams).toContain('access_token=campus-2-key');
      req.flush(responseMeta.body);
    });

    it('uses the top-level libraryId and apiKey when no campus is given', () => {
      service.getArticle('10.1/a').subscribe();

      const req = httpTesting.expectOne(requestTo('222', 'articles/doi/10.1/a?'));
      expect(req.request.urlWithParams).toContain(`access_token=${MOCK_MODULE_PARAMETERS.apiKey}`);
      req.flush(responseMeta.body);
    });

    it('caches the same DOI separately per campus, so no campus gets another campus response', () => {
      const campus1Body = { data: { id: 1, doi: '10.1/a' } };
      const campus2Body = { data: { id: 2, doi: '10.1/a' } };
      const bodies: Record<string, any> = {};

      service.getArticle('10.1/a', campus1).subscribe(res => (bodies['1'] = res.body));
      service.getArticle('10.1/a', campus2).subscribe(res => (bodies['2'] = res.body));
      httpTesting.expectOne(requestTo('222', 'articles/doi/10.1/a?')).flush(campus1Body);
      httpTesting.expectOne(requestTo('333', 'articles/doi/10.1/a?')).flush(campus2Body);

      // Cached reads keep returning each campus's own response.
      service.getArticle('10.1/a', campus2).subscribe(res => (bodies['2-cached'] = res.body));
      service.getArticle('10.1/a', campus1).subscribe(res => (bodies['1-cached'] = res.body));

      expect(bodies).toEqual({
        '1': campus1Body,
        '2': campus2Body,
        '2-cached': campus2Body,
        '1-cached': campus1Body,
      });
    });

    it('caches the same ISSN separately per campus', () => {
      service.getJournal('09598138', campus1).subscribe();
      service.getJournal('09598138', campus2).subscribe();

      httpTesting.expectOne(requestTo('222', 'search?issns=09598138')).flush(responseMeta.body);
      httpTesting.expectOne(requestTo('333', 'search?issns=09598138')).flush(responseMeta.body);
    });

    it('sends the same token for a no-campus call and campus 1, which share a cache entry', () => {
      TestBed.resetTestingModule();
      configure({ ...MOCK_MODULE_PARAMETERS, apiKey: ` ${MOCK_MODULE_PARAMETERS.apiKey} ` });
      const [configuredCampus1] = TestBed.inject(ConfigService).getCampuses();

      service.getArticle('10.1/a').subscribe();
      service.getArticle('10.1/a', configuredCampus1).subscribe();

      const req = httpTesting.expectOne(requestTo('222', 'articles/doi/10.1/a?'));
      expect(req.request.urlWithParams).toContain(`access_token=${MOCK_MODULE_PARAMETERS.apiKey}`);
      expect(req.request.urlWithParams).not.toContain('access_token=%20');
      expect(req.request.urlWithParams).not.toContain('access_token= ');
      req.flush(responseMeta.body);
    });

    it('shares one request between a no-campus call and campus 1 (same library)', () => {
      service.getArticle('10.1/a').subscribe();
      service.getArticle('10.1/a', campus1).subscribe();

      httpTesting.expectOne(requestTo('222', 'articles/doi/10.1/a?')).flush(responseMeta.body);
    });

    describe('cache size', () => {
      const maxEntries = () => (service as any).responseCache.maxEntries;

      it('holds MAX_CACHED_RESPONSES_PER_CAMPUS entries for a single campus', () => {
        expect(maxEntries()).toBe(HttpService.MAX_CACHED_RESPONSES_PER_CAMPUS);
      });

      it('scales with the number of campuses in multi-campus mode', () => {
        TestBed.resetTestingModule();
        configure({
          ...MOCK_MODULE_PARAMETERS,
          campusLabelPrefix: 'A:',
          campus2LibraryId: '333',
          campus2ApiKey: 'campus-2-key',
          campus2LabelPrefix: 'B:',
        });

        expect(maxEntries()).toBe(HttpService.MAX_CACHED_RESPONSES_PER_CAMPUS * 2);
      });
    });
  });

  describe('getProblematicJournalNoticeUrl', () => {
    const noticeUrl = 'https://libkey.io/libraries/222/journals/42999';
    const searchResponse = (data: unknown) => ({ ...responseMeta, body: { data } }) as any;

    it('returns the notice URL of a flagged journal', () => {
      const response = searchResponse([
        {
          id: 42999,
          issn: '19415923',
          browzineEnabled: true,
          problematicJournalNoticeUrl: noticeUrl,
        },
      ]);
      expect(service.getProblematicJournalNoticeUrl(response)).toBe(noticeUrl);
    });

    it('finds a flagged journal that is not BrowZine-enabled, which getData drops', () => {
      const response = searchResponse([
        { id: 1, issn: '00284793', browzineEnabled: true },
        {
          id: 42999,
          issn: '19415923',
          browzineEnabled: false,
          problematicJournalNoticeUrl: noticeUrl,
        },
      ]);
      expect(service.getProblematicJournalNoticeUrl(response)).toBe(noticeUrl);
    });

    it('returns an empty string when no journal is flagged', () => {
      const response = searchResponse([{ id: 1, issn: '00284793', browzineEnabled: true }]);
      expect(service.getProblematicJournalNoticeUrl(response)).toBe('');
    });

    it('returns an empty string for an article response', () => {
      const response = searchResponse({ id: 1, doi: '10.1/a' });
      expect(service.getProblematicJournalNoticeUrl(response)).toBe('');
    });
  });
});
