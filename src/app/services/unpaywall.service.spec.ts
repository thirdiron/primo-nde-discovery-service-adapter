import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';

import { UnpaywallService } from './unpaywall.service';
import { MOCK_MODULE_PARAMETERS } from './config.service.spec';
import { ButtonType } from '../shared/button-type.enum';
import { EntityType } from '../shared/entity-type.enum';
import { HttpService } from './http.service';
import { DEFAULT_DISPLAY_WATERFALL_RESPONSE } from '../shared/displayWaterfall.constants';
import { UnpaywallUrls } from '../types/unpaywall.types';

describe('UnpaywallService', () => {
  let service: UnpaywallService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        UnpaywallService,
        {
          provide: HttpService,
          useValue: {
            getData: () => ({}),
            isArticle: () => false,
          },
        },
        {
          provide: 'MODULE_PARAMETERS',
          useValue: MOCK_MODULE_PARAMETERS,
        },
      ],
    });
    service = TestBed.inject(UnpaywallService);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  describe('makeUnpaywallCall (doi decoding)', () => {
    it('should decode an encoded DOI before passing it to the Unpaywall library (prevents %2F -> %252F)', async () => {
      const encodedDoi = '10.1038%2Fs41467-021-26227-6';
      const expectedUnencodedDoi = '10.1038/s41467-021-26227-6';

      const getUnpaywallUrls = jasmine
        .createSpy('getUnpaywallUrls')
        .and.returnValue(Promise.resolve({} as UnpaywallUrls));

      // Ensure initUnpaywallClient() short-circuits and uses our spy client.
      (service as any).unpaywallClient = { getUnpaywallUrls };

      await firstValueFrom(
        service.makeUnpaywallCall(
          { status: 404, body: { data: {} } } as any,
          DEFAULT_DISPLAY_WATERFALL_RESPONSE,
          encodedDoi
        )
      );

      expect(getUnpaywallUrls).toHaveBeenCalledWith(expectedUnencodedDoi);
    });

    it('should pass through an already-unencoded DOI unchanged', async () => {
      const unencodedDoi = '10.1038/s41467-021-26227-6';

      const getUnpaywallUrls = jasmine
        .createSpy('getUnpaywallUrls')
        .and.returnValue(Promise.resolve({} as UnpaywallUrls));

      (service as any).unpaywallClient = { getUnpaywallUrls };

      await firstValueFrom(
        service.makeUnpaywallCall(
          { status: 404, body: { data: {} } } as any,
          DEFAULT_DISPLAY_WATERFALL_RESPONSE,
          unencodedDoi
        )
      );

      expect(getUnpaywallUrls).toHaveBeenCalledWith(unencodedDoi);
    });

    it('should fall back safely when DOI contains malformed percent-encoding', async () => {
      // decodeURIComponent('...%2G...') throws, so we should pass the original string through.
      const malformedEncodedDoi = '10.1038%2Gs41467-021-26227-6';

      const getUnpaywallUrls = jasmine
        .createSpy('getUnpaywallUrls')
        .and.returnValue(Promise.resolve({} as UnpaywallUrls));

      (service as any).unpaywallClient = { getUnpaywallUrls };

      await firstValueFrom(
        service.makeUnpaywallCall(
          { status: 404, body: { data: {} } } as any,
          DEFAULT_DISPLAY_WATERFALL_RESPONSE,
          malformedEncodedDoi
        )
      );

      expect(getUnpaywallUrls).toHaveBeenCalledWith(malformedEncodedDoi);
    });
  });

  describe('makeUnpaywallCall (preserves existing display info)', () => {
    it('should preserve Browzine button fields when Unpaywall returns a main URL', async () => {
      const doi = '10.1038%2Fs41467-021-26227-6';

      const getUnpaywallUrls = jasmine.createSpy('getUnpaywallUrls').and.returnValue(
        Promise.resolve({
          linkHostType: 'repository',
          articleLinkUrl: 'https://example.com/unpaywall-article',
        } as UnpaywallUrls)
      );

      // Ensure initUnpaywallClient() short-circuits and uses our spy client.
      (service as any).unpaywallClient = { getUnpaywallUrls };

      const displayInfoWithBrowzine = {
        ...DEFAULT_DISPLAY_WATERFALL_RESPONSE,
        entityType: EntityType.Article,
        browzineUrl: 'https://browzine.com/libraries/XXX/journals/123',
        showBrowzineButton: true,
      };

      const result = await firstValueFrom(
        service.makeUnpaywallCall(
          { status: 404, body: { data: {} } } as any,
          displayInfoWithBrowzine,
          doi
        )
      );

      expect(result.mainButtonType).toBe(ButtonType.UnpaywallArticleLink);
      expect(result.mainUrl).toBe('https://example.com/unpaywall-article');
      expect(result.browzineUrl).toBe(displayInfoWithBrowzine.browzineUrl);
      expect(result.showBrowzineButton).toBeTrue();
    });
  });

  describe('makeUnpaywallCall (caching by DOI)', () => {
    const notFound = { status: 404, body: { data: {} } } as any;
    const unpaywallUrls = {
      linkHostType: 'publisher',
      articleLinkUrl: 'https://example.com/unpaywall-article',
    } as UnpaywallUrls;

    const call = (doi: string, articleResponse = notFound) =>
      firstValueFrom(
        service.makeUnpaywallCall(articleResponse, DEFAULT_DISPLAY_WATERFALL_RESPONSE, doi)
      );

    let getUnpaywallUrls: jasmine.Spy;

    beforeEach(() => {
      getUnpaywallUrls = jasmine
        .createSpy('getUnpaywallUrls')
        .and.returnValue(Promise.resolve(unpaywallUrls));
      (service as any).unpaywallClient = { getUnpaywallUrls };
    });

    it('makes one Unpaywall request for repeated calls with the same DOI (one per campus)', async () => {
      const results = await Promise.all([call('10.1/a'), call('10.1/a')]);
      const later = await call('10.1/a');

      expect(getUnpaywallUrls).toHaveBeenCalledTimes(1);
      for (const result of [...results, later]) {
        expect(result.mainUrl).toBe('https://example.com/unpaywall-article');
      }
    });

    it('shares the entry between the encoded and decoded forms of a DOI', async () => {
      await call('10.1038%2Fabc');
      await call('10.1038/abc');

      expect(getUnpaywallUrls).toHaveBeenCalledOnceWith('10.1038/abc');
    });

    it('requests different DOIs separately', async () => {
      await call('10.1/a');
      await call('10.1/b');

      expect(getUnpaywallUrls.calls.allArgs()).toEqual([['10.1/a'], ['10.1/b']]);
    });

    it('does not cache a request the client rejects, so the next call retries', async () => {
      getUnpaywallUrls.and.returnValues(
        Promise.reject(new Error('network')),
        Promise.resolve(unpaywallUrls)
      );

      const failed = await call('10.1/a');
      const retried = await call('10.1/a');

      expect(getUnpaywallUrls).toHaveBeenCalledTimes(2);
      expect(failed).toEqual(DEFAULT_DISPLAY_WATERFALL_RESPONSE);
      expect(retried.mainUrl).toBe('https://example.com/unpaywall-article');
    });

    it("applies each campus's avoidUnpaywallPublisherLinks to the shared result", async () => {
      const httpService = TestBed.inject(HttpService);
      spyOn(httpService, 'isArticle').and.returnValue(true);
      spyOn(httpService, 'getData').and.returnValues(
        { avoidUnpaywallPublisherLinks: true } as any,
        { avoidUnpaywallPublisherLinks: false } as any
      );

      const avoidingCampus = await call('10.1/a');
      const otherCampus = await call('10.1/a');

      expect(getUnpaywallUrls).toHaveBeenCalledTimes(1);
      expect(avoidingCampus).toEqual(DEFAULT_DISPLAY_WATERFALL_RESPONSE);
      expect(otherCampus.mainButtonType).toBe(ButtonType.UnpaywallArticleLink);
    });
  });

  describe('makeUnpaywallCall (caching by response status, real Unpaywall client)', () => {
    // The es6-3i-unpaywall library resolves every failed request as an empty result, so these
    // tests run the real library against a fake `fetch` to cover how each status is cached.
    const openAccessUrl = 'https://example.com/oa-article';
    const openAccessBody = {
      genre: 'journal-article',
      oa_status: 'gold',
      best_oa_location: {
        host_type: 'repository',
        version: 'publishedVersion',
        url_for_landing_page: openAccessUrl,
      },
    };
    const respond = (status: number, body: object = {}) =>
      Promise.resolve(new Response(JSON.stringify(body), { status }));

    let fetchSpy: jasmine.Spy;

    beforeEach(() => {
      fetchSpy = spyOn(window, 'fetch');
      spyOn(console, 'log'); // the library logs network errors
    });

    const call = (doi = '10.1038%2Fabc') =>
      firstValueFrom(
        service.makeUnpaywallCall(
          { status: 404, body: { data: {} } } as any,
          DEFAULT_DISPLAY_WATERFALL_RESPONSE,
          doi
        )
      );

    it('caches a 200 response', async () => {
      fetchSpy.and.returnValue(respond(200, openAccessBody));

      const first = await call();
      const second = await call();

      expect(fetchSpy).toHaveBeenCalledTimes(1);
      expect(first.mainUrl).toBe(openAccessUrl);
      expect(second.mainUrl).toBe(openAccessUrl);
    });

    it('caches a 404 (Unpaywall has no record of the DOI)', async () => {
      fetchSpy.and.returnValue(respond(404));

      const first = await call();
      const second = await call();

      expect(fetchSpy).toHaveBeenCalledTimes(1);
      expect(first).toEqual(DEFAULT_DISPLAY_WATERFALL_RESPONSE);
      expect(second).toEqual(DEFAULT_DISPLAY_WATERFALL_RESPONSE);
    });

    for (const status of [500, 503, 429]) {
      it(`does not cache a ${status}, so the next call retries`, async () => {
        fetchSpy.and.returnValues(respond(status), respond(200, openAccessBody));

        const failed = await call();
        const retried = await call();

        expect(fetchSpy).toHaveBeenCalledTimes(2);
        expect(failed).toEqual(DEFAULT_DISPLAY_WATERFALL_RESPONSE);
        expect(retried.mainUrl).toBe(openAccessUrl);
      });
    }

    it('does not cache a network error, so the next call retries', async () => {
      fetchSpy.and.returnValues(
        Promise.reject(new TypeError('Failed to fetch')),
        respond(200, openAccessBody)
      );

      const failed = await call();
      const retried = await call();

      expect(fetchSpy).toHaveBeenCalledTimes(2);
      expect(failed).toEqual(DEFAULT_DISPLAY_WATERFALL_RESPONSE);
      expect(retried.mainUrl).toBe(openAccessUrl);
    });

    it('tracks the status per DOI when lookups overlap', async () => {
      fetchSpy.and.callFake((url: string) =>
        url.includes(encodeURIComponent('10.1/failing'))
          ? respond(500)
          : respond(200, openAccessBody)
      );

      const [failing, working] = await Promise.all([call('10.1/failing'), call('10.1/working')]);
      await call('10.1/failing');
      await call('10.1/working');

      expect(failing).toEqual(DEFAULT_DISPLAY_WATERFALL_RESPONSE);
      expect(working.mainUrl).toBe(openAccessUrl);
      const requested = fetchSpy.calls.allArgs().map(([url]) => decodeURIComponent(url));
      expect(requested.filter(url => url.includes('10.1/failing')).length).toBe(2);
      expect(requested.filter(url => url.includes('10.1/working')).length).toBe(1);
    });
  });

  describe('makeUnpaywallCall (email sent to Unpaywall, real Unpaywall client)', () => {
    let fetchSpy: jasmine.Spy;
    let warnSpy: jasmine.Spy;

    const useConfig = (overrides: Record<string, unknown>) => {
      TestBed.resetTestingModule();
      TestBed.configureTestingModule({
        providers: [
          UnpaywallService,
          { provide: HttpService, useValue: { getData: () => ({}), isArticle: () => false } },
          {
            provide: 'MODULE_PARAMETERS',
            useValue: { ...MOCK_MODULE_PARAMETERS, ...overrides },
          },
        ],
      });
      service = TestBed.inject(UnpaywallService);
    };
    const useEmail = (unpaywallEmailAddressKey: unknown) => useConfig({ unpaywallEmailAddressKey });

    const requestedUrl = async () => {
      await firstValueFrom(
        service.makeUnpaywallCall(
          { status: 404, body: { data: {} } } as any,
          DEFAULT_DISPLAY_WATERFALL_RESPONSE,
          '10.1038%2Fabc'
        )
      );
      expect(fetchSpy).toHaveBeenCalledTimes(1);
      return fetchSpy.calls.mostRecent().args[0] as string;
    };
    const requestedEmails = async () => new URL(await requestedUrl()).searchParams.getAll('email');

    beforeEach(() => {
      fetchSpy = spyOn(window, 'fetch').and.callFake(() =>
        Promise.resolve(new Response('{}', { status: 404 }))
      );
      warnSpy = spyOn(console, 'warn'); // also catches config warnings from the multi-campus test
    });

    it('sends the configured unpaywallEmailAddressKey instead of the library default', async () => {
      useEmail('library@example.edu');

      expect(await requestedEmails()).toEqual(['library@example.edu']);
    });

    it('keeps the DOI path exactly as the library encoded it', async () => {
      useEmail('library@example.edu');

      const url = new URL(await requestedUrl());

      expect(url.origin).toBe('https://api.unpaywall.org');
      expect(url.pathname).toBe('/v2/10.1038%2Fabc');
    });

    it('trims the configured email', async () => {
      useEmail('  library@example.edu  ');

      expect(await requestedEmails()).toEqual(['library@example.edu']);
    });

    for (const [label, email] of [
      ['missing', undefined],
      ['blank', '   '],
    ] as const) {
      it(`falls back to support+libkey<libraryId>@thirdiron.com when unpaywallEmailAddressKey is ${label}`, async () => {
        useEmail(email);

        expect(await requestedEmails()).toEqual(['support+libkey222@thirdiron.com']);
      });
    }

    it('encodes the + in the fallback email so Unpaywall does not read it as a space', async () => {
      useEmail(undefined);

      expect(await requestedUrl()).toContain('email=support%2Blibkey222%40thirdiron.com');
    });

    it('uses the trimmed top-level libraryId in the fallback email', async () => {
      useConfig({ unpaywallEmailAddressKey: undefined, libraryId: ' 222 ' });

      expect(await requestedEmails()).toEqual(['support+libkey222@thirdiron.com']);
    });

    it('uses campus 1 in a multi-campus view, so every campus shares one email', async () => {
      useConfig({
        unpaywallEmailAddressKey: undefined,
        campusLabelPrefix: 'A:',
        campus2LibraryId: '333',
        campus2ApiKey: 'campus-2-key',
        campus2LabelPrefix: 'B:',
      });

      expect(await requestedEmails()).toEqual(['support+libkey222@thirdiron.com']);
    });

    it('uses the first configured campus when campus 1 has no library ID', async () => {
      useConfig({
        unpaywallEmailAddressKey: undefined,
        libraryId: undefined,
        apiKey: undefined,
        campus2LibraryId: '333',
        campus2ApiKey: 'campus-2-key',
        campus2LabelPrefix: 'B:',
        campus3LibraryId: '444',
        campus3ApiKey: 'campus-3-key',
        campus3LabelPrefix: 'C:',
      });

      expect(await requestedEmails()).toEqual(['support+libkey333@thirdiron.com']);
    });

    it('keeps the TI unpaywall library default email when there is no email or library ID', async () => {
      useConfig({ unpaywallEmailAddressKey: undefined, libraryId: undefined });

      expect(await requestedEmails()).toEqual(['info@thirdiron.com']);
    });

    describe('when Unpaywall rejects the email (HTTP 422)', () => {
      const lookUp = (doi: string) =>
        firstValueFrom(
          service.makeUnpaywallCall(
            { status: 404, body: { data: {} } } as any,
            DEFAULT_DISPLAY_WATERFALL_RESPONSE,
            doi
          )
        );
      const rejectionWarnings = () =>
        warnSpy.calls
          .allArgs()
          .map(([message]) => String(message))
          .filter(message => message.includes('Unpaywall rejected'));

      beforeEach(() => {
        fetchSpy.and.callFake(() =>
          Promise.resolve(
            new Response(JSON.stringify({ error: true, HTTP_status_code: 422 }), { status: 422 })
          )
        );
      });

      it('logs one [TI-NDE] warning per page load, with the configured email', async () => {
        useEmail('placeholder@example.edu');

        await lookUp('10.1/a');
        await lookUp('10.1/b');

        expect(rejectionWarnings()).toEqual([
          '[TI-NDE] Unpaywall rejected the email "placeholder@example.edu" from ' +
            'unpaywallEmailAddressKey (HTTP 422), so ' +
            'Unpaywall links cannot be shown. Set unpaywallEmailAddressKey to a valid institutional ' +
            'email address.',
        ]);
      });

      it('names the fallback email when no email is configured', async () => {
        useEmail(undefined);

        await lookUp('10.1/a');

        expect(rejectionWarnings().length).toBe(1);
        expect(rejectionWarnings()[0]).toContain(
          'the fallback email "support+libkey222@thirdiron.com"'
        );
      });

      it('shows no Unpaywall link and does not cache the rejection', async () => {
        useEmail('placeholder@example.edu');

        const result = await lookUp('10.1/a');
        await lookUp('10.1/a');

        expect(result).toEqual(DEFAULT_DISPLAY_WATERFALL_RESPONSE);
        expect(fetchSpy).toHaveBeenCalledTimes(2);
      });
    });

    it('does not log the rejected-email warning for other failures', async () => {
      useEmail('library@example.edu');
      fetchSpy.and.callFake(() => Promise.resolve(new Response('{}', { status: 500 })));

      await requestedUrl();

      expect(warnSpy.calls.allArgs().some(([m]) => String(m).includes('Unpaywall rejected'))).toBe(
        false
      );
    });
  });

  describe('unpaywallUrlsToDisplayInfo (mapping)', () => {
    it('should return default response when avoiding publisher links and linkHostType is publisher', () => {
      const unpaywallUrls: UnpaywallUrls = {
        linkHostType: 'publisher',
        articlePDFUrl: 'https://publisher.com/article.pdf',
      };

      const result = (service as any).unpaywallUrlsToDisplayInfo(unpaywallUrls, true);
      expect(result).toEqual(DEFAULT_DISPLAY_WATERFALL_RESPONSE);
    });

    it('should prioritize Article PDF over Article Link when both are available', () => {
      const unpaywallUrls: UnpaywallUrls = {
        linkHostType: 'repository',
        articlePDFUrl: 'https://example.com/article.pdf',
        articleLinkUrl: 'https://example.com/article',
      };

      const result = (service as any).unpaywallUrlsToDisplayInfo(unpaywallUrls, false);
      expect(result.mainButtonType).toBe(ButtonType.UnpaywallDirectToPDF);
      expect(result.entityType).toBe(EntityType.Article);
      expect(result.mainUrl).toBe('https://example.com/article.pdf');
    });

    it('should return Article Link when PDF is not enabled but Article Link is enabled', () => {
      TestBed.resetTestingModule();
      TestBed.configureTestingModule({
        providers: [
          UnpaywallService,
          {
            provide: HttpService,
            useValue: {
              getData: () => ({}),
              isArticle: () => false,
            },
          },
          {
            provide: 'MODULE_PARAMETERS',
            useValue: {
              ...MOCK_MODULE_PARAMETERS,
              articlePDFDownloadViaUnpaywallEnabled: false,
              articleLinkViaUnpaywallEnabled: true,
            },
          },
        ],
      });
      service = TestBed.inject(UnpaywallService);

      const unpaywallUrls: UnpaywallUrls = {
        articlePDFUrl: 'https://example.com/article.pdf',
        articleLinkUrl: 'https://example.com/article',
      };

      const result = (service as any).unpaywallUrlsToDisplayInfo(unpaywallUrls, false);
      expect(result.mainButtonType).toBe(ButtonType.UnpaywallArticleLink);
      expect(result.entityType).toBe(EntityType.Article);
      expect(result.mainUrl).toBe('https://example.com/article');
    });

    it('should return Manuscript PDF when enabled and present', () => {
      TestBed.resetTestingModule();
      TestBed.configureTestingModule({
        providers: [
          UnpaywallService,
          {
            provide: HttpService,
            useValue: {
              getData: () => ({}),
              isArticle: () => false,
            },
          },
          {
            provide: 'MODULE_PARAMETERS',
            useValue: {
              ...MOCK_MODULE_PARAMETERS,
              articlePDFDownloadViaUnpaywallEnabled: false,
              articleLinkViaUnpaywallEnabled: false,
              articleAcceptedManuscriptPDFViaUnpaywallEnabled: true,
              articleAcceptedManuscriptArticleLinkViaUnpaywallEnabled: true,
            },
          },
        ],
      });
      service = TestBed.inject(UnpaywallService);

      const unpaywallUrls: UnpaywallUrls = {
        manuscriptArticlePDFUrl: 'https://example.com/manuscript.pdf',
        manuscriptArticleLinkUrl: 'https://example.com/manuscript',
      };

      const result = (service as any).unpaywallUrlsToDisplayInfo(unpaywallUrls, false);
      expect(result.mainButtonType).toBe(ButtonType.UnpaywallManuscriptPDF);
      expect(result.entityType).toBe(EntityType.Article);
      expect(result.mainUrl).toBe('https://example.com/manuscript.pdf');
    });

    it('should return Manuscript Link when Manuscript PDF is disabled but Manuscript Article Link is enabled', () => {
      TestBed.resetTestingModule();
      TestBed.configureTestingModule({
        providers: [
          UnpaywallService,
          {
            provide: HttpService,
            useValue: {
              getData: () => ({}),
              isArticle: () => false,
            },
          },
          {
            provide: 'MODULE_PARAMETERS',
            useValue: {
              ...MOCK_MODULE_PARAMETERS,
              articlePDFDownloadViaUnpaywallEnabled: false,
              articleLinkViaUnpaywallEnabled: false,
              articleAcceptedManuscriptPDFViaUnpaywallEnabled: false,
              articleAcceptedManuscriptArticleLinkViaUnpaywallEnabled: true,
            },
          },
        ],
      });
      service = TestBed.inject(UnpaywallService);

      const unpaywallUrls: UnpaywallUrls = {
        manuscriptArticlePDFUrl: 'https://example.com/manuscript.pdf',
        manuscriptArticleLinkUrl: 'https://example.com/manuscript',
      };

      const result = (service as any).unpaywallUrlsToDisplayInfo(unpaywallUrls, false);
      expect(result.mainButtonType).toBe(ButtonType.UnpaywallManuscriptLink);
      expect(result.entityType).toBe(EntityType.Article);
      expect(result.mainUrl).toBe('https://example.com/manuscript');
    });

    it('should return Manuscript Link when only Manuscript Article Link is present and enabled', () => {
      TestBed.resetTestingModule();
      TestBed.configureTestingModule({
        providers: [
          UnpaywallService,
          {
            provide: HttpService,
            useValue: {
              getData: () => ({}),
              isArticle: () => false,
            },
          },
          {
            provide: 'MODULE_PARAMETERS',
            useValue: {
              ...MOCK_MODULE_PARAMETERS,
              articlePDFDownloadViaUnpaywallEnabled: false,
              articleLinkViaUnpaywallEnabled: false,
              articleAcceptedManuscriptPDFViaUnpaywallEnabled: true,
              articleAcceptedManuscriptArticleLinkViaUnpaywallEnabled: true,
            },
          },
        ],
      });
      service = TestBed.inject(UnpaywallService);

      const unpaywallUrls: UnpaywallUrls = {
        manuscriptArticleLinkUrl: 'https://example.com/manuscript',
      };

      const result = (service as any).unpaywallUrlsToDisplayInfo(unpaywallUrls, false);
      expect(result.mainButtonType).toBe(ButtonType.UnpaywallManuscriptLink);
      expect(result.entityType).toBe(EntityType.Article);
      expect(result.mainUrl).toBe('https://example.com/manuscript');
    });

    it('should return default response when all unpaywall options are disabled', () => {
      TestBed.resetTestingModule();
      TestBed.configureTestingModule({
        providers: [
          UnpaywallService,
          {
            provide: HttpService,
            useValue: {
              getData: () => ({}),
              isArticle: () => false,
            },
          },
          {
            provide: 'MODULE_PARAMETERS',
            useValue: {
              ...MOCK_MODULE_PARAMETERS,
              articlePDFDownloadViaUnpaywallEnabled: false,
              articleLinkViaUnpaywallEnabled: false,
              articleAcceptedManuscriptPDFViaUnpaywallEnabled: false,
              articleAcceptedManuscriptArticleLinkViaUnpaywallEnabled: false,
            },
          },
        ],
      });
      service = TestBed.inject(UnpaywallService);

      const unpaywallUrls: UnpaywallUrls = {
        articlePDFUrl: 'https://example.com/article.pdf',
        articleLinkUrl: 'https://example.com/article',
        manuscriptArticlePDFUrl: 'https://example.com/manuscript.pdf',
        manuscriptArticleLinkUrl: 'https://example.com/manuscript',
      };

      const result = (service as any).unpaywallUrlsToDisplayInfo(unpaywallUrls, false);
      expect(result).toEqual(DEFAULT_DISPLAY_WATERFALL_RESPONSE);
    });
  });
});
