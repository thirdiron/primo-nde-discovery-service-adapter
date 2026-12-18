import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';

import { ButtonInfoService, DEFAULT_PRIMO_LINK_LABELS } from './button-info.service';
import { HttpService } from './http.service';
import { EntityType } from '../shared/entity-type.enum';
import { ApiResult, ArticleData, JournalData } from '../types/tiData.types';
import { DisplayWaterfallResponse } from '../types/displayWaterfallResponse.types';
import { SearchEntity } from '../types/searchEntity.types';
import { firstValueFrom, last, of } from 'rxjs';
import { ButtonType } from '../shared/button-type.enum';
import { MOCK_MODULE_PARAMETERS } from './config.service.spec';
import { UnpaywallService } from './unpaywall.service';
import { DEFAULT_DISPLAY_WATERFALL_RESPONSE } from '../shared/displayWaterfall.constants';
import { CampusConfig, CampusDisplayInfo } from '../types/campusConfig.types';
import { UnpaywallUrls } from '../types/unpaywall.types';

const authToken = 'a9c7fb8f-9758-4ff9-9dc9-fcb4cbf32724';
const baseUrl = 'https://public-api.thirdiron.com/public/v1/libraries/222';
const articlePath = `${baseUrl}/articles/doi/10.1002%2Fijc.25451?include=journal,library&access_token=${authToken}`;
const journalPath = `${baseUrl}/search?issns=00284793&access_token=${authToken}`;

const articleSearchEntity: SearchEntity = {
  pnx: {
    addata: {
      doi: ['10.1002/ijc.25451'],
    },
    display: {
      title: ['a test article title'],
      type: ['article'],
      oa: ['"free_for_read"'],
    },
  },
};

const journalSearchEntity: SearchEntity = {
  pnx: {
    addata: {
      issn: ['00284793'],
    },
    display: {
      title: ['a test journal title'],
      type: ['journal'],
    },
  },
};

const journalData: JournalData[] = [
  {
    id: 10292,
    type: 'journals',
    title: 'New England Journal of Medicine (NEJM)',
    issn: '00284793',
    coverImageUrl: 'https://assets.thirdiron.com/images/covers/0028-4793.png',
    browzineEnabled: true,
    browzineWebLink: 'https://browzine.com/libraries/XXX/journals/10292',
    sjrValue: 1.1,
  },
  {
    id: 10289,
    type: 'journals',
    title: 'The Boston Medical and Surgical Journal',
    issn: '00966762',
    coverImageUrl: 'https://assets.thirdiron.com/default-journal-cover.png',
    browzineEnabled: false,
    externalLink:
      'http://za2uf4ps7f.search.serialssolutions.com/?V=1.0&N=100&L=za2uf4ps7f&S=I_M&C=0096-6762',
    sjrValue: 1.1,
  },
];

// Shaped like the production response for American Journal of Case Reports (CMS journal 42999).
const problematicJournalNoticeUrl = 'https://libkey.io/libraries/222/journals/42999';
const flaggedJournal: JournalData = {
  id: 42999,
  type: 'journals',
  title: 'American Journal of Case Reports',
  issn: '19415923',
  sjrValue: 0.276,
  coverImageUrl: 'https://s3.amazonaws.com/thirdiron-assets/images/covers/1941-5923.png',
  browzineEnabled: true,
  browzineWebLink: 'https://browzine.com/libraries/222/journals/42999',
  problematicJournalNoticeUrl,
};

const articleData: ArticleData = {
  id: 55134408,
  type: 'articles',
  title: 'New England Journal of Medicine reconsiders relationship with industry',
  date: '2015-05-12',
  doi: '10.1002/ijc.25451',
  authors: 'McCarthy, M.',
  inPress: false,
  availableThroughBrowzine: true,
  openAccess: false,
  bestIntegratorLink: '',
  unpaywallUsable: true,
  browzineWebLink:
    'https://browzine.com/libraries/XXX/journals/18126/issues/7764583?showArticleInContext=doi:10.1136/bmj.h2575',
  fullTextFile: 'https://develop.browzine.com/libraries/XXX/articles/55134408/full-text-file',
  contentLocation: 'https://develop.browzine.com/libraries/XXX/articles/55134408',
  retractionNoticeUrl: 'https://develop.libkey.io/libraries/1252/10.1155/2019/5730746',
  expressionOfConcernNoticeUrl: 'https://develop.libkey.io/libraries/XXXX/10.1002/ijc.25451',
  problematicJournalArticleNoticeUrl:
    'https://develop.libkey.io/libraries/1414/10.5897/JMA2014.0308',
  documentDeliveryFulfillmentUrl: 'test.document.delivery-url.com',
};

const responseMetaData = {
  body: {
    data: [],
  },
  ok: true,
  status: 200,
  url: 'third-iron.com',
};

const validateButton = (
  buttonInfo: DisplayWaterfallResponse,
  expectedValues: DisplayWaterfallResponse
) => {
  expect(buttonInfo.entityType).toBe(expectedValues.entityType);
  expect(buttonInfo.mainUrl).toBe(expectedValues.mainUrl);
  expect(buttonInfo.mainButtonType).toBe(expectedValues.mainButtonType);
  expect(buttonInfo.showBrowzineButton).toBe(expectedValues.showBrowzineButton);
  expect(buttonInfo.browzineUrl).toBe(expectedValues.browzineUrl);
};

// Stands in for Primo's `nde-online-availability` component.
const createAvailabilityHost = (onlineAvailability: string | null = 'not_restricted') => ({
  onlineAvailability,
  onAvailabilityClicked: jasmine.createSpy('onAvailabilityClicked'),
});

const createTestModule = async (config: any) => {
  TestBed.resetTestingModule();
  TestBed.configureTestingModule({
    providers: [
      HttpService,
      ButtonInfoService,
      provideHttpClient(),
      provideHttpClientTesting(),
      {
        provide: 'MODULE_PARAMETERS',
        useValue: config,
      },
    ],
  });
  await TestBed.compileComponents();
  return TestBed;
};

describe('ButtonInfoService', () => {
  let httpTesting: HttpTestingController;
  let service: ButtonInfoService;
  let httpService: HttpService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        HttpService,
        ButtonInfoService,
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: 'MODULE_PARAMETERS',
          useValue: MOCK_MODULE_PARAMETERS,
        },
      ],
    });
    httpTesting = TestBed.inject(HttpTestingController);
    httpService = TestBed.inject(HttpService);
    service = TestBed.inject(ButtonInfoService);
  });

  afterEach(() => {
    httpTesting.verify();
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  describe('#getDisplayInfo', () => {
    it('should make a call to the article endpoint for given doi based on entity obj', async () => {
      // request article info from api service
      const buttonInfo$ = service.getDisplayInfo(articleSearchEntity);

      // `firstValueFrom` subscribes to the `Observable`, which makes the HTTP request,
      // and creates a `Promise` of the response.
      const articlePromise = firstValueFrom(buttonInfo$);

      // At this point, the request is pending, and we can assert it was made
      // via the `HttpTestingController`:
      const req = httpTesting.expectOne(`${articlePath}`, 'Request to load the article');

      const mockedArticleData = {
        data: {
          ...articleData,
        },
      };

      // Flushing the request causes it to complete, delivering the result
      req.flush(mockedArticleData);

      expect(await articlePromise).toEqual({
        entityType: EntityType.Article,
        mainButtonType: ButtonType.Retraction,
        mainUrl: 'https://develop.libkey.io/libraries/1252/10.1155/2019/5730746',
        browzineUrl:
          'https://browzine.com/libraries/XXX/journals/18126/issues/7764583?showArticleInContext=doi:10.1136/bmj.h2575',
        showBrowzineButton: false,
        secondaryUrl: '',
        showSecondaryButton: false, // this is an alert type button, don't show secondary btn
      });

      // Finally, we can assert that no other requests were made.
      httpTesting.verify();
    });
    it('should make a call to the journal endpoint for given issn based on entity obj', async () => {
      // request journal info from api service
      const buttonInfo$ = service.getDisplayInfo(journalSearchEntity);

      // `firstValueFrom` subscribes to the `Observable`, which makes the HTTP request,
      // and creates a `Promise` of the response.
      const journalPromise = firstValueFrom(buttonInfo$);

      // At this point, the request is pending, and we can assert it was made
      // via the `HttpTestingController`:
      const req = httpTesting.expectOne(`${journalPath}`, 'Request to load the article');

      const mockedJournalData = {
        data: {
          ...journalData[0],
        },
      };

      // Flushing the request causes it to complete, delivering the result
      req.flush(mockedJournalData);

      expect(await journalPromise).toEqual({
        entityType: EntityType.Journal,
        mainButtonType: ButtonType.None,
        mainUrl: '',
        browzineUrl: 'https://browzine.com/libraries/XXX/journals/10292',
        showBrowzineButton: true,
        secondaryUrl: '', // journal, so content location not returned from getArticleLinkUrl
        showSecondaryButton: false, // passes secondary btn check, but no url so button still not shown
      });

      // Finally, we can assert that no other requests were made.
      httpTesting.verify();
    });

    it('looks a journal up by both its print ISSN and eISSN, so a journal flagged under either shows its notice', async () => {
      const entity: SearchEntity = {
        pnx: {
          addata: { issn: ['0028-4793'], eissn: ['1533-4406'] },
          display: { title: ['a test journal title'], type: ['journal'] },
        },
      };

      const result = firstValueFrom(service.getDisplayInfo(entity));
      httpTesting
        .expectOne(`${baseUrl}/search?issns=00284793%2C15334406&access_token=${authToken}`)
        .flush({ data: [{ ...flaggedJournal, issn: '15334406' }] });

      const displayInfo = await result;
      expect(displayInfo.mainButtonType).toBe(ButtonType.ProblematicJournal);
      expect(displayInfo.mainUrl).toBe(problematicJournalNoticeUrl);
    });

    it('routes Third Iron API article 404 responses through Unpaywall fallback and resolves display info', async () => {
      const unpaywallService = TestBed.inject(UnpaywallService);
      const makeUnpaywallCallSpy = spyOn(unpaywallService, 'makeUnpaywallCall').and.returnValue(
        of({
          entityType: EntityType.Article,
          mainButtonType: ButtonType.None,
          mainUrl: '',
          secondaryUrl: '',
          showSecondaryButton: false,
          showBrowzineButton: false,
          browzineUrl: '',
        })
      );

      const resultPromise = firstValueFrom(service.getDisplayInfo(articleSearchEntity));

      const req = httpTesting.expectOne(`${articlePath}`, 'Request to load the article');
      req.flush(
        { message: 'not found' },
        {
          status: 404,
          statusText: 'Not Found',
        }
      );

      const result = await resultPromise;

      expect(makeUnpaywallCallSpy).toHaveBeenCalled();
      expect(result.entityType).toBe(EntityType.Article);
      expect(result.mainButtonType).toBe(ButtonType.None);
    });

    it('returns a consistent display info object shape when article pipeline errors with non-404', async () => {
      const unpaywallService = TestBed.inject(UnpaywallService);
      const makeUnpaywallCallSpy = spyOn(unpaywallService, 'makeUnpaywallCall').and.callThrough();

      const resultPromise = firstValueFrom(service.getDisplayInfo(articleSearchEntity));

      const req = httpTesting.expectOne(`${articlePath}`, 'Request to load the article');
      req.flush(
        { message: 'server error' },
        {
          status: 500,
          statusText: 'Server Error',
        }
      );

      const result = await resultPromise;

      expect(makeUnpaywallCallSpy).not.toHaveBeenCalled();
      expect(result).toEqual({
        entityType: EntityType.Article,
        mainButtonType: ButtonType.None,
        mainUrl: '',
        secondaryUrl: '',
        showSecondaryButton: false,
        showBrowzineButton: false,
      });
    });

    describe('shouldMakeUnpaywallCall checks', () => {
      it('should return true when article + Unpaywall enabled + not alert + avoidUnpaywall false + unpaywallUsable true + no directToPDF/articleLink urls', () => {
        const articleWithoutUrls: ArticleData = {
          ...articleData,
          fullTextFile: '',
          contentLocation: '',
          retractionNoticeUrl: '',
          expressionOfConcernNoticeUrl: '',
          problematicJournalArticleNoticeUrl: '',
          documentDeliveryFulfillmentUrl: '',
        };

        const mockApiResult: ApiResult = {
          ...responseMetaData,
          body: { data: articleWithoutUrls },
        };

        const shouldMakeCall = (service as any).shouldMakeUnpaywallCall(
          mockApiResult,
          EntityType.Article,
          ButtonType.None
        );
        expect(shouldMakeCall).toBeTrue();
      });

      it('should return false when documentDeliveryFulfillmentUrl exists and document delivery is enabled', () => {
        const articleWithDocDeliveryOnly: ArticleData = {
          ...articleData,
          fullTextFile: '',
          contentLocation: '',
          retractionNoticeUrl: '',
          expressionOfConcernNoticeUrl: '',
          problematicJournalArticleNoticeUrl: '',
          documentDeliveryFulfillmentUrl: 'https://example.com/document-delivery',
        };

        const mockApiResult: ApiResult = {
          ...responseMetaData,
          body: { data: articleWithDocDeliveryOnly },
        };

        const shouldMakeCall = (service as any).shouldMakeUnpaywallCall(
          mockApiResult,
          EntityType.Article,
          ButtonType.DocumentDelivery
        );
        expect(shouldMakeCall).toBeFalse();
      });

      it('should return true when documentDeliveryFulfillmentUrl exists but document delivery is disabled', async () => {
        const mockConfig = { ...MOCK_MODULE_PARAMETERS };
        mockConfig.documentDeliveryFulfillmentEnabled = false;

        const testBed = await createTestModule(mockConfig);
        const testService = testBed.inject(ButtonInfoService);

        const articleWithDocDeliveryOnly: ArticleData = {
          ...articleData,
          fullTextFile: '',
          contentLocation: '',
          retractionNoticeUrl: '',
          expressionOfConcernNoticeUrl: '',
          problematicJournalArticleNoticeUrl: '',
          documentDeliveryFulfillmentUrl: 'https://example.com/document-delivery',
        };

        const mockApiResult: ApiResult = {
          ...responseMetaData,
          body: { data: articleWithDocDeliveryOnly },
        };

        const shouldMakeCall = (testService as any).shouldMakeUnpaywallCall(
          mockApiResult,
          EntityType.Article,
          ButtonType.None
        );
        expect(shouldMakeCall).toBeTrue();
      });

      it('should make Unpaywall call when ApiResult has 404 status', () => {
        // Test the 404 condition by directly testing the shouldMakeUnpaywallCall method
        const mockApiResult: ApiResult = {
          body: {
            data: { doi: '10.1002/ijc.25451' } as any, // Include doi to pass isArticle check
          },
          status: 404,
          ok: false,
          url: 'test-url',
        };

        // Test that shouldMakeUnpaywallCall returns true for 404 status
        const shouldMakeCall = (service as any).shouldMakeUnpaywallCall(
          mockApiResult,
          EntityType.Article,
          ButtonType.None
        );
        expect(shouldMakeCall).toBeTrue();
      });

      it('should return false when unpaywallEnabled is false', async () => {
        // Create a new test module with different config
        const mockConfig = { ...MOCK_MODULE_PARAMETERS };
        mockConfig.articlePDFDownloadViaUnpaywallEnabled = false;
        mockConfig.articleLinkViaUnpaywallEnabled = false;
        mockConfig.articleAcceptedManuscriptPDFViaUnpaywallEnabled = false;
        mockConfig.articleAcceptedManuscriptArticleLinkViaUnpaywallEnabled = false;

        const testBed = await createTestModule(mockConfig);
        const testService = testBed.inject(ButtonInfoService);

        const articleWithoutUrls: ArticleData = {
          ...articleData,
          fullTextFile: '',
          contentLocation: '',
          retractionNoticeUrl: '',
          expressionOfConcernNoticeUrl: '',
          problematicJournalArticleNoticeUrl: '',
          documentDeliveryFulfillmentUrl: '',
        };

        const mockApiResult: ApiResult = {
          ...responseMetaData,
          body: { data: articleWithoutUrls },
        };

        const shouldMakeCall = (testService as any).shouldMakeUnpaywallCall(
          mockApiResult,
          EntityType.Article,
          ButtonType.None
        );
        expect(shouldMakeCall).toBeFalse();
      });

      it('should return false when we have an alert-type button', () => {
        const articleWithRetraction: ArticleData = {
          ...articleData,
          fullTextFile: '',
          contentLocation: '',
        };

        const mockApiResult: ApiResult = {
          ...responseMetaData,
          body: { data: articleWithRetraction },
        };

        const shouldMakeCall = (service as any).shouldMakeUnpaywallCall(
          mockApiResult,
          EntityType.Article,
          ButtonType.Retraction
        );
        expect(shouldMakeCall).toBeFalse();
      });

      it('should not make an Unpaywall api call if avoidUnpaywall is true', async () => {
        const articleWithoutUrls: ArticleData = {
          ...articleData,
          fullTextFile: '',
          contentLocation: '',
          retractionNoticeUrl: '',
          expressionOfConcernNoticeUrl: '',
          problematicJournalArticleNoticeUrl: '',
          documentDeliveryFulfillmentUrl: '',
        };

        // Create a proper ApiResult object with meta property
        const mockedApiResult: ApiResult = {
          ...responseMetaData,
          body: {
            data: articleWithoutUrls,
          },
          meta: {
            avoidUnpaywall: true,
          },
        };

        // Test the displayWaterfall method directly
        const { displayInfo: buttonInfo } = service.displayWaterfall(
          mockedApiResult,
          EntityType.Article
        );

        expect(buttonInfo.mainButtonType).toBe(ButtonType.None);

        // Test that shouldMakeUnpaywallCall returns false due to avoidUnpaywall flag
        const shouldMakeCall = (service as any).shouldMakeUnpaywallCall(
          mockedApiResult,
          EntityType.Article,
          ButtonType.None
        );
        expect(shouldMakeCall).toBeFalse();
      });

      it('should return false when unpaywallUsable is false', () => {
        const articleWithoutUrls: ArticleData = {
          ...articleData,
          fullTextFile: '',
          contentLocation: '',
          retractionNoticeUrl: '',
          expressionOfConcernNoticeUrl: '',
          problematicJournalArticleNoticeUrl: '',
          documentDeliveryFulfillmentUrl: '',
          unpaywallUsable: false,
        };

        const mockApiResult: ApiResult = {
          ...responseMetaData,
          body: { data: articleWithoutUrls },
        };

        const shouldMakeCall = (service as any).shouldMakeUnpaywallCall(
          mockApiResult,
          EntityType.Article,
          ButtonType.None
        );
        expect(shouldMakeCall).toBeFalse();
      });

      it('should return false when we have either a directToPDF or articleLink url', () => {
        const articleWithDirectPDF: ArticleData = {
          ...articleData,
          retractionNoticeUrl: '',
          expressionOfConcernNoticeUrl: '',
          problematicJournalArticleNoticeUrl: '',
        };

        const mockApiResult: ApiResult = {
          ...responseMetaData,
          body: { data: articleWithDirectPDF },
        };

        const shouldMakeCall = (service as any).shouldMakeUnpaywallCall(
          mockApiResult,
          EntityType.Article,
          ButtonType.DirectToPDF
        );
        expect(shouldMakeCall).toBeFalse();
      });
    });
  });

  describe('campuses', () => {
    const campus2ApiKey = 'campus-2-key';
    const campus2BaseUrl = 'https://public-api.thirdiron.com/public/v1/libraries/333';
    const campus2ArticlePath = `${campus2BaseUrl}/articles/doi/10.1002%2Fijc.25451?include=journal,library&access_token=${campus2ApiKey}`;
    const campus2JournalPath = `${campus2BaseUrl}/search?issns=00284793&access_token=${campus2ApiKey}`;
    const campus2: CampusConfig = {
      index: 2,
      libraryId: '333',
      apiKey: campus2ApiKey,
      labelPrefix: 'B:',
    };
    const multiCampusConfig = {
      ...MOCK_MODULE_PARAMETERS,
      campusLabelPrefix: 'A:',
      campus2LibraryId: '333',
      campus2ApiKey,
      campus2LabelPrefix: 'B:',
    };
    // The shared `articleData` fixture carries a retraction notice. Strip the alerts so the
    // waterfall reaches the PDF button for a library that has the article.
    const articleDataWithoutAlerts: ArticleData = {
      ...articleData,
      retractionNoticeUrl: '',
      expressionOfConcernNoticeUrl: '',
      problematicJournalArticleNoticeUrl: '',
    };
    const defaultArticleInfo = {
      ...DEFAULT_DISPLAY_WATERFALL_RESPONSE,
      entityType: EntityType.Article,
    };
    const defaultJournalInfo = {
      ...DEFAULT_DISPLAY_WATERFALL_RESPONSE,
      entityType: EntityType.Journal,
    };

    const useMultiCampusConfig = async () => {
      await createTestModule(multiCampusConfig);
      httpTesting = TestBed.inject(HttpTestingController);
      service = TestBed.inject(ButtonInfoService);
    };

    const summarize = (results: CampusDisplayInfo[]) =>
      results.map(({ campus, displayInfo }) => [campus.index, displayInfo.mainButtonType]);

    const openAccessUrl = 'https://example.com/oa-article';
    // Stands in for the es6-3i-unpaywall client so no real Unpaywall request is made.
    const stubUnpaywallClient = () => {
      const getUnpaywallUrls = jasmine.createSpy('getUnpaywallUrls').and.returnValue(
        Promise.resolve({
          linkHostType: 'repository',
          articleLinkUrl: openAccessUrl,
        } as UnpaywallUrls)
      );
      (TestBed.inject(UnpaywallService) as any).unpaywallClient = { getUnpaywallUrls };
      return getUnpaywallUrls;
    };

    describe('#getDisplayInfo with a campus', () => {
      it('looks the article up in the campus library', async () => {
        const result = firstValueFrom(service.getDisplayInfo(articleSearchEntity, campus2));
        httpTesting.expectOne(campus2ArticlePath).flush({ data: articleDataWithoutAlerts });

        expect((await result).mainButtonType).toBe(ButtonType.DirectToPDF);
      });

      it('looks the journal up in the campus library', async () => {
        const result = firstValueFrom(service.getDisplayInfo(journalSearchEntity, campus2));
        httpTesting.expectOne(campus2JournalPath).flush({ data: journalData[0] });

        expect((await result).showBrowzineButton).toBeTrue();
      });
    });

    describe('journal lookup errors', () => {
      it('settles a journal 404 with no Third Iron content instead of erroring', async () => {
        const result = firstValueFrom(service.getDisplayInfo(journalSearchEntity));
        httpTesting.expectOne(journalPath).flush(null, { status: 404, statusText: 'Not Found' });

        expect(await result).toEqual(defaultJournalInfo);
      });

      it('settles a journal server error with no Third Iron content instead of erroring', async () => {
        const result = firstValueFrom(service.getDisplayInfo(journalSearchEntity));
        httpTesting.expectOne(journalPath).flush(null, { status: 500, statusText: 'Server Error' });

        expect(await result).toEqual(defaultJournalInfo);
      });
    });

    describe('#getCampusDisplayInfo', () => {
      it('returns one result for campus 1, unprefixed, in single-campus mode', async () => {
        const result = firstValueFrom(service.getCampusDisplayInfo(articleSearchEntity));
        httpTesting.expectOne(articlePath).flush({ data: articleData });

        const [campusResult, ...rest] = await result;
        expect(rest).toEqual([]);
        expect(campusResult.campus).toEqual({
          index: 1,
          libraryId: '222',
          apiKey: authToken,
          labelPrefix: '',
        });
        expect(campusResult.displayInfo.mainButtonType).toBe(ButtonType.Retraction);
      });

      it('runs the waterfall per campus and emits as each settles, in campus order', async () => {
        await useMultiCampusConfig();
        stubUnpaywallClient();
        const emissions: ReturnType<typeof summarize>[] = [];
        const completed = new Promise<void>(resolve =>
          service.getCampusDisplayInfo(articleSearchEntity).subscribe({
            next: results => emissions.push(summarize(results)),
            complete: resolve,
          })
        );

        // Both campuses are requested up front; campus 2 settles first.
        const campus1Request = httpTesting.expectOne(articlePath);
        httpTesting.expectOne(campus2ArticlePath).flush({ data: articleDataWithoutAlerts });
        expect(emissions).toEqual([[[2, ButtonType.DirectToPDF]]]);

        // Campus 1's library does not have the article, so it falls back to Unpaywall.
        campus1Request.flush(null, { status: 404, statusText: 'Not Found' });
        await completed;

        expect(emissions).toEqual([
          [[2, ButtonType.DirectToPDF]],
          [
            [1, ButtonType.UnpaywallArticleLink],
            [2, ButtonType.DirectToPDF],
          ],
        ]);
      });

      it('keeps the other campuses when one campus lookup fails', async () => {
        await useMultiCampusConfig();
        const result = firstValueFrom(
          service.getCampusDisplayInfo(articleSearchEntity).pipe(last())
        );

        httpTesting.expectOne(articlePath).flush(null, { status: 500, statusText: 'Error' });
        httpTesting.expectOne(campus2ArticlePath).flush({ data: articleDataWithoutAlerts });

        const [campus1Result, campus2Result] = await result;
        expect(campus1Result.displayInfo).toEqual(defaultArticleInfo);
        expect(campus2Result.displayInfo.mainButtonType).toBe(ButtonType.DirectToPDF);
      });

      it('keeps the other campuses when one journal lookup fails', async () => {
        await useMultiCampusConfig();
        const result = firstValueFrom(
          service.getCampusDisplayInfo(journalSearchEntity).pipe(last())
        );

        httpTesting.expectOne(journalPath).flush({ data: journalData[0] });
        httpTesting
          .expectOne(campus2JournalPath)
          .flush(null, { status: 404, statusText: 'Not Found' });

        const [campus1Result, campus2Result] = await result;
        expect(campus1Result.displayInfo.showBrowzineButton).toBeTrue();
        expect(campus2Result.displayInfo).toEqual(defaultJournalInfo);
      });

      it('shows the problematic journal notice per campus, for the campuses whose library flags it', async () => {
        await useMultiCampusConfig();
        const result = firstValueFrom(
          service.getCampusDisplayInfo(journalSearchEntity).pipe(last())
        );

        // Campus 2's library has no Problematic Publishers subscription, so its response has no notice.
        httpTesting.expectOne(journalPath).flush({ data: [flaggedJournal] });
        httpTesting.expectOne(campus2JournalPath).flush({
          data: [{ ...flaggedJournal, problematicJournalNoticeUrl: undefined }],
        });

        const results = await result;
        expect(summarize(results)).toEqual([
          [1, ButtonType.ProblematicJournal],
          [2, ButtonType.None],
        ]);
        expect(results.map(({ displayInfo }) => displayInfo.showBrowzineButton)).toEqual([
          true,
          true,
        ]);
      });

      it('gives every campus that falls back to Unpaywall the result of one Unpaywall request', async () => {
        await useMultiCampusConfig();
        const getUnpaywallUrls = stubUnpaywallClient();

        const result = firstValueFrom(
          service.getCampusDisplayInfo(articleSearchEntity).pipe(last())
        );
        httpTesting.expectOne(articlePath).flush(null, { status: 404, statusText: 'Not Found' });
        httpTesting
          .expectOne(campus2ArticlePath)
          .flush(null, { status: 404, statusText: 'Not Found' });

        const results = await result;
        expect(getUnpaywallUrls).toHaveBeenCalledTimes(1);
        expect(
          results.map(({ campus, displayInfo }) => [campus.index, displayInfo.mainUrl])
        ).toEqual([
          [1, openAccessUrl],
          [2, openAccessUrl],
        ]);
      });
    });
  });

  describe('#displayWaterfall', () => {
    describe('for the Problematic Journal notice, with a Journal response', () => {
      const journalSearchResult = (journals: JournalData[]): ApiResult => ({
        body: { data: journals },
        ok: true,
        status: 200,
        url: 'third-iron.com',
      });
      const notFlagged: JournalData = { ...journalData[0] };
      const flaggedWithoutBrowzine: JournalData = {
        ...flaggedJournal,
        browzineEnabled: false,
        browzineWebLink: undefined,
      };
      const waterfallWithProblematicJournalEnabled = async (enabled: boolean) => {
        const testBed = await createTestModule({
          ...MOCK_MODULE_PARAMETERS,
          problematicJournalEnabled: enabled,
        });
        return testBed.inject(ButtonInfoService);
      };

      it('makes the notice the main button and keeps the BrowZine journal link', () => {
        const { displayInfo } = service.displayWaterfall(
          journalSearchResult([flaggedJournal]),
          EntityType.Journal
        );

        validateButton(displayInfo, {
          entityType: EntityType.Journal,
          mainButtonType: ButtonType.ProblematicJournal,
          mainUrl: problematicJournalNoticeUrl,
          showBrowzineButton: true,
          browzineUrl: 'https://browzine.com/libraries/222/journals/42999',
        });
        expect(displayInfo.showSecondaryButton).toBeFalse();
      });

      it('shows the notice on its own for a flagged journal that is not BrowZine-enabled', () => {
        const { displayInfo } = service.displayWaterfall(
          journalSearchResult([flaggedWithoutBrowzine]),
          EntityType.Journal
        );

        expect(displayInfo).toEqual({
          ...DEFAULT_DISPLAY_WATERFALL_RESPONSE,
          entityType: EntityType.Journal,
          mainButtonType: ButtonType.ProblematicJournal,
          mainUrl: problematicJournalNoticeUrl,
        });
      });

      it('shows the notice from any journal in the response, and BrowZine from the enabled one', () => {
        const { displayInfo } = service.displayWaterfall(
          journalSearchResult([notFlagged, flaggedWithoutBrowzine]),
          EntityType.Journal
        );

        expect(displayInfo.mainButtonType).toBe(ButtonType.ProblematicJournal);
        expect(displayInfo.mainUrl).toBe(problematicJournalNoticeUrl);
        expect(displayInfo.showBrowzineButton).toBeTrue();
        expect(displayInfo.browzineUrl).toBe(notFlagged.browzineWebLink);
      });

      it('shows no notice for a journal that is not flagged', () => {
        const { displayInfo } = service.displayWaterfall(
          journalSearchResult([notFlagged]),
          EntityType.Journal
        );

        expect(displayInfo.mainButtonType).toBe(ButtonType.None);
        expect(displayInfo.mainUrl).toBe('');
      });

      it('shows no notice when problematicJournalEnabled is false, and keeps the BrowZine link', async () => {
        const testService = await waterfallWithProblematicJournalEnabled(false);

        const { displayInfo } = testService.displayWaterfall(
          journalSearchResult([flaggedJournal]),
          EntityType.Journal
        );

        expect(displayInfo.mainButtonType).toBe(ButtonType.None);
        expect(displayInfo.mainUrl).toBe('');
        expect(displayInfo.showBrowzineButton).toBeTrue();
      });

      it('shows nothing for a flagged journal without BrowZine when problematicJournalEnabled is false', async () => {
        const testService = await waterfallWithProblematicJournalEnabled(false);

        const { displayInfo } = testService.displayWaterfall(
          journalSearchResult([flaggedWithoutBrowzine]),
          EntityType.Journal
        );

        expect(displayInfo).toEqual(DEFAULT_DISPLAY_WATERFALL_RESPONSE);
      });
    });

    describe('for Browzine (TOC) button', () => {
      it('should show Browzine button for Journal when browzineWebLink, browzineEnabled and user config setting are true', () => {
        const mockedJournalData: JournalData = {
          ...journalData[0],
        };
        const mockedApiResult: ApiResult = { ...responseMetaData };
        mockedApiResult.body.data = [{ ...mockedJournalData }];

        const { displayInfo: buttonInfo } = service.displayWaterfall(
          mockedApiResult,
          EntityType.Journal
        );

        expect(buttonInfo.showBrowzineButton).toBeTrue();
        expect(buttonInfo.browzineUrl).toBe(
          'https://browzine.com/libraries/XXX/journals/10292' // use Journal browzineWebLink value
        );
      });
      it('should not show Browzine button for Journal when no browzineWebLink present', () => {
        const mockedJournalData: JournalData = {
          ...journalData[0],
          browzineWebLink: '',
        };
        const mockedApiResult: ApiResult = { ...responseMetaData };
        mockedApiResult.body.data = [{ ...mockedJournalData }];

        const { displayInfo: buttonInfo } = service.displayWaterfall(
          mockedApiResult,
          EntityType.Journal
        );

        expect(buttonInfo.showBrowzineButton).toBeFalse();
        expect(buttonInfo.browzineUrl).toBe('');
      });

      it('should not show Browzine button for Journal when browzineEnabled is false', () => {
        const mockedJournalData: JournalData = {
          ...journalData[0],
          browzineEnabled: false,
        };
        const mockedApiResult: ApiResult = { ...responseMetaData };
        mockedApiResult.body.data = [{ ...mockedJournalData }];

        const { displayInfo: buttonInfo } = service.displayWaterfall(
          mockedApiResult,
          EntityType.Journal
        );

        expect(buttonInfo.showBrowzineButton).toBeFalse();
      });

      it('should not show Browzine button for Journal when user config setting is false', async () => {
        // Create a new test module with different config
        const mockConfig = { ...MOCK_MODULE_PARAMETERS };
        mockConfig.journalBrowZineWebLinkTextEnabled = false;

        const testBed = await createTestModule(mockConfig);
        const testService = testBed.inject(ButtonInfoService);

        const mockedJournalData: JournalData = {
          ...journalData[0],
        };
        const mockedApiResult: ApiResult = { ...responseMetaData };
        mockedApiResult.body.data = [{ ...mockedJournalData }];

        const { displayInfo: buttonInfo } = testService.displayWaterfall(
          mockedApiResult,
          EntityType.Journal
        );

        expect(buttonInfo.showBrowzineButton).toBeFalse();
      });
      it('should show Browzine button for Article when browzineWebLink, browzineEnabled and user config setting are true and directToPdf or articleLink urls present', () => {
        const mockedArticleData: ArticleData = {
          ...articleData,
        };
        const mockedJournalData: JournalData = {
          ...journalData[0],
        };
        const mockedApiResult: ApiResult = { ...responseMetaData };
        mockedApiResult.body.data = { ...mockedArticleData };
        mockedApiResult.body.included = { ...mockedJournalData };

        const { displayInfo: buttonInfo } = service.displayWaterfall(
          mockedApiResult,
          EntityType.Article
        );

        expect(buttonInfo.showBrowzineButton).toBeTrue();
        expect(buttonInfo.browzineUrl).toBe(
          'https://browzine.com/libraries/XXX/journals/18126/issues/7764583?showArticleInContext=doi:10.1136/bmj.h2575'
        ); // TODO - @Karl, we only use the Article browzineWebLink value here, even if the included journal has this property?
      });
      it('should not show Browzine button for Article when no browzineWebLink present', () => {
        const mockedArticleData: ArticleData = {
          ...articleData,
          browzineWebLink: '',
        };
        const mockedJournalData: JournalData = {
          ...journalData[0],
        };
        const mockedApiResult: ApiResult = { ...responseMetaData };
        mockedApiResult.body.data = { ...mockedArticleData };
        mockedApiResult.body.included = { ...mockedJournalData };

        const { displayInfo: buttonInfo } = service.displayWaterfall(
          mockedApiResult,
          EntityType.Article
        );

        expect(buttonInfo.showBrowzineButton).toBeFalse();
      });

      it('should not show Browzine button for Article when browzineEnabled is false', () => {
        const mockedArticleData: ArticleData = {
          ...articleData,
        };
        const mockedJournalData: JournalData = {
          ...journalData[0],
          browzineEnabled: false,
        };
        const mockedApiResult: ApiResult = { ...responseMetaData };
        mockedApiResult.body.data = { ...mockedArticleData };
        mockedApiResult.body.included = { ...mockedJournalData };

        const { displayInfo: buttonInfo } = service.displayWaterfall(
          mockedApiResult,
          EntityType.Article
        );

        expect(buttonInfo.showBrowzineButton).toBeFalse();
      });

      it('should not show Browzine button for Article when user config setting is false', async () => {
        // Create a new test module with different config
        const mockConfig = { ...MOCK_MODULE_PARAMETERS };
        mockConfig.articleBrowZineWebLinkTextEnabled = false;

        const testBed = await createTestModule(mockConfig);
        const testService = testBed.inject(ButtonInfoService);

        const mockedArticleData: ArticleData = {
          ...articleData,
        };
        const mockedJournalData: JournalData = {
          ...journalData[0],
        };
        const mockedApiResult: ApiResult = { ...responseMetaData };
        mockedApiResult.body.data = { ...mockedArticleData };
        mockedApiResult.body.included = { ...mockedJournalData };

        const { displayInfo: buttonInfo } = testService.displayWaterfall(
          mockedApiResult,
          EntityType.Article
        );

        expect(buttonInfo.showBrowzineButton).toBeFalse();
      });

      it('should not show Browzine button for Article when neither directToPdf nor articleLink urls are present', () => {
        const mockedArticleData: ArticleData = {
          ...articleData,
          fullTextFile: '',
          contentLocation: '',
        };
        const mockedJournalData: JournalData = {
          ...journalData[0],
        };
        const mockedApiResult: ApiResult = { ...responseMetaData };
        mockedApiResult.body.data = { ...mockedArticleData };
        mockedApiResult.body.included = { ...mockedJournalData };

        const { displayInfo: buttonInfo } = service.displayWaterfall(
          mockedApiResult,
          EntityType.Article
        );

        expect(buttonInfo.showBrowzineButton).toBeFalse();
      });
    });

    // based on config, we may show both the Download PDF and the Article Link buttons
    describe('for secondary (Article Link) button', () => {
      it('should not show secondary button if main button is an alert type', () => {
        const mockedArticleData: ArticleData = {
          ...articleData,
          // Keep retraction URL to trigger alert button
        };
        const mockedApiResult: ApiResult = { ...responseMetaData };
        mockedApiResult.body.data = mockedArticleData;
        mockedApiResult.body.included = undefined;

        const { displayInfo: buttonInfo } = service.displayWaterfall(
          mockedApiResult,
          EntityType.Article
        );

        expect(buttonInfo.mainButtonType).toBe(ButtonType.Retraction);
        expect(buttonInfo.showSecondaryButton).toBeFalse();
        expect(buttonInfo.secondaryUrl).toBe('');
      });

      it('should not show secondary button if main button is already Article Link type', () => {
        const mockedArticleData: ArticleData = {
          ...articleData,
          retractionNoticeUrl: '',
          expressionOfConcernNoticeUrl: '',
          problematicJournalArticleNoticeUrl: '',
          fullTextFile: '',
          // Keep contentLocation to trigger Article Link button
        };
        const mockedApiResult: ApiResult = { ...responseMetaData };
        mockedApiResult.body.data = mockedArticleData;
        mockedApiResult.body.included = undefined;

        const { displayInfo: buttonInfo } = service.displayWaterfall(
          mockedApiResult,
          EntityType.Article
        );

        expect(buttonInfo.mainButtonType).toBe(ButtonType.ArticleLink);
        expect(buttonInfo.showSecondaryButton).toBeFalse();
        expect(buttonInfo.secondaryUrl).toBe('');
      });

      it('should show secondary button if config showFormatChoice is true', () => {
        const mockedArticleData: ArticleData = {
          ...articleData,
          retractionNoticeUrl: '',
          expressionOfConcernNoticeUrl: '',
          problematicJournalArticleNoticeUrl: '',
          // Keep directToPDF to trigger main button that is not Article Link
        };
        const mockedApiResult: ApiResult = { ...responseMetaData };
        mockedApiResult.body.data = mockedArticleData;
        mockedApiResult.body.included = undefined;

        const { displayInfo: buttonInfo } = service.displayWaterfall(
          mockedApiResult,
          EntityType.Article
        );

        expect(buttonInfo.mainButtonType).toBe(ButtonType.DirectToPDF);
        expect(buttonInfo.showSecondaryButton).toBeTrue();
        expect(buttonInfo.secondaryUrl).toBe(articleData.contentLocation);
      });

      it('should not show secondary button if config showFormatChoice is false', async () => {
        // Create a new test module with different config
        const mockConfig = { ...MOCK_MODULE_PARAMETERS };
        mockConfig.showFormatChoice = false;

        const testBed = await createTestModule(mockConfig);
        const testService = testBed.inject(ButtonInfoService);

        const mockedArticleData: ArticleData = {
          ...articleData,
          retractionNoticeUrl: '',
          expressionOfConcernNoticeUrl: '',
          problematicJournalArticleNoticeUrl: '',
          // Keep directToPDF to trigger main button that is not Article Link
        };
        const mockedApiResult: ApiResult = { ...responseMetaData };
        mockedApiResult.body.data = mockedArticleData;
        mockedApiResult.body.included = undefined;

        const { displayInfo: buttonInfo } = testService.displayWaterfall(
          mockedApiResult,
          EntityType.Article
        );

        expect(buttonInfo.mainButtonType).toBe(ButtonType.DirectToPDF);
        expect(buttonInfo.showSecondaryButton).toBeFalse();
        expect(buttonInfo.secondaryUrl).toBe('');
      });
    });

    describe('for the general button, with a Journal response', () => {
      it('should return Browzine button info and no article button info', () => {
        const mockedJournalData: JournalData = {
          ...journalData[0],
        };
        const mockedApiResult: ApiResult = { ...responseMetaData };
        mockedApiResult.body.data = [{ ...mockedJournalData }];
        mockedApiResult.body.included = undefined;

        const { displayInfo: buttonInfo } = service.displayWaterfall(
          mockedApiResult,
          EntityType.Journal
        );

        const expectedValues = {
          browzineUrl: 'https://browzine.com/libraries/XXX/journals/10292',
          mainButtonType: ButtonType.None,
          entityType: EntityType.Journal,
          showBrowzineButton: true,
          mainUrl: '',
        };

        validateButton(buttonInfo, expectedValues);
      });

      it('should handle journal with no browzine data', () => {
        const journalWithoutBrowzine: JournalData = {
          ...journalData[0],
          browzineEnabled: true, // Keep true so journal isn't filtered out
          browzineWebLink: '', // Use empty string to test no browzine web link
        };

        const mockedApiResult: ApiResult = { ...responseMetaData };
        mockedApiResult.body.data = [{ ...journalWithoutBrowzine }];

        const { displayInfo: buttonInfo } = service.displayWaterfall(
          mockedApiResult,
          EntityType.Journal
        );

        expect(buttonInfo.showBrowzineButton).toBeFalse();
        expect(buttonInfo.browzineUrl).toBe('');
      });
    });
    describe('for the general button, with an Article response without a Journal included', () => {
      it('should return a Retraction type button with corresponding link and image for Article with retraction url', () => {
        const mockedArticleData: ArticleData = {
          ...articleData,
        };
        const mockedApiResult: ApiResult = { ...responseMetaData };
        mockedApiResult.body.data = mockedArticleData;
        mockedApiResult.body.included = undefined;

        const { displayInfo: buttonInfo } = service.displayWaterfall(
          mockedApiResult,
          EntityType.Article
        );

        // TODO @Karl - do we only show Browzine buttons for Journals or articles with included journal?
        // Would we have a browzineUrl on an article without an included journal as in this mock data?
        const expectedValues = {
          browzineUrl:
            'https://browzine.com/libraries/XXX/journals/18126/issues/7764583?showArticleInContext=doi:10.1136/bmj.h2575',
          mainButtonType: ButtonType.Retraction,
          entityType: EntityType.Article,
          showBrowzineButton: false, // false because null journal passed into waterfall
          mainUrl: 'https://develop.libkey.io/libraries/1252/10.1155/2019/5730746',
        };

        validateButton(buttonInfo, expectedValues);
      });
      it('should return an Expression of Concern type button with corresponding link and image', () => {
        const mockedArticleData: ArticleData = {
          ...articleData,
          // make retraction url empty so we fall into EOC
          retractionNoticeUrl: '',
        };
        const mockedApiResult: ApiResult = { ...responseMetaData };
        mockedApiResult.body.data = mockedArticleData;
        mockedApiResult.body.included = undefined;

        const { displayInfo: buttonInfo } = service.displayWaterfall(
          mockedApiResult,
          EntityType.Article
        );

        const expectedValues = {
          browzineUrl:
            'https://browzine.com/libraries/XXX/journals/18126/issues/7764583?showArticleInContext=doi:10.1136/bmj.h2575',
          mainButtonType: ButtonType.ExpressionOfConcern,
          entityType: EntityType.Article,
          showBrowzineButton: false, // false because null journal passed into waterfall
          mainUrl: 'https://develop.libkey.io/libraries/XXXX/10.1002/ijc.25451',
        };

        validateButton(buttonInfo, expectedValues);
      });
      it('should return a Problematic Journal type button with corresponding link and image', () => {
        const mockedArticleData: ArticleData = {
          ...articleData,
          // make previous waterfall steps empty so we fall into problematic journal
          retractionNoticeUrl: '',
          expressionOfConcernNoticeUrl: '',
        };
        const mockedApiResult: ApiResult = { ...responseMetaData };
        mockedApiResult.body.data = mockedArticleData;
        mockedApiResult.body.included = undefined;

        const { displayInfo: buttonInfo } = service.displayWaterfall(
          mockedApiResult,
          EntityType.Article
        );

        const expectedValues = {
          browzineUrl:
            'https://browzine.com/libraries/XXX/journals/18126/issues/7764583?showArticleInContext=doi:10.1136/bmj.h2575',
          mainButtonType: ButtonType.ProblematicJournalArticle,
          entityType: EntityType.Article,
          showBrowzineButton: false, // false because null journal passed into waterfall
          mainUrl: 'https://develop.libkey.io/libraries/1414/10.5897/JMA2014.0308',
        };

        validateButton(buttonInfo, expectedValues);
      });
      it('should not return Problematic Journal when problematicJournalEnabled is false', async () => {
        const mockConfig = { ...MOCK_MODULE_PARAMETERS };
        mockConfig.problematicJournalEnabled = false;
        const testBed = await createTestModule(mockConfig);
        const testService = testBed.inject(ButtonInfoService);

        const mockedArticleData: ArticleData = {
          ...articleData,
          retractionNoticeUrl: '',
          expressionOfConcernNoticeUrl: '',
        };
        const mockedApiResult: ApiResult = { ...responseMetaData };
        mockedApiResult.body.data = mockedArticleData;
        mockedApiResult.body.included = undefined;

        const { displayInfo: buttonInfo } = testService.displayWaterfall(
          mockedApiResult,
          EntityType.Article
        );

        expect(buttonInfo.mainButtonType).toBe(ButtonType.DirectToPDF);
        expect(buttonInfo.mainUrl).toBe(
          'https://develop.browzine.com/libraries/XXX/articles/55134408/full-text-file'
        );
      });
      it('should return a Direct PDF link type button with corresponding link and image', () => {
        const mockedArticleData: ArticleData = {
          ...articleData,
          // make previous waterfall steps empty so we fall into Direct PDF link
          retractionNoticeUrl: '',
          expressionOfConcernNoticeUrl: '',
          problematicJournalArticleNoticeUrl: '',
        };
        const mockedApiResult: ApiResult = { ...responseMetaData };
        mockedApiResult.body.data = mockedArticleData;
        mockedApiResult.body.included = undefined;

        const { displayInfo: buttonInfo } = service.displayWaterfall(
          mockedApiResult,
          EntityType.Article
        );

        const expectedValues = {
          browzineUrl:
            'https://browzine.com/libraries/XXX/journals/18126/issues/7764583?showArticleInContext=doi:10.1136/bmj.h2575',
          mainButtonType: ButtonType.DirectToPDF,
          entityType: EntityType.Article,
          showBrowzineButton: false, // false because null journal passed into waterfall
          mainUrl: 'https://develop.browzine.com/libraries/XXX/articles/55134408/full-text-file',
        };

        validateButton(buttonInfo, expectedValues);
      });
      it('should return an Article link type button with corresponding link and image', () => {
        const mockedArticleData: ArticleData = {
          ...articleData,
          // make previous waterfall steps empty so we fall into Article Link
          retractionNoticeUrl: '',
          expressionOfConcernNoticeUrl: '',
          problematicJournalArticleNoticeUrl: '',
          fullTextFile: '',
        };
        const mockedApiResult: ApiResult = { ...responseMetaData };
        mockedApiResult.body.data = mockedArticleData;
        mockedApiResult.body.included = undefined;

        const { displayInfo: buttonInfo } = service.displayWaterfall(
          mockedApiResult,
          EntityType.Article
        );

        const expectedValues = {
          browzineUrl:
            'https://browzine.com/libraries/XXX/journals/18126/issues/7764583?showArticleInContext=doi:10.1136/bmj.h2575',
          mainButtonType: ButtonType.ArticleLink,
          entityType: EntityType.Article,
          showBrowzineButton: false, // false because null journal passed into waterfall
          mainUrl: 'https://develop.browzine.com/libraries/XXX/articles/55134408',
        };

        validateButton(buttonInfo, expectedValues);
      });
      it('should return a Document Delivery type button with corresponding link and image', () => {
        const mockedArticleData: ArticleData = {
          ...articleData,
          // make previous waterfall steps empty so we fall into Document Delivery
          retractionNoticeUrl: '',
          expressionOfConcernNoticeUrl: '',
          problematicJournalArticleNoticeUrl: '',
          fullTextFile: '',
          contentLocation: '',
          documentDeliveryFulfillmentUrl: 'test.document.delivery-url.com',
        };
        const mockedApiResult: ApiResult = { ...responseMetaData };
        mockedApiResult.body.data = mockedArticleData;
        mockedApiResult.body.included = undefined;

        const { displayInfo: buttonInfo } = service.displayWaterfall(
          mockedApiResult,
          EntityType.Article
        );

        const expectedValues = {
          browzineUrl:
            'https://browzine.com/libraries/XXX/journals/18126/issues/7764583?showArticleInContext=doi:10.1136/bmj.h2575',
          mainButtonType: ButtonType.DocumentDelivery,
          entityType: EntityType.Article,
          showBrowzineButton: false, // false because null journal passed into waterfall
          mainUrl: 'test.document.delivery-url.com',
        };

        validateButton(buttonInfo, expectedValues);
      });
    });

    describe('for the general button, with an Article response with a Journal included', () => {
      it('should return a Direct PDF link type button and Browzine button when Journal supplied along with Article', () => {
        const mockedArticleData: ArticleData = {
          ...articleData,
          retractionNoticeUrl: '',
          expressionOfConcernNoticeUrl: '',
          problematicJournalArticleNoticeUrl: '',
        };
        const mockedJournalData: JournalData = {
          ...journalData[0],
        };
        const mockedApiResult: ApiResult = { ...responseMetaData };
        mockedApiResult.body.data = mockedArticleData;
        mockedApiResult.body.included = mockedJournalData;

        const { displayInfo: buttonInfo } = service.displayWaterfall(
          mockedApiResult,
          EntityType.Article
        );

        const expectedValues = {
          browzineUrl:
            'https://browzine.com/libraries/XXX/journals/18126/issues/7764583?showArticleInContext=doi:10.1136/bmj.h2575',
          mainButtonType: ButtonType.DirectToPDF,
          color: 'sys-primary',
          entityType: EntityType.Article,
          showBrowzineButton: true, // true because journal into passed along to waterfall
          mainUrl: 'https://develop.browzine.com/libraries/XXX/articles/55134408/full-text-file',
        };

        validateButton(buttonInfo, expectedValues);
      });

      it('should handle article with included journal but no browzine data', () => {
        const testArticleData: ArticleData = {
          ...articleData,
        };
        const journalWithoutBrowzine: JournalData = {
          ...journalData[0],
          browzineEnabled: false, // Use false instead of undefined
        };

        const mockedApiResult: ApiResult = { ...responseMetaData };
        mockedApiResult.body.data = { ...testArticleData };
        mockedApiResult.body.included = { ...journalWithoutBrowzine };

        const { displayInfo: buttonInfo } = service.displayWaterfall(
          mockedApiResult,
          EntityType.Article
        );

        expect(buttonInfo.showBrowzineButton).toBeFalse();
      });
    });
  });

  // Additional test cases for edge cases and miscellaneous functionality
  describe('Edge cases and additional functionality', () => {
    it('should return default response for unknown entity type', async () => {
      const unknownSearchEntity: SearchEntity = {
        pnx: {
          addata: {},
          display: {
            title: ['unknown entity'],
            type: ['unknown'],
          },
        },
      };

      const result$ = service.getDisplayInfo(unknownSearchEntity);
      const result = await firstValueFrom(result$);

      expect(result).toEqual({
        entityType: EntityType.Unknown,
        mainButtonType: ButtonType.None,
        mainUrl: '',
        secondaryUrl: '',
        showSecondaryButton: false,
        showBrowzineButton: false,
      });
    });

    it('should return default response when entity type cannot be determined', async () => {
      const invalidSearchEntity: SearchEntity = {
        pnx: {
          addata: {},
          display: {
            title: ['invalid entity'],
            type: [],
          },
        },
      };

      const result$ = service.getDisplayInfo(invalidSearchEntity);
      const result = await firstValueFrom(result$);

      expect(result).toEqual({
        entityType: EntityType.Unknown,
        mainButtonType: ButtonType.None,
        mainUrl: '',
        secondaryUrl: '',
        showSecondaryButton: false,
        showBrowzineButton: false,
      });
    });

    it('should handle article with no URLs and config disabled', async () => {
      // Create a new test module with different config
      const mockConfig = { ...MOCK_MODULE_PARAMETERS };
      mockConfig.articlePDFDownloadLinkEnabled = false;
      mockConfig.articleLinkEnabled = false;
      mockConfig.articleRetractionWatchEnabled = false;
      mockConfig.articleExpressionOfConcernEnabled = false;
      mockConfig.problematicJournalEnabled = false;
      mockConfig.documentDeliveryFulfillmentEnabled = false;
      mockConfig.articlePDFDownloadViaUnpaywallEnabled = false;
      mockConfig.articleLinkViaUnpaywallEnabled = false;

      const testBed = await createTestModule(mockConfig);
      const testService = testBed.inject(ButtonInfoService);

      const articleWithNoUrls: ArticleData = {
        ...articleData,
        fullTextFile: '',
        contentLocation: '',
        retractionNoticeUrl: '',
        expressionOfConcernNoticeUrl: '',
        problematicJournalArticleNoticeUrl: '',
        documentDeliveryFulfillmentUrl: '',
      };

      const mockedApiResult: ApiResult = { ...responseMetaData };
      mockedApiResult.body.data = articleWithNoUrls;
      mockedApiResult.body.included = undefined;

      const { displayInfo: buttonInfo } = testService.displayWaterfall(
        mockedApiResult,
        EntityType.Article
      );

      expect(buttonInfo.mainButtonType).toBe(ButtonType.None);
      expect(buttonInfo.mainUrl).toBe('');
      expect(buttonInfo.showBrowzineButton).toBeFalse();
      expect(buttonInfo.showSecondaryButton).toBeFalse();
    });

    it('should handle invalid API response data', () => {
      const invalidApiResult: ApiResult = {
        ...responseMetaData,
        body: {
          data: {} as any, // Use empty object instead of null
        },
      };

      const { displayInfo: buttonInfo } = service.displayWaterfall(
        invalidApiResult,
        EntityType.Article
      );

      expect(buttonInfo.mainButtonType).toBe(ButtonType.None);
      expect(buttonInfo.mainUrl).toBe('');
      expect(buttonInfo.entityType).toBe(EntityType.Unknown);
    });
  });

  describe('#buildStackOptions', () => {
    it('should build Third Iron main button when displayInfo has valid entity and button type', () => {
      const displayInfo: DisplayWaterfallResponse = {
        entityType: EntityType.Article,
        mainButtonType: ButtonType.DirectToPDF,
        mainUrl: 'https://example.com/pdf',
        secondaryUrl: '',
        showSecondaryButton: false,
        showBrowzineButton: false,
        browzineUrl: '',
      };

      const viewModel: any = {
        onlineLinks: [],
        directLink: '',
      };

      const result = service.buildCombinedLinks(displayInfo, viewModel);

      expect(result).toHaveSize(1);
      expect(result[0]).toEqual({
        source: 'thirdIron',
        entityType: EntityType.Article,
        mainButtonType: ButtonType.DirectToPDF,
        url: 'https://example.com/pdf',
        ariaLabel: '',
        label: '',
      });
    });

    it('should build Third Iron secondary button when showSecondaryButton is true', () => {
      const displayInfo: DisplayWaterfallResponse = {
        entityType: EntityType.Article,
        mainButtonType: ButtonType.DirectToPDF,
        mainUrl: 'https://example.com/pdf',
        secondaryUrl: 'https://example.com/article',
        showSecondaryButton: true,
        showBrowzineButton: false,
        browzineUrl: '',
      };

      const viewModel: any = {
        onlineLinks: [],
        directLink: '',
      };

      const result = service.buildCombinedLinks(displayInfo, viewModel);

      expect(result).toHaveSize(2);
      expect(result[0]).toEqual({
        source: 'thirdIron',
        entityType: EntityType.Article,
        mainButtonType: ButtonType.DirectToPDF,
        url: 'https://example.com/pdf',
        ariaLabel: '',
        label: '',
      });
      expect(result[1]).toEqual({
        source: 'thirdIron',
        entityType: EntityType.Article,
        url: 'https://example.com/article',
        showSecondaryButton: true,
      });
    });

    it('should not build Third Iron button when entity type is Unknown', () => {
      const displayInfo: DisplayWaterfallResponse = {
        entityType: EntityType.Unknown,
        mainButtonType: ButtonType.None,
        mainUrl: '',
        secondaryUrl: '',
        showSecondaryButton: false,
        showBrowzineButton: false,
        browzineUrl: '',
      };

      const viewModel: any = {
        onlineLinks: [],
        directLink: '',
      };

      const result = service.buildCombinedLinks(displayInfo, viewModel);

      expect(result).toHaveSize(0);
    });

    it('should not build Third Iron button when button type is None', () => {
      const displayInfo: DisplayWaterfallResponse = {
        entityType: EntityType.Article,
        mainButtonType: ButtonType.None,
        mainUrl: '',
        secondaryUrl: '',
        showSecondaryButton: false,
        showBrowzineButton: false,
        browzineUrl: '',
      };

      const viewModel: any = {
        onlineLinks: [],
        directLink: '',
      };

      const result = service.buildCombinedLinks(displayInfo, viewModel);

      expect(result).toHaveSize(0);
    });

    it('should build Primo online links when viewModel has onlineLinks and link optimizer is disabled', () => {
      const displayInfo: DisplayWaterfallResponse = {
        entityType: EntityType.Article,
        mainButtonType: ButtonType.DirectToPDF,
        mainUrl: 'https://example.com/pdf',
        secondaryUrl: '',
        showSecondaryButton: false,
        showBrowzineButton: false,
        browzineUrl: '',
      };

      const viewModel: any = {
        onlineLinks: [
          {
            type: 'PDF',
            url: 'https://example.com/primo-pdf',
            source: 'quicklink',
            ariaLabel: 'Download PDF',
          },
          {
            type: 'HTML',
            url: 'https://example.com/primo-html',
            source: 'quicklink',
            ariaLabel: 'Read Online',
          },
        ],
        directLink: '',
      };

      const result = service.buildCombinedLinks(displayInfo, viewModel);

      expect(result).toHaveSize(3); // 1 Third Iron + 2 Primo links
      expect(result[1]).toEqual({
        source: 'quicklink',
        entityType: 'PDF',
        url: 'https://example.com/primo-pdf',
        ariaLabel: 'Download PDF',
        label: 'Get PDF', // From mock translation service
      });
      expect(result[2]).toEqual({
        source: 'quicklink',
        entityType: 'HTML',
        url: 'https://example.com/primo-html',
        ariaLabel: 'Read Online',
        label: 'Read Online', // From mock translation service
      });
    });

    it('should not build Primo online links when link optimizer is enabled', async () => {
      // Create a new test module with link optimizer enabled
      const mockConfig = { ...MOCK_MODULE_PARAMETERS };
      mockConfig.enableLinkOptimizer = true;

      const testBed = await createTestModule(mockConfig);
      const testService = testBed.inject(ButtonInfoService);

      const displayInfo: DisplayWaterfallResponse = {
        entityType: EntityType.Article,
        mainButtonType: ButtonType.DirectToPDF,
        mainUrl: 'https://example.com/pdf',
        secondaryUrl: '',
        showSecondaryButton: false,
        showBrowzineButton: false,
        browzineUrl: '',
      };

      const viewModel: any = {
        onlineLinks: [
          {
            type: 'PDF',
            url: 'https://example.com/primo-pdf',
            source: 'quicklink',
          },
        ],
        directLink: '',
      };

      const result = testService.buildCombinedLinks(displayInfo, viewModel);

      expect(result).toHaveSize(1); // Only Third Iron button, no Primo links
      expect(result[0].source).toBe('thirdIron');
    });

    it('should build the Primo availability link when the host has an online availability status and showLinkResolverLink is true', async () => {
      const mockConfig = { ...MOCK_MODULE_PARAMETERS };
      mockConfig.showLinkResolverLink = true;

      const testBed = await createTestModule(mockConfig);
      const testService = testBed.inject(ButtonInfoService);

      const displayInfo: DisplayWaterfallResponse = {
        entityType: EntityType.Article,
        mainButtonType: ButtonType.DirectToPDF,
        mainUrl: 'https://example.com/pdf',
        secondaryUrl: '',
        showSecondaryButton: false,
        showBrowzineButton: false,
        browzineUrl: '',
      };

      const viewModel: any = { onlineLinks: [], ariaLabel: 'Direct link aria label' };

      const result = testService.buildCombinedLinks(
        displayInfo,
        viewModel,
        { ...DEFAULT_PRIMO_LINK_LABELS, directLinkAriaLabel: 'Open in new tab' },
        createAvailabilityHost()
      );

      expect(result).toHaveSize(2); // 1 Third Iron + 1 Primo availability link
      expect(result[1]).toEqual({
        source: 'primoAvailability',
        entityType: 'primoAvailability',
        url: '',
        action: jasmine.any(Function),
        ariaLabel: 'Other online options Open in new tab',
        label: 'Other online options', // option when more than one item in the stack
      });
    });

    // The November 2026 Primo build removed the direct link from the Primo viewModel
    it('should hand the click to Primo with no direct link on newer Primo builds', async () => {
      const testBed = await createTestModule({
        ...MOCK_MODULE_PARAMETERS,
        showLinkResolverLink: true,
      });
      const testService = testBed.inject(ButtonInfoService);
      const host = createAvailabilityHost();

      const result = testService.buildPrimoLinks(
        { onlineLinks: [], consolidatedCoverage: '', ariaLabel: '' },
        DEFAULT_PRIMO_LINK_LABELS,
        EntityType.Article,
        host
      );
      result[0].action!();

      expect(host.onAvailabilityClicked).toHaveBeenCalledOnceWith(undefined);
    });

    it('should pass the view model directLink to Primo on Primo builds released before November 2026', async () => {
      const testBed = await createTestModule({
        ...MOCK_MODULE_PARAMETERS,
        showLinkResolverLink: true,
      });
      const testService = testBed.inject(ButtonInfoService);
      const host = createAvailabilityHost();

      const result = testService.buildPrimoLinks(
        {
          onlineLinks: [],
          consolidatedCoverage: '',
          directLink: '/nde/fulldisplay?docid=AAA',
          ariaLabel: '',
        },
        DEFAULT_PRIMO_LINK_LABELS,
        EntityType.Article,
        host
      );
      result[0].action!();

      expect(host.onAvailabilityClicked).toHaveBeenCalledOnceWith('/nde/fulldisplay?docid=AAA');
    });

    it('should not build the Primo availability link when the host has no online availability status', async () => {
      const testBed = await createTestModule({
        ...MOCK_MODULE_PARAMETERS,
        showLinkResolverLink: true,
      });
      const testService = testBed.inject(ButtonInfoService);
      const viewModel: any = { onlineLinks: [], ariaLabel: '' };

      expect(
        testService.buildPrimoLinks(
          viewModel,
          DEFAULT_PRIMO_LINK_LABELS,
          EntityType.Article,
          createAvailabilityHost(null)
        )
      ).toEqual([]);
      expect(
        testService.buildPrimoLinks(
          viewModel,
          DEFAULT_PRIMO_LINK_LABELS,
          EntityType.Article,
          createAvailabilityHost('')
        )
      ).toEqual([]);
    });

    it('should not build the Primo availability link when the host has no click handler', async () => {
      const testBed = await createTestModule({
        ...MOCK_MODULE_PARAMETERS,
        showLinkResolverLink: true,
      });
      const testService = testBed.inject(ButtonInfoService);

      const result = testService.buildPrimoLinks(
        { onlineLinks: [], consolidatedCoverage: '', ariaLabel: '' },
        DEFAULT_PRIMO_LINK_LABELS,
        EntityType.Article,
        { onlineAvailability: 'not_restricted' }
      );

      expect(result).toEqual([]);
    });

    it('should not build the Primo availability link when no host is passed', async () => {
      const testBed = await createTestModule({
        ...MOCK_MODULE_PARAMETERS,
        showLinkResolverLink: true,
      });
      const testService = testBed.inject(ButtonInfoService);

      const result = testService.buildPrimoLinks(
        { onlineLinks: [], consolidatedCoverage: '', ariaLabel: '' },
        DEFAULT_PRIMO_LINK_LABELS,
        EntityType.Article
      );

      expect(result).toEqual([]);
    });

    it('should prefer translated direct-link aria-label from labels bundle when provided', async () => {
      const mockConfig = { ...MOCK_MODULE_PARAMETERS };
      mockConfig.showLinkResolverLink = true;

      const testBed = await createTestModule(mockConfig);
      const testService = testBed.inject(ButtonInfoService);

      const displayInfo: DisplayWaterfallResponse = {
        entityType: EntityType.Article,
        mainButtonType: ButtonType.DirectToPDF,
        mainUrl: 'https://example.com/pdf',
        secondaryUrl: '',
        showSecondaryButton: false,
        showBrowzineButton: false,
        browzineUrl: '',
      };

      const viewModel: any = { onlineLinks: [], ariaLabel: 'primo.directLink.aria' };

      const result = testService.buildCombinedLinks(
        displayInfo,
        viewModel,
        { ...DEFAULT_PRIMO_LINK_LABELS, directLinkAriaLabel: 'Translated Open in new tab' },
        createAvailabilityHost()
      );

      expect(result[1].ariaLabel).toBe('Other online options Translated Open in new tab');
    });

    it('should label the Primo availability link as Available Online when it is the only option', async () => {
      const mockConfig = { ...MOCK_MODULE_PARAMETERS };
      mockConfig.showLinkResolverLink = true;

      const testBed = await createTestModule(mockConfig);
      const testService = testBed.inject(ButtonInfoService);

      const displayInfo: DisplayWaterfallResponse = {
        entityType: EntityType.Unknown,
        mainButtonType: ButtonType.None,
        mainUrl: '',
        secondaryUrl: '',
        showSecondaryButton: false,
        showBrowzineButton: false,
        browzineUrl: '',
      };

      const viewModel: any = { onlineLinks: [], ariaLabel: 'Direct link aria label' };

      const result = testService.buildCombinedLinks(
        displayInfo,
        viewModel,
        { ...DEFAULT_PRIMO_LINK_LABELS, directLinkAriaLabel: 'Open in new tab' },
        createAvailabilityHost()
      );

      expect(result).toHaveSize(1);
      expect(result[0]).toEqual({
        source: 'primoAvailability',
        entityType: 'primoAvailability',
        url: '',
        action: jasmine.any(Function),
        ariaLabel: 'Available Online Open in new tab',
        label: 'Available Online', // only option in the stack
      });
    });

    it('should name the record in the Available Online aria label, matching what Primo does', async () => {
      const testBed = await createTestModule({
        ...MOCK_MODULE_PARAMETERS,
        showLinkResolverLink: true,
      });
      const testService = testBed.inject(ButtonInfoService);
      const host = {
        ...createAvailabilityHost(),
        searchResult: { pnx: { display: { title: ['Critical care'] } } } as any,
      };

      const result = testService.buildPrimoLinks(
        { onlineLinks: [], consolidatedCoverage: '', ariaLabel: '' },
        { ...DEFAULT_PRIMO_LINK_LABELS, directLinkAriaLabel: 'Opens in a new tab' },
        EntityType.Journal,
        host
      );

      expect(result[0].ariaLabel).toBe('Available Online (Critical care) Opens in a new tab');
    });

    it('should not name the record in the "Other online options" aria label, matching what Primo does', async () => {
      const testBed = await createTestModule({
        ...MOCK_MODULE_PARAMETERS,
        showLinkResolverLink: true,
      });
      const testService = testBed.inject(ButtonInfoService);
      const host = {
        ...createAvailabilityHost(),
        searchResult: { pnx: { display: { title: ['Critical care'] } } } as any,
      };

      const result = testService.buildPrimoLinks(
        {
          onlineLinks: [{ type: 'PDF', url: 'https://example.com/pdf', source: 'quicklink' }],
          consolidatedCoverage: '',
          ariaLabel: '',
        },
        { ...DEFAULT_PRIMO_LINK_LABELS, directLinkAriaLabel: 'Opens in a new tab' },
        EntityType.Journal,
        host
      );

      expect(result[1].ariaLabel).toBe('Other online options Opens in a new tab');
    });

    it('should not build the Primo availability link when showLinkResolverLink is false', async () => {
      const mockConfig = { ...MOCK_MODULE_PARAMETERS };
      mockConfig.showLinkResolverLink = false;

      const testBed = await createTestModule(mockConfig);
      const testService = testBed.inject(ButtonInfoService);

      const displayInfo: DisplayWaterfallResponse = {
        entityType: EntityType.Article,
        mainButtonType: ButtonType.DirectToPDF,
        mainUrl: 'https://example.com/pdf',
        secondaryUrl: '',
        showSecondaryButton: false,
        showBrowzineButton: false,
        browzineUrl: '',
      };

      const viewModel: any = { onlineLinks: [], ariaLabel: 'Direct link aria label' };

      const result = testService.buildCombinedLinks(
        displayInfo,
        viewModel,
        DEFAULT_PRIMO_LINK_LABELS,
        createAvailabilityHost()
      );

      expect(result).toHaveSize(1); // Only Third Iron button, no Primo availability link
      expect(result[0].source).toBe('thirdIron');
    });

    it('should handle complete stack with Third Iron, Primo links, and the Primo availability link', async () => {
      const mockConfig = { ...MOCK_MODULE_PARAMETERS };
      mockConfig.enableLinkOptimizer = false;
      mockConfig.showLinkResolverLink = true;

      const testBed = await createTestModule(mockConfig);
      const testService = testBed.inject(ButtonInfoService);

      const displayInfo: DisplayWaterfallResponse = {
        entityType: EntityType.Article,
        mainButtonType: ButtonType.DirectToPDF,
        mainUrl: 'https://example.com/pdf',
        secondaryUrl: 'https://example.com/article',
        showSecondaryButton: true,
        showBrowzineButton: false,
        browzineUrl: '',
      };

      const viewModel: any = {
        onlineLinks: [
          {
            type: 'PDF',
            url: 'https://example.com/primo-pdf',
            source: 'quicklink',
            ariaLabel: 'Download PDF',
          },
        ],
        ariaLabel: 'Direct link aria label',
      };

      const result = testService.buildCombinedLinks(
        displayInfo,
        viewModel,
        DEFAULT_PRIMO_LINK_LABELS,
        createAvailabilityHost()
      );

      expect(result).toHaveSize(4); // 1 Third Iron main + 1 Third Iron secondary + 1 Primo + 1 availability
      expect(result[0].source).toBe('thirdIron');
      expect(result[1].source).toBe('thirdIron');
      expect(result[1].showSecondaryButton).toBe(true);
      expect(result[2].source).toBe('quicklink');
      expect(result[3].source).toBe('primoAvailability');
    });

    it('should add BrowZine button for SingleStack when enabled and browzineUrl is provided', async () => {
      const mockConfig = { ...MOCK_MODULE_PARAMETERS };
      mockConfig.viewOption = 'single-stack';
      mockConfig.showLinkResolverLink = false;

      const testBed = await createTestModule(mockConfig);
      const testService = testBed.inject(ButtonInfoService);

      const displayInfo: DisplayWaterfallResponse = {
        entityType: EntityType.Journal,
        mainButtonType: ButtonType.DirectToPDF, // main button type doesn't matter for adding the BrowZine stack item
        mainUrl: 'https://example.com/main',
        secondaryUrl: '',
        showSecondaryButton: false,
        showBrowzineButton: true,
        browzineUrl: 'https://example.com/browzine',
      };

      const viewModel: any = { onlineLinks: [], directLink: '' };

      const result = testService.buildStackOptions(displayInfo, viewModel);

      expect(result).toHaveSize(2);
      expect(result[0]).toEqual({
        source: 'thirdIron',
        entityType: EntityType.Journal,
        mainButtonType: ButtonType.DirectToPDF,
        url: 'https://example.com/main',
        ariaLabel: '',
        label: '',
      });
      expect(result[1]).toEqual({
        source: 'thirdIron',
        entityType: EntityType.Journal,
        mainButtonType: ButtonType.Browzine,
        url: 'https://example.com/browzine',
      });
    });

    it('should not add BrowZine button when viewOption is not SingleStack', async () => {
      const mockConfig = { ...MOCK_MODULE_PARAMETERS };
      mockConfig.viewOption = 'no-stack';
      mockConfig.showLinkResolverLink = false;

      const testBed = await createTestModule(mockConfig);
      const testService = testBed.inject(ButtonInfoService);

      const displayInfo: DisplayWaterfallResponse = {
        entityType: EntityType.Journal,
        mainButtonType: ButtonType.DirectToPDF,
        mainUrl: 'https://example.com/main',
        secondaryUrl: '',
        showSecondaryButton: false,
        showBrowzineButton: true,
        browzineUrl: 'https://example.com/browzine',
      };

      const viewModel: any = { onlineLinks: [], directLink: '' };
      const result = testService.buildStackOptions(displayInfo, viewModel);

      expect(result).toHaveSize(1);
      expect(result[0].url).toBe('https://example.com/main');
    });

    it('should not add BrowZine button when browzineUrl is missing (even in SingleStack)', async () => {
      const mockConfig = { ...MOCK_MODULE_PARAMETERS };
      mockConfig.viewOption = 'single-stack';
      mockConfig.showLinkResolverLink = false;

      const testBed = await createTestModule(mockConfig);
      const testService = testBed.inject(ButtonInfoService);

      const displayInfo: DisplayWaterfallResponse = {
        entityType: EntityType.Journal,
        mainButtonType: ButtonType.DirectToPDF,
        mainUrl: 'https://example.com/main',
        secondaryUrl: '',
        showSecondaryButton: false,
        showBrowzineButton: true,
        browzineUrl: '',
      };

      const viewModel: any = { onlineLinks: [], directLink: '' };
      const result = testService.buildStackOptions(displayInfo, viewModel);

      expect(result).toHaveSize(1);
      expect(result[0].url).toBe('https://example.com/main');
    });
  });

  // A journal with BrowZine but no Third Iron main button:
  // where the Primo availability link lands (and so its label) depends on the view option.
  describe('Primo availability link position per view option', () => {
    const journalDisplayInfo: DisplayWaterfallResponse = {
      entityType: EntityType.Journal,
      mainButtonType: ButtonType.None,
      mainUrl: '',
      secondaryUrl: '',
      showSecondaryButton: false,
      showBrowzineButton: true,
      browzineUrl: 'https://example.com/browzine',
    };
    const viewModel: any = { onlineLinks: [], ariaLabel: '' };

    const serviceFor = async (viewOption: string) => {
      const testBed = await createTestModule({
        ...MOCK_MODULE_PARAMETERS,
        viewOption,
        showLinkResolverLink: true,
      });
      return testBed.inject(ButtonInfoService);
    };

    it('stack-plus-browzine: Primo availability link is the main stack button, labeled Available Online', async () => {
      const testService = await serviceFor('stack-plus-browzine');
      const host = createAvailabilityHost();

      const result = testService.buildCombinedLinks(
        journalDisplayInfo,
        viewModel,
        DEFAULT_PRIMO_LINK_LABELS,
        host
      );

      expect(result.map(l => l.source)).toEqual(['primoAvailability']);
      expect(result[0].label).toBe('Available Online');
      result[0].action!();
      expect(host.onAvailabilityClicked).toHaveBeenCalledTimes(1);
    });

    it('single-stack: Primo availability link follows BrowZine in the dropdown, labeled Other online options', async () => {
      const testService = await serviceFor('single-stack');
      const host = createAvailabilityHost();

      const result = testService.buildCombinedLinks(
        journalDisplayInfo,
        viewModel,
        DEFAULT_PRIMO_LINK_LABELS,
        host
      );

      expect(result.map(l => l.source)).toEqual(['thirdIron', 'primoAvailability']);
      expect(result[0].mainButtonType).toBe(ButtonType.Browzine);
      expect(result[1].label).toBe('Other online options');
      result[1].action!();
      expect(host.onAvailabilityClicked).toHaveBeenCalledTimes(1);
    });

    it('no-stack: Primo availability link is the main button of the Primo-only stack, labeled Available Online', async () => {
      const testService = await serviceFor('no-stack');
      const host = createAvailabilityHost();

      const result = testService.buildPrimoLinks(
        viewModel,
        DEFAULT_PRIMO_LINK_LABELS,
        EntityType.Journal,
        host
      );

      expect(result.map(l => l.source)).toEqual(['primoAvailability']);
      expect(result[0].label).toBe('Available Online');
      result[0].action!();
      expect(host.onAvailabilityClicked).toHaveBeenCalledTimes(1);
    });
  });

  // The newer showLinkResolverLinkOnArticles/showLinkResolverLinkOnJournals elements take
  // priority over the legacy showLinkResolverLink element when present.
  describe('link resolver link per entity type', () => {
    const availabilityViewModel = (): any => ({ onlineLinks: [], ariaLabel: 'aria' });

    const displayInfoFor = (entityType: EntityType): DisplayWaterfallResponse => ({
      entityType,
      mainButtonType: ButtonType.None,
      mainUrl: '',
      secondaryUrl: '',
      showSecondaryButton: false,
      showBrowzineButton: false,
      browzineUrl: '',
    });

    const getAvailabilityLink = (links: any[]) => links.find(l => l.source === 'primoAvailability');

    it('hides the article availability link when showLinkResolverLinkOnArticles is false (overriding legacy true)', async () => {
      const testBed = await createTestModule({
        ...MOCK_MODULE_PARAMETERS,
        showLinkResolverLink: true,
        showLinkResolverLinkOnArticles: false,
      });
      const testService = testBed.inject(ButtonInfoService);

      const result = testService.buildCombinedLinks(
        displayInfoFor(EntityType.Article),
        availabilityViewModel(),
        DEFAULT_PRIMO_LINK_LABELS,
        createAvailabilityHost()
      );

      expect(getAvailabilityLink(result)).toBeUndefined();
    });

    it('shows the article availability link when showLinkResolverLinkOnArticles is true (overriding legacy false)', async () => {
      const testBed = await createTestModule({
        ...MOCK_MODULE_PARAMETERS,
        showLinkResolverLink: false,
        showLinkResolverLinkOnArticles: true,
      });
      const testService = testBed.inject(ButtonInfoService);

      const result = testService.buildCombinedLinks(
        displayInfoFor(EntityType.Article),
        availabilityViewModel(),
        DEFAULT_PRIMO_LINK_LABELS,
        createAvailabilityHost()
      );

      expect(getAvailabilityLink(result)).toBeDefined();
    });

    it('hides the journal availability link when showLinkResolverLinkOnJournals is false (overriding legacy true)', async () => {
      const testBed = await createTestModule({
        ...MOCK_MODULE_PARAMETERS,
        showLinkResolverLink: true,
        showLinkResolverLinkOnJournals: false,
      });
      const testService = testBed.inject(ButtonInfoService);

      const result = testService.buildCombinedLinks(
        displayInfoFor(EntityType.Journal),
        availabilityViewModel(),
        DEFAULT_PRIMO_LINK_LABELS,
        createAvailabilityHost()
      );

      expect(getAvailabilityLink(result)).toBeUndefined();
    });

    it('shows the journal availability link when showLinkResolverLinkOnJournals is true (overriding legacy false)', async () => {
      const testBed = await createTestModule({
        ...MOCK_MODULE_PARAMETERS,
        showLinkResolverLink: false,
        showLinkResolverLinkOnJournals: true,
      });
      const testService = testBed.inject(ButtonInfoService);

      const result = testService.buildCombinedLinks(
        displayInfoFor(EntityType.Journal),
        availabilityViewModel(),
        DEFAULT_PRIMO_LINK_LABELS,
        createAvailabilityHost()
      );

      expect(getAvailabilityLink(result)).toBeDefined();
    });

    it('allows independent control of article vs journal availability links', async () => {
      const testBed = await createTestModule({
        ...MOCK_MODULE_PARAMETERS,
        showLinkResolverLink: true,
        showLinkResolverLinkOnArticles: false,
        showLinkResolverLinkOnJournals: true,
      });
      const testService = testBed.inject(ButtonInfoService);

      const articleResult = testService.buildCombinedLinks(
        displayInfoFor(EntityType.Article),
        availabilityViewModel(),
        DEFAULT_PRIMO_LINK_LABELS,
        createAvailabilityHost()
      );
      const journalResult = testService.buildCombinedLinks(
        displayInfoFor(EntityType.Journal),
        availabilityViewModel(),
        DEFAULT_PRIMO_LINK_LABELS,
        createAvailabilityHost()
      );

      expect(getAvailabilityLink(articleResult)).toBeUndefined();
      expect(getAvailabilityLink(journalResult)).toBeDefined();
    });

    it('falls back to legacy showLinkResolverLink when the new elements are absent', async () => {
      const testBed = await createTestModule({
        ...MOCK_MODULE_PARAMETERS,
        showLinkResolverLink: true,
      });
      const testService = testBed.inject(ButtonInfoService);

      const articleResult = testService.buildCombinedLinks(
        displayInfoFor(EntityType.Article),
        availabilityViewModel(),
        DEFAULT_PRIMO_LINK_LABELS,
        createAvailabilityHost()
      );
      const journalResult = testService.buildCombinedLinks(
        displayInfoFor(EntityType.Journal),
        availabilityViewModel(),
        DEFAULT_PRIMO_LINK_LABELS,
        createAvailabilityHost()
      );

      expect(getAvailabilityLink(articleResult)).toBeDefined();
      expect(getAvailabilityLink(journalResult)).toBeDefined();
    });

    it('buildPrimoLinks (NoStack) respects per-entity-type config using the passed entityType', async () => {
      const testBed = await createTestModule({
        ...MOCK_MODULE_PARAMETERS,
        showLinkResolverLink: true,
        showLinkResolverLinkOnArticles: false,
        showLinkResolverLinkOnJournals: true,
      });
      const testService = testBed.inject(ButtonInfoService);

      const articleResult = testService.buildPrimoLinks(
        availabilityViewModel(),
        DEFAULT_PRIMO_LINK_LABELS,
        EntityType.Article,
        createAvailabilityHost()
      );
      const journalResult = testService.buildPrimoLinks(
        availabilityViewModel(),
        DEFAULT_PRIMO_LINK_LABELS,
        EntityType.Journal,
        createAvailabilityHost()
      );

      expect(getAvailabilityLink(articleResult)).toBeUndefined();
      expect(getAvailabilityLink(journalResult)).toBeDefined();
    });
  });

  describe('campus label prefix', () => {
    const prefixDisplayInfo: DisplayWaterfallResponse = {
      entityType: EntityType.Article,
      mainButtonType: ButtonType.DirectToPDF,
      mainUrl: 'https://example.com/pdf',
      secondaryUrl: 'https://example.com/article',
      showSecondaryButton: true,
      showBrowzineButton: true,
      browzineUrl: 'https://example.com/browzine',
    };

    const prefixViewModel: any = {
      onlineLinks: [
        { type: 'PDF', url: 'https://primo.example/pdf', ariaLabel: 'Get PDF for this record' },
        { type: 'HTML', url: 'https://primo.example/html' },
      ],
      consolidatedCoverage: '',
      ariaLabel: '',
    };

    const createPrefixService = async () => {
      const testBed = await createTestModule({
        ...MOCK_MODULE_PARAMETERS,
        viewOption: 'single-stack',
        showLinkResolverLink: true,
      });
      return testBed.inject(ButtonInfoService);
    };

    it('prefixes Primo link labels and aria-labels and leaves Third Iron labels to the button components', async () => {
      const testService = await createPrefixService();

      const result = testService.buildCombinedLinks(
        prefixDisplayInfo,
        prefixViewModel,
        DEFAULT_PRIMO_LINK_LABELS,
        createAvailabilityHost(),
        'NTK:'
      );

      const thirdIronLinks = result.filter(link => link.source === 'thirdIron');
      expect(thirdIronLinks).toHaveSize(3); // main, secondary, BrowZine
      thirdIronLinks.forEach(link => {
        expect(link.labelPrefix).toBe('NTK:');
        expect(link.label ?? '').not.toContain('NTK:');
      });

      const primoLinks = result.filter(link => link.source !== 'thirdIron');
      expect(primoLinks.map(link => [link.label, link.ariaLabel])).toEqual([
        ['NTK: Get PDF', 'NTK: Get PDF for this record'],
        // No Primo aria-label: stays empty so stacked-button falls back to the prefixed label.
        ['NTK: Read Online', ''],
        ['NTK: Other online options', 'NTK: Other online options'],
      ]);
      primoLinks.forEach(link => expect(link.labelPrefix).toBeUndefined());
    });

    it('keeps the Primo availability link action after prefixing', async () => {
      const testService = await createPrefixService();
      const host = createAvailabilityHost();

      const result = testService.buildPrimoLinks(
        { onlineLinks: [], consolidatedCoverage: '', ariaLabel: '' },
        DEFAULT_PRIMO_LINK_LABELS,
        EntityType.Article,
        host,
        'VSCHT:'
      );
      expect(result[0].label).toBe('VSCHT: Available Online');
      result[0].action!();

      expect(host.onAvailabilityClicked).toHaveBeenCalledTimes(1);
    });

    it('trims the prefix', async () => {
      const testService = await createPrefixService();

      const result = testService.buildCombinedLinks(
        prefixDisplayInfo,
        prefixViewModel,
        DEFAULT_PRIMO_LINK_LABELS,
        null,
        '  NTK:  '
      );

      expect(result[0].labelPrefix).toBe('NTK:');
      expect(result.find(link => link.entityType === 'PDF')?.label).toBe('NTK: Get PDF');
    });

    it('returns the same links as before when the prefix is empty or blank', async () => {
      const testService = await createPrefixService();
      const build = (prefix?: string) =>
        testService.buildCombinedLinks(
          prefixDisplayInfo,
          prefixViewModel,
          DEFAULT_PRIMO_LINK_LABELS,
          null,
          prefix
        );

      const unprefixed = build();
      expect(build('')).toEqual(unprefixed);
      expect(build('   ')).toEqual(unprefixed);
      unprefixed.forEach(link => expect(link.labelPrefix).toBeUndefined());
    });
  });
});
