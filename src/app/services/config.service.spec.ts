import { TestBed } from '@angular/core/testing';

import { ConfigService } from './config.service';
import { CampusConfig } from '../types/campusConfig.types';

// Mock module parameters that can be reused across test files
export const MOCK_MODULE_PARAMETERS = {
  apiKey: 'a9c7fb8f-9758-4ff9-9dc9-fcb4cbf32724',
  libraryId: '222',
  articlePDFDownloadLinkEnabled: true,
  articleLinkEnabled: true,
  showFormatChoice: true,
  articleRetractionWatchEnabled: true,
  problematicJournalEnabled: true,
  articleExpressionOfConcernEnabled: true,
  journalBrowZineWebLinkTextEnabled: true,
  journalCoverImagesEnabled: true,
  articleBrowZineWebLinkTextEnabled: true,
  documentDeliveryFulfillmentEnabled: true,
  showLinkResolverLink: true,
  enableLinkOptimizer: false,
  viewOption: 'no-stack',
  // Unpaywall-specific parameters
  unpaywallEmailAddressKey: 'info@thirdiron.com',
  articlePDFDownloadViaUnpaywallEnabled: true,
  articleLinkViaUnpaywallEnabled: true,
  articleAcceptedManuscriptPDFViaUnpaywallEnabled: true,
  articleAcceptedManuscriptArticleLinkViaUnpaywallEnabled: true,
  //TODO: add all the other module parameters
};

const createTestModule = async (config: any) => {
  TestBed.resetTestingModule();
  TestBed.configureTestingModule({
    providers: [
      ConfigService,
      {
        provide: 'MODULE_PARAMETERS',
        useValue: config,
      },
    ],
  });
  await TestBed.compileComponents();
  return TestBed;
};

describe('ConfigService', () => {
  let service: ConfigService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        ConfigService,
        {
          provide: 'MODULE_PARAMETERS',
          useValue: MOCK_MODULE_PARAMETERS,
        },
      ],
    });
    service = TestBed.inject(ConfigService);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  describe('getIsUnpaywallEnabled', () => {
    it('should return true when any unpaywall parameter is enabled', () => {
      expect(service.getIsUnpaywallEnabled()).toBeTrue();
    });

    it('should return false when all unpaywall parameters are disabled', async () => {
      const disabledConfig = {
        ...MOCK_MODULE_PARAMETERS,
        articlePDFDownloadViaUnpaywallEnabled: false,
        articleLinkViaUnpaywallEnabled: false,
        articleAcceptedManuscriptPDFViaUnpaywallEnabled: false,
        articleAcceptedManuscriptArticleLinkViaUnpaywallEnabled: false,
      };

      const testBed = await createTestModule(disabledConfig);
      const testService = testBed.inject(ConfigService);

      expect(testService.getIsUnpaywallEnabled()).toBeFalse();
    });

    it('should return true when at least one unpaywall parameter is enabled', async () => {
      const partialConfig = {
        ...MOCK_MODULE_PARAMETERS,
        articlePDFDownloadViaUnpaywallEnabled: false,
        articleLinkViaUnpaywallEnabled: false,
        articleAcceptedManuscriptPDFViaUnpaywallEnabled: false,
        articleAcceptedManuscriptArticleLinkViaUnpaywallEnabled: true, // Only this one enabled
      };

      const testBed = await createTestModule(partialConfig);
      const testService = testBed.inject(ConfigService);

      expect(testService.getIsUnpaywallEnabled()).toBeTrue();
    });
  });

  describe('showDirectToPDFLink', () => {
    it('should return true when articlePDFDownloadLinkEnabled is true', () => {
      expect(service.showDirectToPDFLink()).toBeTrue();
    });

    it('should return false when articlePDFDownloadLinkEnabled is false', async () => {
      const disabledConfig = {
        ...MOCK_MODULE_PARAMETERS,
        articlePDFDownloadLinkEnabled: false,
      };

      const testBed = await createTestModule(disabledConfig);
      const testService = testBed.inject(ConfigService);

      expect(testService.showDirectToPDFLink()).toBeFalse();
    });
  });

  describe('showArticleLink', () => {
    it('should return true when articleLinkEnabled is true', () => {
      expect(service.showArticleLink()).toBeTrue();
    });

    it('should return false when articleLinkEnabled is false', async () => {
      const disabledConfig = {
        ...MOCK_MODULE_PARAMETERS,
        articleLinkEnabled: false,
      };

      const testBed = await createTestModule(disabledConfig);
      const testService = testBed.inject(ConfigService);

      expect(testService.showArticleLink()).toBeFalse();
    });
  });

  describe('showFormatChoice', () => {
    it('should return true when showFormatChoice is true', () => {
      expect(service.showFormatChoice()).toBeTrue();
    });

    it('should return false when showFormatChoice is false', async () => {
      const disabledConfig = {
        ...MOCK_MODULE_PARAMETERS,
        showFormatChoice: false,
      };

      const testBed = await createTestModule(disabledConfig);
      const testService = testBed.inject(ConfigService);

      expect(testService.showFormatChoice()).toBeFalse();
    });
  });

  describe('showRetractionWatch', () => {
    it('should return true when articleRetractionWatchEnabled is true', () => {
      expect(service.showRetractionWatch()).toBeTrue();
    });

    it('should return false when articleRetractionWatchEnabled is false', async () => {
      const disabledConfig = {
        ...MOCK_MODULE_PARAMETERS,
        articleRetractionWatchEnabled: false,
      };

      const testBed = await createTestModule(disabledConfig);
      const testService = testBed.inject(ConfigService);

      expect(testService.showRetractionWatch()).toBeFalse();
    });
  });

  describe('showProblematicJournal', () => {
    it('should return true when problematicJournalEnabled is true', () => {
      expect(service.showProblematicJournal()).toBeTrue();
    });

    it('should return false when problematicJournalEnabled is false', async () => {
      const disabledConfig = {
        ...MOCK_MODULE_PARAMETERS,
        problematicJournalEnabled: false,
      };

      const testBed = await createTestModule(disabledConfig);
      const testService = testBed.inject(ConfigService);

      expect(testService.showProblematicJournal()).toBeFalse();
    });
  });

  describe('showExpressionOfConcern', () => {
    it('should return true when articleExpressionOfConcernEnabled is true', () => {
      expect(service.showExpressionOfConcern()).toBeTrue();
    });

    it('should return false when articleExpressionOfConcernEnabled is false', async () => {
      const disabledConfig = {
        ...MOCK_MODULE_PARAMETERS,
        articleExpressionOfConcernEnabled: false,
      };

      const testBed = await createTestModule(disabledConfig);
      const testService = testBed.inject(ConfigService);

      expect(testService.showExpressionOfConcern()).toBeFalse();
    });
  });

  describe('showUnpaywallDirectToPDFLink', () => {
    it('should return true when articlePDFDownloadViaUnpaywallEnabled is true', () => {
      expect(service.showUnpaywallDirectToPDFLink()).toBeTrue();
    });

    it('should return false when articlePDFDownloadViaUnpaywallEnabled is false', async () => {
      const disabledConfig = {
        ...MOCK_MODULE_PARAMETERS,
        articlePDFDownloadViaUnpaywallEnabled: false,
      };

      const testBed = await createTestModule(disabledConfig);
      const testService = testBed.inject(ConfigService);

      expect(testService.showUnpaywallDirectToPDFLink()).toBeFalse();
    });
  });

  describe('showUnpaywallArticleLink', () => {
    it('should return true when articleLinkViaUnpaywallEnabled is true', () => {
      expect(service.showUnpaywallArticleLink()).toBeTrue();
    });

    it('should return false when articleLinkViaUnpaywallEnabled is false', async () => {
      const disabledConfig = {
        ...MOCK_MODULE_PARAMETERS,
        articleLinkViaUnpaywallEnabled: false,
      };

      const testBed = await createTestModule(disabledConfig);
      const testService = testBed.inject(ConfigService);

      expect(testService.showUnpaywallArticleLink()).toBeFalse();
    });
  });

  describe('showUnpaywallManuscriptPDFLink', () => {
    it('should return true when articleAcceptedManuscriptPDFViaUnpaywallEnabled is true', () => {
      expect(service.showUnpaywallManuscriptPDFLink()).toBeTrue();
    });

    it('should return false when articleAcceptedManuscriptPDFViaUnpaywallEnabled is false', async () => {
      const disabledConfig = {
        ...MOCK_MODULE_PARAMETERS,
        articleAcceptedManuscriptPDFViaUnpaywallEnabled: false,
      };

      const testBed = await createTestModule(disabledConfig);
      const testService = testBed.inject(ConfigService);

      expect(testService.showUnpaywallManuscriptPDFLink()).toBeFalse();
    });
  });

  describe('showUnpaywallManuscriptArticleLink', () => {
    it('should return true when articleAcceptedManuscriptArticleLinkViaUnpaywallEnabled is true', () => {
      expect(service.showUnpaywallManuscriptArticleLink()).toBeTrue();
    });

    it('should return false when articleAcceptedManuscriptArticleLinkViaUnpaywallEnabled is false', async () => {
      const disabledConfig = {
        ...MOCK_MODULE_PARAMETERS,
        articleAcceptedManuscriptArticleLinkViaUnpaywallEnabled: false,
      };

      const testBed = await createTestModule(disabledConfig);
      const testService = testBed.inject(ConfigService);

      expect(testService.showUnpaywallManuscriptArticleLink()).toBeFalse();
    });
  });

  describe('showJournalBrowZineWebLinkText', () => {
    it('should return true when journalBrowZineWebLinkTextEnabled is true', () => {
      expect(service.showJournalBrowZineWebLinkText()).toBeTrue();
    });

    it('should return false when journalBrowZineWebLinkTextEnabled is false', async () => {
      const disabledConfig = {
        ...MOCK_MODULE_PARAMETERS,
        journalBrowZineWebLinkTextEnabled: false,
      };

      const testBed = await createTestModule(disabledConfig);
      const testService = testBed.inject(ConfigService);

      expect(testService.showJournalBrowZineWebLinkText()).toBeFalse();
    });
  });

  describe('showArticleBrowZineWebLinkText', () => {
    it('should return true when articleBrowZineWebLinkTextEnabled is true', () => {
      expect(service.showArticleBrowZineWebLinkText()).toBeTrue();
    });

    it('should return false when articleBrowZineWebLinkTextEnabled is false', async () => {
      const disabledConfig = {
        ...MOCK_MODULE_PARAMETERS,
        articleBrowZineWebLinkTextEnabled: false,
      };

      const testBed = await createTestModule(disabledConfig);
      const testService = testBed.inject(ConfigService);

      expect(testService.showArticleBrowZineWebLinkText()).toBeFalse();
    });
  });

  describe('showJournalCoverImages', () => {
    it('should return true when journalCoverImagesEnabled is true', () => {
      expect(service.showJournalCoverImages()).toBeTrue();
    });

    it('should return false when journalCoverImagesEnabled is false', async () => {
      const disabledConfig = {
        ...MOCK_MODULE_PARAMETERS,
        journalCoverImagesEnabled: false,
      };

      const testBed = await createTestModule(disabledConfig);
      const testService = testBed.inject(ConfigService);

      expect(testService.showJournalCoverImages()).toBeFalse();
    });
  });

  describe('showDocumentDeliveryFulfillment', () => {
    it('should return true when documentDeliveryFulfillmentEnabled is true', () => {
      expect(service.showDocumentDeliveryFulfillment()).toBeTrue();
    });

    it('should return false when documentDeliveryFulfillmentEnabled is false', async () => {
      const disabledConfig = {
        ...MOCK_MODULE_PARAMETERS,
        documentDeliveryFulfillmentEnabled: false,
      };

      const testBed = await createTestModule(disabledConfig);
      const testService = testBed.inject(ConfigService);

      expect(testService.showDocumentDeliveryFulfillment()).toBeFalse();
    });
  });

  describe('showLinkResolverLink', () => {
    it('should return true when showLinkResolverLink is true', () => {
      expect(service.showLinkResolverLink()).toBeTrue();
    });

    it('should return false when showLinkResolverLink is false', async () => {
      const disabledConfig = {
        ...MOCK_MODULE_PARAMETERS,
        showLinkResolverLink: false,
      };

      const testBed = await createTestModule(disabledConfig);
      const testService = testBed.inject(ConfigService);

      expect(testService.showLinkResolverLink()).toBeFalse();
    });
  });

  describe('showLinkResolverLinkOnArticles', () => {
    it('should fall back to legacy showLinkResolverLink (true) when not present', () => {
      // MOCK_MODULE_PARAMETERS sets showLinkResolverLink: true and does not set the new element
      expect(service.showLinkResolverLinkOnArticles()).toBeTrue();
    });

    it('should fall back to legacy showLinkResolverLink (false) when not present', async () => {
      const config = {
        ...MOCK_MODULE_PARAMETERS,
        showLinkResolverLink: false,
      };

      const testBed = await createTestModule(config);
      const testService = testBed.inject(ConfigService);

      expect(testService.showLinkResolverLinkOnArticles()).toBeFalse();
    });

    it('should take priority over legacy element when present and true', async () => {
      const config = {
        ...MOCK_MODULE_PARAMETERS,
        showLinkResolverLink: false,
        showLinkResolverLinkOnArticles: true,
      };

      const testBed = await createTestModule(config);
      const testService = testBed.inject(ConfigService);

      expect(testService.showLinkResolverLinkOnArticles()).toBeTrue();
    });

    it('should take priority over legacy element when present and false', async () => {
      const config = {
        ...MOCK_MODULE_PARAMETERS,
        showLinkResolverLink: true,
        showLinkResolverLinkOnArticles: false,
      };

      const testBed = await createTestModule(config);
      const testService = testBed.inject(ConfigService);

      expect(testService.showLinkResolverLinkOnArticles()).toBeFalse();
    });

    it('should support string "true"/"false" values', async () => {
      const config = {
        ...MOCK_MODULE_PARAMETERS,
        showLinkResolverLink: 'true',
        showLinkResolverLinkOnArticles: 'false',
      };

      const testBed = await createTestModule(config);
      const testService = testBed.inject(ConfigService);

      expect(testService.showLinkResolverLinkOnArticles()).toBeFalse();
    });
  });

  describe('showLinkResolverLinkOnJournals', () => {
    it('should fall back to legacy showLinkResolverLink (true) when not present', () => {
      expect(service.showLinkResolverLinkOnJournals()).toBeTrue();
    });

    it('should fall back to legacy showLinkResolverLink (false) when not present', async () => {
      const config = {
        ...MOCK_MODULE_PARAMETERS,
        showLinkResolverLink: false,
      };

      const testBed = await createTestModule(config);
      const testService = testBed.inject(ConfigService);

      expect(testService.showLinkResolverLinkOnJournals()).toBeFalse();
    });

    it('should take priority over legacy element when present and true', async () => {
      const config = {
        ...MOCK_MODULE_PARAMETERS,
        showLinkResolverLink: false,
        showLinkResolverLinkOnJournals: true,
      };

      const testBed = await createTestModule(config);
      const testService = testBed.inject(ConfigService);

      expect(testService.showLinkResolverLinkOnJournals()).toBeTrue();
    });

    it('should take priority over legacy element when present and false', async () => {
      const config = {
        ...MOCK_MODULE_PARAMETERS,
        showLinkResolverLink: true,
        showLinkResolverLinkOnJournals: false,
      };

      const testBed = await createTestModule(config);
      const testService = testBed.inject(ConfigService);

      expect(testService.showLinkResolverLinkOnJournals()).toBeFalse();
    });

    it('should be independent from the article-specific element', async () => {
      const config = {
        ...MOCK_MODULE_PARAMETERS,
        showLinkResolverLink: false,
        showLinkResolverLinkOnArticles: false,
        showLinkResolverLinkOnJournals: true,
      };

      const testBed = await createTestModule(config);
      const testService = testBed.inject(ConfigService);

      expect(testService.showLinkResolverLinkOnArticles()).toBeFalse();
      expect(testService.showLinkResolverLinkOnJournals()).toBeTrue();
    });
  });

  describe('getApiUrl', () => {
    it('should return the correct API URL', () => {
      expect(service.getApiUrl()).toBe('https://public-api.thirdiron.com/public/v1/libraries/222');
    });
  });

  describe('apiEnvironment', () => {
    const PRODUCTION_URL = 'https://public-api.thirdiron.com/public/v1/libraries/222';
    const STAGING_URL = 'https://staging-public-api.thirdiron.com/public/v1/libraries/222';
    let warnSpy: jasmine.Spy;

    beforeEach(() => {
      warnSpy = spyOn(console, 'warn');
    });

    const createService = async (apiEnvironment: unknown) => {
      const testBed = await createTestModule({ ...MOCK_MODULE_PARAMETERS, apiEnvironment });
      return testBed.inject(ConfigService);
    };

    it('should use production without a warning when apiEnvironment is missing', () => {
      expect(service.getApiEnvironment()).toBe('production');
      expect(service.getApiUrl()).toBe(PRODUCTION_URL);
      expect(warnSpy).not.toHaveBeenCalled();
    });

    it('should use production without a warning when apiEnvironment is "production"', async () => {
      const testService = await createService('production');

      expect(testService.getApiUrl()).toBe(PRODUCTION_URL);
      expect(warnSpy).not.toHaveBeenCalled();
    });

    it('should use staging when apiEnvironment is "staging"', async () => {
      const testService = await createService('staging');

      expect(testService.getApiEnvironment()).toBe('staging');
      expect(testService.getApiUrl()).toBe(STAGING_URL);
    });

    it('should ignore case and surrounding spaces', async () => {
      const testService = await createService(' Staging ');

      expect(testService.getApiUrl()).toBe(STAGING_URL);
    });

    it('should use staging for every campus', async () => {
      const testService = await createService('staging');
      const campus: CampusConfig = {
        index: 2,
        libraryId: '1939',
        apiKey: 'campus-2-key',
        labelPrefix: 'MIYMTO:',
      };

      expect(testService.getApiUrl(campus)).toBe(
        'https://staging-public-api.thirdiron.com/public/v1/libraries/1939'
      );
    });

    it('should warn once per service instance when using staging', async () => {
      const testService = await createService('staging');

      testService.getApiUrl();
      testService.getApiUrl();

      expect(warnSpy).toHaveBeenCalledOnceWith(jasmine.stringMatching(/STAGING Third Iron API/));
    });

    for (const value of ['stage', 'https://staging-public-api.thirdiron.com', true]) {
      it(`should fall back to production with a warning when apiEnvironment is ${JSON.stringify(value)}`, async () => {
        const testService = await createService(value);

        expect(testService.getApiUrl()).toBe(PRODUCTION_URL);
        expect(warnSpy).toHaveBeenCalledOnceWith(jasmine.stringMatching(/Ignoring apiEnvironment/));
      });
    }
  });

  describe('getApiKey', () => {
    it('should return the correct API key', () => {
      expect(service.getApiKey()).toBe('a9c7fb8f-9758-4ff9-9dc9-fcb4cbf32724');
    });
  });

  describe('getApiUrl / getApiKey with a campus', () => {
    const campus: CampusConfig = {
      index: 2,
      libraryId: '1939',
      apiKey: 'campus-2-key',
      labelPrefix: 'MIYMTO:',
    };

    it('should build the API URL from the campus library ID', () => {
      expect(service.getApiUrl(campus)).toBe(
        'https://public-api.thirdiron.com/public/v1/libraries/1939'
      );
    });

    it('should return the campus API key', () => {
      expect(service.getApiKey(campus)).toBe('campus-2-key');
    });
  });

  describe('campuses', () => {
    const CAMPUS_1 = { libraryId: '222', apiKey: 'key-one', campusLabelPrefix: 'NTK:' };
    const CAMPUS_2 = {
      campus2LibraryId: '1939',
      campus2ApiKey: 'key-two',
      campus2LabelPrefix: 'VSCHT:',
    };
    const CAMPUS_3 = {
      campus3LibraryId: '3540',
      campus3ApiKey: 'key-three',
      campus3LabelPrefix: 'UOCHB:',
    };
    const SECRET_VALUES = ['key-one', 'key-two', 'key-three', 'key-four'];

    let warnSpy: jasmine.Spy;

    const createService = async (config: any) => {
      const testBed = await createTestModule({ ...MOCK_MODULE_PARAMETERS, ...config });
      return testBed.inject(ConfigService);
    };

    const warnings = (): string[] => warnSpy.calls.allArgs().map(args => String(args[0]));

    beforeEach(() => {
      warnSpy = spyOn(console, 'warn');
    });

    afterEach(() => {
      // Config warnings must name keys only, never values.
      for (const warning of warnings()) {
        for (const secret of SECRET_VALUES) {
          expect(warning).not.toContain(secret);
        }
      }
    });

    describe('single-campus mode', () => {
      it('should return campus 1 from libraryId / apiKey with no prefix', () => {
        expect(service.getCampuses()).toEqual([
          {
            index: 1,
            libraryId: '222',
            apiKey: 'a9c7fb8f-9758-4ff9-9dc9-fcb4cbf32724',
            labelPrefix: '',
          },
        ]);
        expect(service.isMultiCampus()).toBeFalse();
        expect(warnSpy).not.toHaveBeenCalled();
      });

      it('should ignore campusLabelPrefix when only one campus is configured', async () => {
        const testService = await createService(CAMPUS_1);

        expect(testService.isMultiCampus()).toBeFalse();
        expect(testService.getCampuses()[0].labelPrefix).toBe('');
        expect(warnSpy).not.toHaveBeenCalled();
      });

      it('should accept a numeric libraryId', async () => {
        const testService = await createService({ libraryId: 222 });

        expect(testService.getCampuses()[0].libraryId).toBe('222');
      });
    });

    describe('multi-campus mode', () => {
      it('should return two fully configured campuses in order', async () => {
        const testService = await createService({ ...CAMPUS_1, ...CAMPUS_2 });

        expect(testService.isMultiCampus()).toBeTrue();
        expect(testService.getCampuses()).toEqual([
          { index: 1, libraryId: '222', apiKey: 'key-one', labelPrefix: 'NTK:' },
          { index: 2, libraryId: '1939', apiKey: 'key-two', labelPrefix: 'VSCHT:' },
        ]);
        expect(warnSpy).not.toHaveBeenCalled();
      });

      it('should return three fully configured campuses in order', async () => {
        const testService = await createService({ ...CAMPUS_1, ...CAMPUS_2, ...CAMPUS_3 });

        expect(testService.isMultiCampus()).toBeTrue();
        expect(testService.getCampuses().map(campus => campus.index)).toEqual([1, 2, 3]);
        expect(testService.getCampuses().map(campus => campus.labelPrefix)).toEqual([
          'NTK:',
          'VSCHT:',
          'UOCHB:',
        ]);
      });

      it('should trim prefixes, library IDs and API keys', async () => {
        const testService = await createService({
          ...CAMPUS_1,
          campusLabelPrefix: '  NTK: ',
          campus2LibraryId: ' 1939 ',
          campus2ApiKey: ' key-two ',
          campus2LabelPrefix: 'VSCHT: ',
        });

        expect(testService.getCampuses()).toEqual([
          { index: 1, libraryId: '222', apiKey: 'key-one', labelPrefix: 'NTK:' },
          { index: 2, libraryId: '1939', apiKey: 'key-two', labelPrefix: 'VSCHT:' },
        ]);
      });

      it('should ignore keys for a 4th campus and warn with the key names', async () => {
        const testService = await createService({
          ...CAMPUS_1,
          ...CAMPUS_2,
          ...CAMPUS_3,
          campus4LibraryId: '4444',
          campus4ApiKey: 'key-four',
          campus4LabelPrefix: 'FOUR:',
        });

        expect(testService.getCampuses().map(campus => campus.index)).toEqual([1, 2, 3]);
        expect(warnings().length).toBe(1);
        expect(warnings()[0]).toContain('campus4LibraryId');
        expect(warnings()[0]).toContain('campus4ApiKey');
        expect(warnings()[0]).toContain('campus4LabelPrefix');
        expect(warnings()[0]).toContain('at most 3 campuses');
      });

      it('should skip campus 1 when it has no prefix and two other campuses are complete', async () => {
        const testService = await createService({
          ...CAMPUS_1,
          campusLabelPrefix: undefined,
          ...CAMPUS_2,
          ...CAMPUS_3,
        });

        expect(testService.isMultiCampus()).toBeTrue();
        expect(testService.getCampuses().map(campus => campus.index)).toEqual([2, 3]);
        expect(warnings().length).toBe(1);
        expect(warnings()[0]).toContain('Skipping campus 1');
        expect(warnings()[0]).toContain('campusLabelPrefix');
      });

      it('should skip a partly configured campus 2 and keep campus 3', async () => {
        const testService = await createService({
          ...CAMPUS_1,
          ...CAMPUS_2,
          campus2LabelPrefix: '',
          ...CAMPUS_3,
        });

        expect(testService.isMultiCampus()).toBeTrue();
        expect(testService.getCampuses().map(campus => campus.index)).toEqual([1, 3]);
        expect(warnings().length).toBe(1);
        expect(warnings()[0]).toContain('Skipping campus 2');
        expect(warnings()[0]).toContain('campus2LabelPrefix');
      });

      it('should treat whitespace-only values as missing', async () => {
        const testService = await createService({
          ...CAMPUS_1,
          ...CAMPUS_2,
          campus2ApiKey: '   ',
          ...CAMPUS_3,
        });

        expect(testService.getCampuses().map(campus => campus.index)).toEqual([1, 3]);
        expect(warnings()[0]).toContain('campus2ApiKey');
      });
    });

    describe('falling back to single-campus mode', () => {
      it('should ignore campus 3 when campus 2 has no keys at all (a gap)', async () => {
        const testService = await createService({ ...CAMPUS_1, ...CAMPUS_3 });

        expect(testService.isMultiCampus()).toBeFalse();
        expect(testService.getCampuses()).toEqual([
          { index: 1, libraryId: '222', apiKey: 'key-one', labelPrefix: '' },
        ]);
        expect(warnings().length).toBe(1);
        expect(warnings()[0]).toContain('Ignoring campus 3');
        expect(warnings()[0]).toContain('campus3LibraryId');
        expect(warnings()[0]).toContain('campus 2 has no keys');
      });

      it('should fall back when a partly configured campus 2 leaves only campus 1', async () => {
        const testService = await createService({
          ...CAMPUS_1,
          ...CAMPUS_2,
          campus2LabelPrefix: undefined,
        });

        expect(testService.isMultiCampus()).toBeFalse();
        expect(testService.getCampuses()).toEqual([
          { index: 1, libraryId: '222', apiKey: 'key-one', labelPrefix: '' },
        ]);
        expect(warnings().length).toBe(2);
        expect(warnings()[0]).toContain('Skipping campus 2');
        expect(warnings()[1]).toContain('Using single-campus mode');
      });

      it('should fall back to an unprefixed campus 1 when campus 1 has no prefix and only campus 2 is complete', async () => {
        const testService = await createService({
          ...CAMPUS_1,
          campusLabelPrefix: undefined,
          ...CAMPUS_2,
        });

        expect(testService.isMultiCampus()).toBeFalse();
        expect(testService.getCampuses()).toEqual([
          { index: 1, libraryId: '222', apiKey: 'key-one', labelPrefix: '' },
        ]);
        expect(warnings().length).toBe(1);
        expect(warnings()[0]).toContain('Using single-campus mode');
      });
    });

    it('should log config warnings only once per service instance', async () => {
      const testService = await createService({ ...CAMPUS_1, ...CAMPUS_3 });

      testService.getCampuses();
      testService.isMultiCampus();
      testService.getCampuses();

      expect(warnSpy).toHaveBeenCalledTimes(1);
    });

    it('should not change getApiUrl() / getApiKey() with no campus argument', async () => {
      const testService = await createService({ ...CAMPUS_1, ...CAMPUS_2 });

      expect(testService.getApiUrl()).toBe(
        'https://public-api.thirdiron.com/public/v1/libraries/222'
      );
      expect(testService.getApiKey()).toBe('key-one');
    });

    it('should trim the top-level library ID and API key with no campus, matching campus 1', async () => {
      const testService = await createService({ libraryId: ' 222 ', apiKey: ' key-one ' });
      const [campus1] = testService.getCampuses();

      expect(testService.getLibraryId()).toBe('222');
      expect(testService.getApiKey()).toBe('key-one');
      expect(testService.getLibraryId()).toBe(testService.getLibraryId(campus1));
      expect(testService.getApiKey()).toBe(testService.getApiKey(campus1));
    });
  });

  describe('getEmailAddressKey', () => {
    it('should return the correct email address key', () => {
      expect(service.getEmailAddressKey()).toBe('info@thirdiron.com');
    });
  });

  describe('getViewOption', () => {
    it('should return StackPlusBrowzine when viewOption is set to stack-plus-browzine', async () => {
      const configWithStackPlusBrowzine = {
        ...MOCK_MODULE_PARAMETERS,
        viewOption: 'stack-plus-browzine',
      };

      const testBed = await createTestModule(configWithStackPlusBrowzine);
      const testService = testBed.inject(ConfigService);

      expect(testService.getViewOption()).toBe('stack-plus-browzine');
    });

    it('should return SingleStack when viewOption is set to single-stack', async () => {
      const configWithSingleStack = {
        ...MOCK_MODULE_PARAMETERS,
        viewOption: 'single-stack',
      };

      const testBed = await createTestModule(configWithSingleStack);
      const testService = testBed.inject(ConfigService);

      expect(testService.getViewOption()).toBe('single-stack');
    });

    it('should return NoStack when viewOption is set to no-stack', async () => {
      const configWithNoStack = {
        ...MOCK_MODULE_PARAMETERS,
        viewOption: 'no-stack',
      };

      const testBed = await createTestModule(configWithNoStack);
      const testService = testBed.inject(ConfigService);

      expect(testService.getViewOption()).toBe('no-stack');
    });

    it('should return StackPlusBrowzine as default when viewOption is missing', async () => {
      const configWithoutViewOption = {
        ...MOCK_MODULE_PARAMETERS,
      };
      // Use type assertion to allow deletion
      delete (configWithoutViewOption as any).viewOption;

      const testBed = await createTestModule(configWithoutViewOption);
      const testService = testBed.inject(ConfigService);

      expect(testService.getViewOption()).toBe('stack-plus-browzine');
    });

    it('should return StackPlusBrowzine when viewOption is null', async () => {
      const configWithNullViewOption = {
        ...MOCK_MODULE_PARAMETERS,
        viewOption: null,
      };

      const testBed = await createTestModule(configWithNullViewOption);
      const testService = testBed.inject(ConfigService);

      expect(testService.getViewOption()).toBe('stack-plus-browzine');
    });

    it('should return StackPlusBrowzine when viewOption is undefined', async () => {
      const configWithUndefinedViewOption = {
        ...MOCK_MODULE_PARAMETERS,
        viewOption: undefined,
      };

      const testBed = await createTestModule(configWithUndefinedViewOption);
      const testService = testBed.inject(ConfigService);

      expect(testService.getViewOption()).toBe('stack-plus-browzine');
    });

    it('should return StackPlusBrowzine when viewOption is an invalid value', async () => {
      const configWithInvalidViewOption = {
        ...MOCK_MODULE_PARAMETERS,
        viewOption: 'invalid-view-option',
      };

      const testBed = await createTestModule(configWithInvalidViewOption);
      const testService = testBed.inject(ConfigService);

      expect(testService.getViewOption()).toBe('stack-plus-browzine');
    });

    it('should return StackPlusBrowzine when viewOption is empty string', async () => {
      const configWithEmptyViewOption = {
        ...MOCK_MODULE_PARAMETERS,
        viewOption: '',
      };

      const testBed = await createTestModule(configWithEmptyViewOption);
      const testService = testBed.inject(ConfigService);

      expect(testService.getViewOption()).toBe('stack-plus-browzine');
    });

    it('should return StackPlusBrowzine when viewOption is a number', async () => {
      const configWithNumberViewOption = {
        ...MOCK_MODULE_PARAMETERS,
        viewOption: 123,
      };

      const testBed = await createTestModule(configWithNumberViewOption);
      const testService = testBed.inject(ConfigService);

      expect(testService.getViewOption()).toBe('stack-plus-browzine');
    });

    it('should return StackPlusBrowzine when viewOption is an object', async () => {
      const configWithObjectViewOption = {
        ...MOCK_MODULE_PARAMETERS,
        viewOption: { someProperty: 'value' },
      };

      const testBed = await createTestModule(configWithObjectViewOption);
      const testService = testBed.inject(ConfigService);

      expect(testService.getViewOption()).toBe('stack-plus-browzine');
    });
  });

  describe('getBooleanParam error handling', () => {
    it('should return false when parameter is missing', async () => {
      const configWithoutParam = {
        ...MOCK_MODULE_PARAMETERS,
      };
      // Use type assertion to allow deletion
      delete (configWithoutParam as any).articlePDFDownloadLinkEnabled;

      const testBed = await createTestModule(configWithoutParam);
      const testService = testBed.inject(ConfigService);

      expect(testService.showDirectToPDFLink()).toBeFalse();
    });

    it('should return false when parameter is invalid JSON', async () => {
      const configWithInvalidParam = {
        ...MOCK_MODULE_PARAMETERS,
        articlePDFDownloadLinkEnabled: 'invalid-json',
      };

      const testBed = await createTestModule(configWithInvalidParam);
      const testService = testBed.inject(ConfigService);

      expect(testService.showDirectToPDFLink()).toBeFalse();
    });

    it('should return false when parameter is null', async () => {
      const configWithNullParam = {
        ...MOCK_MODULE_PARAMETERS,
        articlePDFDownloadLinkEnabled: null,
      };

      const testBed = await createTestModule(configWithNullParam);
      const testService = testBed.inject(ConfigService);

      expect(testService.showDirectToPDFLink()).toBeFalse();
    });
  });
});
