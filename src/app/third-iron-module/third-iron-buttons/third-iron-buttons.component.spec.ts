import { TestBed, fakeAsync, tick } from '@angular/core/testing';
import { BehaviorSubject, Observable, Subject, of } from 'rxjs';
import { map } from 'rxjs/operators';
import { Store } from '@ngrx/store';
import { Component, Input } from '@angular/core';
import { AsyncPipe } from '@angular/common';
import { By } from '@angular/platform-browser';

import { ThirdIronButtonsComponent } from './third-iron-buttons.component';
import { SearchEntityService } from '../../services/search-entity.service';
import { ConfigService } from '../../services/config.service';
import { MOCK_MODULE_PARAMETERS } from '../../services/config.service.spec';
import { ButtonInfoService } from '../../services/button-info.service';
import { ViewOptionType } from 'src/app/shared/view-option.enum';
import { TranslateService } from '@ngx-translate/core';
import { EntityType } from 'src/app/shared/entity-type.enum';
import { ButtonType } from 'src/app/shared/button-type.enum';
import { DebugLogService } from 'src/app/services/debug-log.service';
import { PrimoAvailabilityDomController } from 'src/app/shared/primo-availability-dom';
import { CampusConfig, CampusDisplayInfo, CampusRow } from 'src/app/types/campusConfig.types';

// Campus 1 of a single-campus view (the MOCK_MODULE_PARAMETERS library), which has no label prefix.
const SINGLE_CAMPUS: CampusConfig = {
  index: 1,
  libraryId: MOCK_MODULE_PARAMETERS.libraryId,
  apiKey: MOCK_MODULE_PARAMETERS.apiKey,
  labelPrefix: '',
};

// Wraps a single-campus waterfall result in the shape ButtonInfoService.getCampusDisplayInfo emits.
const singleCampusResults = (displayInfo$: Observable<any>) =>
  displayInfo$.pipe(map(displayInfo => [{ campus: SINGLE_CAMPUS, displayInfo }]));

// The component injects PrimoAvailabilityDomController (component-scoped provider). Its real DOM
// behavior is unit-tested directly in primo-availability-dom.spec.ts, so here we swap in a spy
// object via DI and just assert that the component calls it at the right times. Because the
// controller is provided at the component level, tests override it with TestBed.overrideProvider.
type AvailabilityDomFake = jasmine.SpyObj<PrimoAvailabilityDomController>;
const createAvailabilityDomFake = (): AvailabilityDomFake =>
  jasmine.createSpyObj<PrimoAvailabilityDomController>('PrimoAvailabilityDomController', {
    hideAvailability: 1,
    restoreAvailability: 1,
    hideWrapper: true,
    restoreWrapper: true,
    isObserving: false,
    observeAvailability: undefined,
    disconnect: undefined,
    describeNativeButtons: { count: 0, labels: [] },
  });

@Component({
  selector: 'stacked-dropdown',
  standalone: true,
  template: '',
})
class StackedDropdownStubComponent {
  @Input() links: any[] = [];
  @Input() labelPrefix = '';
}

@Component({
  selector: 'main-button',
  standalone: true,
  template: '',
})
class MainButtonStubComponent {
  @Input() url = '';
  @Input() buttonType: any;
  @Input() labelPrefix = '';
}

@Component({
  selector: 'article-link-button',
  standalone: true,
  template: '',
})
class ArticleLinkButtonStubComponent {
  @Input() url = '';
  @Input() labelPrefix = '';
}

@Component({
  selector: 'custom-browzine-button',
  standalone: true,
  template: '',
})
class BrowzineButtonStubComponent {
  @Input() entityType: any;
  @Input() url = '';
  @Input() labelPrefix = '';
}

describe('ThirdIronButtonsComponent', () => {
  // Minimal mock Store supporting select(projectionFn)
  let state$: BehaviorSubject<any>;
  const mockStore = {
    select: (projection: (state: any) => any) => state$.asObservable().pipe(map(projection)),
  } as unknown as Store<any>;

  beforeEach(async () => {
    state$ = new BehaviorSubject<any>({});

    await TestBed.configureTestingModule({
      imports: [ThirdIronButtonsComponent],
      providers: [
        ConfigService,
        { provide: Store, useValue: mockStore },
        { provide: 'MODULE_PARAMETERS', useValue: MOCK_MODULE_PARAMETERS },
        // Minimal stubs to satisfy DI; we don't execute enhance in this basic test
        { provide: SearchEntityService, useValue: { shouldEnhanceButtons: () => false } },
        {
          provide: TranslateService,
          useValue: {
            stream: (key: string) => of(key),
          },
        },
        {
          provide: ButtonInfoService,
          useValue: {
            getCampusDisplayInfo: () => new BehaviorSubject([]).asObservable(),
            buildCombinedLinks: () => [],
            buildPrimoLinks: () => [],
          },
        },
      ],
    })
      .overrideProvider(PrimoAvailabilityDomController, { useValue: createAvailabilityDomFake() })
      .compileComponents();
  });

  it('should create component successfully', () => {
    const fixture = TestBed.createComponent(ThirdIronButtonsComponent);
    const component = fixture.componentInstance;
    expect(component).toBeTruthy();
  });

  describe('template rendering permutations', () => {
    beforeEach(async () => {
      // These tests focus on ThirdIronButtonsComponent's template branching / ordering.
      // We stub child components to keep tests focused on template branching / ordering.
      state$ = new BehaviorSubject<any>({});

      await TestBed.resetTestingModule()
        .configureTestingModule({
          imports: [ThirdIronButtonsComponent],
          providers: [
            ConfigService,
            { provide: Store, useValue: mockStore },
            { provide: 'MODULE_PARAMETERS', useValue: MOCK_MODULE_PARAMETERS },
            {
              provide: SearchEntityService,
              useValue: {
                shouldEnhanceButtons: () => false,
              },
            },
            { provide: ButtonInfoService, useValue: {} },
            {
              provide: DebugLogService,
              useValue: { debug: () => {}, safeSearchEntityMeta: () => ({}) },
            },
            { provide: TranslateService, useValue: { stream: (key: string) => of(key) } },
          ],
        })
        .overrideComponent(ThirdIronButtonsComponent, {
          // Replace standalone imports to avoid instantiating child components.
          set: {
            imports: [
              AsyncPipe,
              StackedDropdownStubComponent,
              MainButtonStubComponent,
              ArticleLinkButtonStubComponent,
              BrowzineButtonStubComponent,
            ],
          },
        })
        .overrideProvider(PrimoAvailabilityDomController, { useValue: createAvailabilityDomFake() })
        .compileComponents();
    });

    const baseDisplayInfo = {
      entityType: EntityType.Article,
      mainButtonType: ButtonType.ArticleLink,
      mainUrl: 'https://example.com/article',
      showSecondaryButton: false,
      secondaryUrl: '',
      showBrowzineButton: false,
      browzineUrl: '',
    };

    // Renders the given campus rows directly. With no `rows`, renders one single-campus row from
    // `displayInfo` and `links` (the row's stacked-dropdown links: TI + Primo links in stack views,
    // Primo links only in NoStack).
    const setupRender = async (opts?: {
      viewOption?: ViewOptionType;
      links?: any[];
      rows?: CampusRow[];
      hasThirdIronSourceItems?: boolean;
      displayInfo?: any;
      viewModel?: any;
    }) => {
      const fixture = TestBed.createComponent(ThirdIronButtonsComponent);
      const component = fixture.componentInstance;

      // viewOption is read once at construction from MODULE_PARAMETERS; override for template tests.
      component.viewOption = opts?.viewOption ?? ViewOptionType.NoStack;
      component.campusRows = opts?.rows ?? [
        {
          campus: SINGLE_CAMPUS,
          displayInfo: opts?.displayInfo ?? baseDisplayInfo,
          labelPrefix: '',
          links: opts?.links ?? [],
        },
      ];
      component.hasThirdIronSourceItems = opts?.hasThirdIronSourceItems ?? true;
      // The template only renders our buttons in the 'enhanced' phase. These tests exercise the
      // rendered markup directly, so force the phase here (the real phase transitions are covered
      // separately in the anti-flash loading-state tests).
      component.buttonsPhase = 'enhanced';

      // First pass runs the component's ngOnInit (no host record, so the enhance pipeline stays idle).
      // We then replace the view model stream with our test value (we're testing template branching,
      // not ngOnInit).
      fixture.detectChanges();

      component.viewModel$ = of(opts?.viewModel ?? {});

      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();

      return { fixture, component, el: fixture.nativeElement as HTMLElement };
    };

    // This is simulating the case where no links were found from the Third Iron API or the Add-On config is such that no buttons
    // for the found links should be shown. Here we test that if there are no Third Iron related links (hasThirdIronSourceItems === false),
    // then the add-on component renders nothing (original primo content is kept).
    it('renders nothing when hasThirdIronSourceItems is false (even if streams emit)', async () => {
      const { el } = await setupRender({
        hasThirdIronSourceItems: false,
        // Use realistic StackLink shapes (even though the template should render nothing in this case).
        links: [
          {
            source: 'thirdIron',
            entityType: EntityType.Article,
            mainButtonType: ButtonType.ArticleLink,
            url: 'https://example.com',
            ariaLabel: '',
            label: '',
          },
          {
            entityType: 'primoAvailability',
            url: '',
            action: () => {},
            ariaLabel: '',
            source: 'primoAvailability',
            label: 'Other online options',
          },
        ],
        displayInfo: {
          ...baseDisplayInfo,
          showBrowzineButton: true,
          browzineUrl: 'https://example.com/browzine',
        },
        viewModel: { consolidatedCoverage: '1999-2000' },
      });

      expect(el.querySelector('.ti-stack-options-container')).toBeNull();
      expect(el.querySelector('.ti-no-stack-container')).toBeNull();
      expect(el.querySelector('.ti-consolidated-coverage')).toBeNull();
    });

    describe('skips enhancement when shouldEnhanceButtons is false (article has ISSN but no DOI)', () => {
      const makeArticleIssnNoDoi = () => ({
        pnx: {
          control: { recordid: ['rec-article-issn-no-doi'] },
          display: { type: ['article'] },
          addata: { issn: ['1234-5678'] },
        },
      });

      const setupSkipEnhancement = async () => {
        const getCampusDisplayInfoSpy = jasmine
          .createSpy('getCampusDisplayInfo')
          .and.returnValue(singleCampusResults(of(baseDisplayInfo)));

        await TestBed.resetTestingModule()
          .configureTestingModule({
            imports: [ThirdIronButtonsComponent],
            providers: [
              ConfigService,
              { provide: Store, useValue: mockStore },
              { provide: 'MODULE_PARAMETERS', useValue: MOCK_MODULE_PARAMETERS },
              // Use the real implementation so the record shape (article + ISSN + no DOI)
              // drives shouldEnhanceButtons() === false.
              SearchEntityService,
              {
                provide: ButtonInfoService,
                useValue: {
                  getCampusDisplayInfo: getCampusDisplayInfoSpy,
                  buildCombinedLinks: () => [],
                  buildPrimoLinks: () => [],
                },
              },
              {
                provide: DebugLogService,
                useValue: { debug: () => {}, safeSearchEntityMeta: () => ({}) },
              },
              { provide: TranslateService, useValue: { stream: (key: string) => of(key) } },
            ],
          })
          .overrideComponent(ThirdIronButtonsComponent, {
            set: {
              imports: [
                AsyncPipe,
                StackedDropdownStubComponent,
                MainButtonStubComponent,
                ArticleLinkButtonStubComponent,
                BrowzineButtonStubComponent,
              ],
            },
          })
          .overrideProvider(PrimoAvailabilityDomController, {
            useValue: createAvailabilityDomFake(),
          })
          .compileComponents();

        const fixture = TestBed.createComponent(ThirdIronButtonsComponent);
        const component = fixture.componentInstance;

        component.hostComponent = {
          searchResult: makeArticleIssnNoDoi(),
          viewModel$: of({}),
        };

        fixture.detectChanges(); // runs ngOnInit
        // Subscribe as another consumer would; ngOnInit already drives the pipeline.
        const sub = component.enhancement$?.subscribe();
        await fixture.whenStable();
        fixture.detectChanges();

        return {
          fixture,
          component,
          el: fixture.nativeElement as HTMLElement,
          getCampusDisplayInfoSpy,
          sub,
        };
      };

      it('does not call ButtonInfoService.getCampusDisplayInfo', async () => {
        const { getCampusDisplayInfoSpy, sub } = await setupSkipEnhancement();

        expect(getCampusDisplayInfoSpy).not.toHaveBeenCalled();
        sub?.unsubscribe();
      });

      it('renders nothing and does not remove original Primo online availability element', async () => {
        const { component, el, sub } = await setupSkipEnhancement();

        expect(component.availabilityDom.hideAvailability).not.toHaveBeenCalled();
        expect(el.querySelector('.ti-stack-options-container')).toBeNull();
        expect(el.querySelector('.ti-no-stack-container')).toBeNull();
        sub?.unsubscribe();
      });

      // When we render nothing, the wrapping `<ng-component>` (a direct child of the host's
      // `.responsive-availability-layout` flex container) still counts as a flex item, so the
      // container's `gap: .5rem` rule adds unwanted space to the left of `<nde-online-availability>`.
      // We hide the wrapper to avoid that gap.
      it('hides the wrapping ng-component so the host flex container gap does not apply', async () => {
        const { component, sub } = await setupSkipEnhancement();

        expect(component.availabilityDom.hideWrapper).toHaveBeenCalled();
        sub?.unsubscribe();
      });
    });

    describe('StackPlusBrowzine', () => {
      const baseStackPlusCombinedLinks = [
        {
          source: 'thirdIron',
          entityType: EntityType.Article,
          mainButtonType: ButtonType.ArticleLink,
          url: 'https://example.com/merged',
          ariaLabel: '',
          label: '',
        },
      ];

      const renderStackPlusBrowzine = async (opts?: { links?: any[]; displayInfo?: any }) => {
        const { el } = await setupRender({
          viewOption: ViewOptionType.StackPlusBrowzine,
          links: opts?.links ?? baseStackPlusCombinedLinks,
          displayInfo: opts?.displayInfo ?? baseDisplayInfo,
        });

        const container = el.querySelector('.ti-stack-options-container');
        expect(container).withContext(el.innerHTML).not.toBeNull();
        expect(container?.querySelectorAll('stacked-dropdown').length).toBe(1);

        return { el, container };
      };

      it('renders merged stack dropdown + Browzine button when both are present', async () => {
        const { container } = await renderStackPlusBrowzine({
          // Mirrors buildStackOptions()/buildCombinedLinks() output: TI + (optional) Primo links.
          links: [
            ...baseStackPlusCombinedLinks,
            {
              entityType: 'primoAvailability',
              url: '',
              action: () => {},
              ariaLabel: '',
              source: 'primoAvailability',
              label: 'Other online options',
            },
          ],
          displayInfo: {
            ...baseDisplayInfo,
            showBrowzineButton: true,
            browzineUrl: 'https://example.com/browzine',
          },
        });

        const browzine = container?.querySelector('custom-browzine-button') as HTMLElement | null;
        expect(browzine).not.toBeNull();
        expect(browzine?.classList.contains('ti-browzine-button-with-stack')).toBeTrue();

        // assert that the browzine button is rendered after the stacked dropdown
        const ordered = Array.from(
          container?.querySelectorAll('stacked-dropdown, custom-browzine-button') ?? []
        );
        expect(ordered.map(n => n.tagName.toLowerCase())).toEqual([
          'stacked-dropdown',
          'custom-browzine-button',
        ]);
      });

      it('does not render Browzine button when showBrowzineButton is false (still shows dropdown)', async () => {
        const { container } = await renderStackPlusBrowzine({
          displayInfo: {
            ...baseDisplayInfo,
            showBrowzineButton: false,
            browzineUrl: 'https://example.com/browzine',
          },
        });

        expect(container?.querySelector('custom-browzine-button')).toBeNull();
      });

      it('renders consolidated coverage next to the stack dropdown when present', async () => {
        const { el } = await setupRender({
          viewOption: ViewOptionType.StackPlusBrowzine,
          links: baseStackPlusCombinedLinks,
          displayInfo: {
            ...baseDisplayInfo,
            showBrowzineButton: true,
            browzineUrl: 'https://example.com/browzine',
          },
          viewModel: { consolidatedCoverage: 'Coverage: 2010 - present' },
        });

        const cov = el.querySelector('.ti-stack-options-container .ti-consolidated-coverage');
        expect(cov).withContext(el.innerHTML).not.toBeNull();
        expect(cov?.textContent ?? '').toContain('Coverage: 2010 - present');
      });

      it('BrowZine-only (links empty): still renders consolidated coverage in the fallback buttons container', async () => {
        const { el } = await setupRender({
          viewOption: ViewOptionType.StackPlusBrowzine,
          links: [],
          displayInfo: {
            ...baseDisplayInfo,
            // No main/secondary; only BrowZine should render.
            mainUrl: '',
            mainButtonType: ButtonType.None,
            showSecondaryButton: false,
            secondaryUrl: '',
            showBrowzineButton: true,
            browzineUrl: 'https://example.com/browzine',
          },
          viewModel: { consolidatedCoverage: 'Coverage: 2010 - present' },
        });

        const container = el.querySelector('.ti-no-stack-container');
        expect(container).withContext(el.innerHTML).not.toBeNull();
        expect(container?.querySelector('custom-browzine-button'))
          .withContext(el.innerHTML)
          .not.toBeNull();

        const cov = container?.querySelector('.ti-consolidated-coverage');
        expect(cov).withContext(el.innerHTML).not.toBeNull();
        expect(cov?.textContent ?? '').toContain('Coverage: 2010 - present');
      });
    });

    describe('SingleStack', () => {
      it('renders merged stack dropdown, and never renders the individual Browzine button (BrowZine is rendered as a link inside the stack dropdown)', async () => {
        const { fixture, el } = await setupRender({
          viewOption: ViewOptionType.SingleStack,
          // In SingleStack, any BrowZine entry should be represented as a link inside the single dropdown,
          // rather than rendering a separate <custom-browzine-button>.
          links: [
            // Mirrors the shape produced by ButtonInfoService.buildCombinedLinks() for TI main button.
            {
              source: 'thirdIron',
              entityType: EntityType.Article,
              mainButtonType: ButtonType.ArticleLink,
              url: 'https://example.com/merged',
              ariaLabel: '',
              label: '',
            },
            // Mirrors the shape produced by ButtonInfoService.buildCombinedLinks() for SingleStack BrowZine.
            {
              source: 'thirdIron',
              entityType: EntityType.Article,
              mainButtonType: ButtonType.Browzine,
              url: 'https://example.com/browzine',
            },
          ],
          displayInfo: {
            ...baseDisplayInfo,
            showBrowzineButton: true,
            browzineUrl: 'https://example.com/browzine',
          },
        });

        const container = el.querySelector('.ti-stack-options-container');
        expect(container).withContext(el.innerHTML).not.toBeNull();

        expect(container?.querySelectorAll('stacked-dropdown').length).toBe(1);
        expect(container?.querySelector('custom-browzine-button')).toBeNull(); // individual Browzine button is not rendered

        // Verify the BrowZine entry is passed into the stacked dropdown's [links] input.
        const dropdownDe = fixture.debugElement.query(By.directive(StackedDropdownStubComponent));
        expect(dropdownDe).withContext(el.innerHTML).not.toBeNull();

        const dropdownCmp = dropdownDe.componentInstance as StackedDropdownStubComponent;
        expect(Array.isArray(dropdownCmp.links)).toBeTrue();
        expect(dropdownCmp.links.length).toBe(2);
        expect(dropdownCmp.links.some(l => l?.url === 'https://example.com/browzine')).toBeTrue();
        expect(dropdownCmp.links.some(l => l?.mainButtonType === ButtonType.Browzine)).toBeTrue();
      });

      it('renders consolidated coverage next to the stack dropdown when present', async () => {
        const { el } = await setupRender({
          viewOption: ViewOptionType.SingleStack,
          links: [
            {
              source: 'thirdIron',
              entityType: EntityType.Article,
              mainButtonType: ButtonType.ArticleLink,
              url: 'https://example.com/merged',
              ariaLabel: '',
              label: '',
            },
          ],
          displayInfo: {
            ...baseDisplayInfo,
            showBrowzineButton: false,
            browzineUrl: '',
          },
          viewModel: { consolidatedCoverage: 'Coverage: 2010 - present' },
        });

        const cov = el.querySelector('.ti-stack-options-container .ti-consolidated-coverage');
        expect(cov).withContext(el.innerHTML).not.toBeNull();
        expect(cov?.textContent ?? '').toContain('Coverage: 2010 - present');
      });
    });

    describe('NoStack', () => {
      it('renders main + secondary + Primo dropdown + Browzine, with Primo dropdown before Browzine (ordering regression test)', async () => {
        const { el } = await setupRender({
          viewOption: ViewOptionType.NoStack,
          links: [
            // Mirrors buildPrimoLinks()/buildStackOptions() output: Primo online links are StackLink[].
            {
              entityType: 'HTML',
              url: 'https://example.com/ro',
              ariaLabel: '',
              source: 'quicklink',
              label: 'Read Online',
            },
            {
              entityType: 'PDF',
              url: 'https://example.com/pdf',
              ariaLabel: '',
              source: 'quicklink',
              label: 'Get PDF',
            },
          ],
          displayInfo: {
            ...baseDisplayInfo,
            mainUrl: 'https://example.com/article',
            showSecondaryButton: true,
            secondaryUrl: 'https://example.com/secondary',
            showBrowzineButton: true,
            browzineUrl: 'https://example.com/browzine',
          },
        });

        const container = el.querySelector('.ti-no-stack-container');
        expect(container).withContext(el.innerHTML).not.toBeNull();

        expect(container?.querySelectorAll('main-button').length).toBe(1); // Third Iron main button
        expect(container?.querySelectorAll('article-link-button').length).toBe(1); // Third Iron secondary button
        expect(container?.querySelectorAll('stacked-dropdown').length).toBe(1); // for Primo links
        expect(container?.querySelectorAll('custom-browzine-button').length).toBe(1); // individual Browzine button

        const ordered = Array.from(
          container?.querySelectorAll(
            'main-button, article-link-button, stacked-dropdown, custom-browzine-button'
          ) ?? []
        );

        // assert that the buttons are rendered in the correct order:
        // Third Iron main button, Third Iron secondary button, Primo links, individual Browzine button
        expect(ordered.map(n => n.tagName.toLowerCase())).toEqual([
          'main-button',
          'article-link-button',
          'stacked-dropdown',
          'custom-browzine-button',
        ]);
      });

      it('does not render Primo dropdown when the row has no links', async () => {
        const { el } = await setupRender({
          viewOption: ViewOptionType.NoStack,
          links: [],
          displayInfo: {
            ...baseDisplayInfo,
            showBrowzineButton: true,
            browzineUrl: 'https://example.com/browzine',
          },
        });

        const container = el.querySelector('.ti-no-stack-container');
        expect(container).withContext(el.innerHTML).not.toBeNull();

        expect(container?.querySelector('stacked-dropdown')).toBeNull();
        expect(container?.querySelector('custom-browzine-button')).not.toBeNull();
      });
    });

    it('renders consolidated coverage when present on the viewModel', async () => {
      const { el } = await setupRender({
        viewOption: ViewOptionType.NoStack,
        links: [],
        viewModel: { consolidatedCoverage: 'Coverage: 2010 - present' },
      });

      const cov = el.querySelector('.ti-consolidated-coverage');
      expect(cov).withContext(el.innerHTML).not.toBeNull();
      expect(cov?.textContent ?? '').toContain('Coverage: 2010 - present');
    });
  });

  describe('hasThirdIronAdditions', () => {
    it('returns false for null displayInfo', () => {
      const fixture = TestBed.createComponent(ThirdIronButtonsComponent);
      const component = fixture.componentInstance;

      const hasThirdIronAdd = (component as any).hasThirdIronAdditions.bind(component) as (
        displayInfo: any
      ) => boolean;
      expect(hasThirdIronAdd(null)).toBe(false);
    });

    it('returns false when there are no TI additions (ButtonType.None / empty urls)', () => {
      const fixture = TestBed.createComponent(ThirdIronButtonsComponent);
      const component = fixture.componentInstance;

      const hasThirdIronAdd = (component as any).hasThirdIronAdditions.bind(component) as (
        displayInfo: any
      ) => boolean;

      expect(
        hasThirdIronAdd({
          entityType: EntityType.Unknown,
          mainButtonType: ButtonType.None,
          mainUrl: '',
          showSecondaryButton: false,
          secondaryUrl: '',
          showBrowzineButton: false,
          browzineUrl: '',
        })
      ).toBe(false);
    });

    it('returns true when a TI main button is present', () => {
      const fixture = TestBed.createComponent(ThirdIronButtonsComponent);
      const component = fixture.componentInstance;

      const hasThirdIronAdd = (component as any).hasThirdIronAdditions.bind(component) as (
        displayInfo: any
      ) => boolean;

      expect(
        hasThirdIronAdd({
          entityType: EntityType.Article,
          mainButtonType: ButtonType.ArticleLink,
          mainUrl: 'https://example.com/article',
          showSecondaryButton: false,
          secondaryUrl: '',
          showBrowzineButton: false,
          browzineUrl: '',
        })
      ).toBe(true);
    });

    it('returns true when a TI secondary button is present', () => {
      const fixture = TestBed.createComponent(ThirdIronButtonsComponent);
      const component = fixture.componentInstance;

      const hasThirdIronAdd = (component as any).hasThirdIronAdditions.bind(component) as (
        displayInfo: any
      ) => boolean;

      expect(
        hasThirdIronAdd({
          entityType: EntityType.Article,
          mainButtonType: ButtonType.DirectToPDF,
          mainUrl: 'https://example.com/pdf',
          showSecondaryButton: true,
          secondaryUrl: 'https://example.com/article',
          showBrowzineButton: false,
          browzineUrl: '',
        })
      ).toBe(true);
    });

    it('returns true when Browzine is present (even if no main button)', () => {
      const fixture = TestBed.createComponent(ThirdIronButtonsComponent);
      const component = fixture.componentInstance;

      const hasThirdIronAdd = (component as any).hasThirdIronAdditions.bind(component) as (
        displayInfo: any
      ) => boolean;

      expect(
        hasThirdIronAdd({
          entityType: EntityType.Journal,
          mainButtonType: ButtonType.None,
          mainUrl: '',
          showSecondaryButton: false,
          secondaryUrl: '',
          showBrowzineButton: true,
          browzineUrl: 'https://example.com/browzine',
        })
      ).toBe(true);
    });
  });

  // This describe holds cases where a user navigates through fulldisplay records with the forward/backward buttons.
  // Here we simulate this navigation by swapping the searchResult object on the hostComponent.
  describe('navigation through fulldisplay records', () => {
    const enhancedArticleRecord = {
      pnx: {
        control: { recordid: ['rec-enhanced'] },
        display: { type: ['article'] },
        addata: { doi: ['10.1000/enhanced'] },
      },
    };

    const nonEnhancedArticleRecord = {
      pnx: {
        control: { recordid: ['rec-non-enhanced'] },
        display: { type: ['article'] },
        addata: { issn: ['1234-5678'] },
      },
    };

    const enhancedDisplayInfo = {
      entityType: EntityType.Article,
      mainButtonType: ButtonType.DirectToPDF,
      mainUrl: 'https://example.com/pdf',
      showSecondaryButton: false,
      secondaryUrl: '',
      showBrowzineButton: false,
      browzineUrl: '',
    };

    const setupNavigationFixture = async () => {
      const availabilityDom = createAvailabilityDomFake();
      const viewModel$ = new BehaviorSubject<any>({
        onlineLinks: [],
        directLink: '/fulldisplay?docid=rec-enhanced',
        ariaLabel: '',
      });

      const getCampusDisplayInfoSpy = jasmine
        .createSpy('getCampusDisplayInfo')
        .and.returnValue(singleCampusResults(of(enhancedDisplayInfo)));
      const buildCombinedLinksSpy = jasmine
        .createSpy('buildCombinedLinks')
        .and.returnValue([{ source: 'thirdIron', url: 'https://example.com/pdf' }]);

      await TestBed.resetTestingModule()
        .configureTestingModule({
          imports: [ThirdIronButtonsComponent],
          providers: [
            ConfigService,
            { provide: Store, useValue: mockStore },
            { provide: 'MODULE_PARAMETERS', useValue: MOCK_MODULE_PARAMETERS },
            { provide: TranslateService, useValue: { stream: (key: string) => of(key) } },
            {
              provide: SearchEntityService,
              useValue: {
                shouldEnhanceButtons: (record: any) => !!record?.pnx?.addata?.doi?.[0],
              },
            },
            {
              provide: ButtonInfoService,
              useValue: {
                getCampusDisplayInfo: getCampusDisplayInfoSpy,
                buildCombinedLinks: buildCombinedLinksSpy,
                buildPrimoLinks: () => [],
              },
            },
            {
              provide: DebugLogService,
              useValue: { debug: () => {}, safeSearchEntityMeta: () => ({}) },
            },
          ],
        })
        .overrideComponent(ThirdIronButtonsComponent, {
          set: {
            imports: [
              AsyncPipe,
              StackedDropdownStubComponent,
              MainButtonStubComponent,
              ArticleLinkButtonStubComponent,
              BrowzineButtonStubComponent,
            ],
          },
        })
        .overrideProvider(PrimoAvailabilityDomController, { useValue: availabilityDom })
        .compileComponents();

      const fixture = TestBed.createComponent(ThirdIronButtonsComponent);
      const component = fixture.componentInstance;
      component.viewOption = ViewOptionType.StackPlusBrowzine;

      component.hostComponent = {
        searchResult: enhancedArticleRecord,
        viewModel$: viewModel$.asObservable(),
      };

      return {
        fixture,
        component,
        getCampusDisplayInfoSpy,
        buildCombinedLinksSpy,
        availabilityDom,
      };
    };

    // The scenario here is when stepping through fulldisplay records and moving from a record enhanced by Third Iron to a record that is not enhanced by Third Iron.
    // When moving to a non-enhanced record, we should redraw the original Primo UI (restores Primo availability) and reset the enhancement state.
    it('resets enhancement state and restores Primo availability when transitioning from enhanced -> non-enhanced record', async () => {
      const { fixture, component, getCampusDisplayInfoSpy, availabilityDom } =
        await setupNavigationFixture();
      const removeSpy = availabilityDom.hideAvailability;
      const restoreSpy = availabilityDom.restoreAvailability;
      // Track host-wrapper toggling: when processing an enhanced record, we should restore the wrapper, transitioning
      // to a non-enhanced (empty render) record should then hide it again.
      const hideWrapperSpy = availabilityDom.hideWrapper;
      const restoreWrapperSpy = availabilityDom.restoreWrapper;

      fixture.detectChanges();
      const sub = component.enhancement$?.subscribe();
      await fixture.whenStable();
      fixture.detectChanges();

      expect(removeSpy).toHaveBeenCalled();
      expect(restoreWrapperSpy).toHaveBeenCalled();
      expect(component.hasThirdIronSourceItems).toBeTrue();

      component.hostComponent.searchResult = nonEnhancedArticleRecord;
      component.ngDoCheck();
      await fixture.whenStable();
      fixture.detectChanges();

      expect(getCampusDisplayInfoSpy).toHaveBeenCalled();
      expect(restoreSpy).toHaveBeenCalled();
      expect(hideWrapperSpy).toHaveBeenCalled();
      expect(component.hasThirdIronSourceItems).toBeFalse();
      expect(component.campusRows).toEqual([]);

      sub?.unsubscribe();
    });

    it('enhances and removes Primo availability when navigating from a non-enhanced -> enhanced record', async () => {
      const {
        fixture,
        component,
        getCampusDisplayInfoSpy,
        buildCombinedLinksSpy,
        availabilityDom,
      } = await setupNavigationFixture();
      const removeSpy = availabilityDom.hideAvailability;
      const restoreSpy = availabilityDom.restoreAvailability;
      // Track host-wrapper toggling: non-enhanced render should hide the wrapper,
      // transitioning to an enhanced record should restore it.
      const hideWrapperSpy = availabilityDom.hideWrapper;
      const restoreWrapperSpy = availabilityDom.restoreWrapper;

      component.hostComponent.searchResult = nonEnhancedArticleRecord;

      fixture.detectChanges();
      const sub = component.enhancement$?.subscribe();
      await fixture.whenStable();
      fixture.detectChanges();

      expect(restoreSpy).toHaveBeenCalled(); // first record not enhanced
      expect(hideWrapperSpy).toHaveBeenCalled();
      expect(component.hasThirdIronSourceItems).toBeFalse();

      component.hostComponent.searchResult = enhancedArticleRecord;
      component.ngDoCheck();
      await fixture.whenStable();
      fixture.detectChanges();

      expect(getCampusDisplayInfoSpy).toHaveBeenCalled();
      expect(buildCombinedLinksSpy).toHaveBeenCalled();
      // Primo's host component is passed through so the availability link can hand clicks to it.
      expect(buildCombinedLinksSpy.calls.mostRecent().args[3]).toBe(component.hostComponent);
      expect(removeSpy).toHaveBeenCalled();
      expect(restoreWrapperSpy).toHaveBeenCalled();
      expect(component.hasThirdIronSourceItems).toBeTrue();

      sub?.unsubscribe();
    });
  });

  // Anti-flash loading behavior: we hide the native Primo buttons eagerly (before the LibKey call
  // resolves) and show a loading skeleton, guarded by a skeleton-delay, a min-visible time, and a
  // max-wait fallback. These tests drive the real pipeline with a controllable displayInfo source.
  describe('anti-flash loading state', () => {
    const enhancedArticleRecord = {
      pnx: {
        control: { recordid: ['rec-enhanced'] },
        display: { type: ['article'] },
        addata: { doi: ['10.1000/enhanced'] },
      },
    };

    const enhancedDisplayInfo = {
      entityType: EntityType.Article,
      mainButtonType: ButtonType.DirectToPDF,
      mainUrl: 'https://example.com/pdf',
      showSecondaryButton: false,
      secondaryUrl: '',
      showBrowzineButton: false,
      browzineUrl: '',
    };

    const emptyDisplayInfo = {
      entityType: EntityType.Unknown,
      mainButtonType: ButtonType.None,
      mainUrl: '',
      showSecondaryButton: false,
      secondaryUrl: '',
      showBrowzineButton: false,
      browzineUrl: '',
    };

    let displayInfoSubject: Subject<any>;
    let fixture: ReturnType<typeof TestBed.createComponent<ThirdIronButtonsComponent>>;
    let component: ThirdIronButtonsComponent;
    let availabilityDom: AvailabilityDomFake;
    let removeSpy: jasmine.Spy;
    let restoreSpy: jasmine.Spy;

    beforeEach(async () => {
      displayInfoSubject = new Subject<any>();
      availabilityDom = createAvailabilityDomFake();

      await TestBed.resetTestingModule()
        .configureTestingModule({
          imports: [ThirdIronButtonsComponent],
          providers: [
            ConfigService,
            { provide: Store, useValue: mockStore },
            { provide: 'MODULE_PARAMETERS', useValue: MOCK_MODULE_PARAMETERS },
            { provide: TranslateService, useValue: { stream: (key: string) => of(key) } },
            { provide: SearchEntityService, useValue: { shouldEnhanceButtons: () => true } },
            {
              provide: ButtonInfoService,
              useValue: {
                getCampusDisplayInfo: () => singleCampusResults(displayInfoSubject.asObservable()),
                buildCombinedLinks: () => [],
                buildPrimoLinks: () => [],
              },
            },
            {
              provide: DebugLogService,
              useValue: { debug: () => {}, warn: () => {}, safeSearchEntityMeta: () => ({}) },
            },
          ],
        })
        .overrideComponent(ThirdIronButtonsComponent, {
          set: {
            imports: [
              AsyncPipe,
              StackedDropdownStubComponent,
              MainButtonStubComponent,
              ArticleLinkButtonStubComponent,
              BrowzineButtonStubComponent,
            ],
          },
        })
        .overrideProvider(PrimoAvailabilityDomController, { useValue: availabilityDom })
        .compileComponents();

      fixture = TestBed.createComponent(ThirdIronButtonsComponent);
      component = fixture.componentInstance;
      component.viewOption = ViewOptionType.StackPlusBrowzine;
      removeSpy = availabilityDom.hideAvailability;
      restoreSpy = availabilityDom.restoreAvailability;
      component.hostComponent = {
        searchResult: enhancedArticleRecord,
        viewModel$: of({ onlineLinks: [], directLink: '', ariaLabel: '' }),
      };
    });

    it('eagerly hides native Primo buttons and shows a loading skeleton before the call resolves', fakeAsync(() => {
      fixture.detectChanges(); // ngOnInit subscribes to + drives the pipeline

      // Native buttons hidden immediately; loading phase entered; shimmer not shown yet.
      expect(component.buttonsPhase).toBe('loading');
      expect(removeSpy).toHaveBeenCalled();
      expect(component.showSkeleton).toBeFalse();

      // Shimmer only appears after the skeleton-delay elapses.
      tick(component['SKELETON_DELAY_MS']);
      expect(component.showSkeleton).toBeTrue();

      // Resolving with TI content transitions to 'enhanced' (after the min-visible window).
      displayInfoSubject.next(enhancedDisplayInfo);
      tick(component['SKELETON_MIN_VISIBLE_MS']);

      expect(component.buttonsPhase).toBe('enhanced');
      expect(component.showSkeleton).toBeFalse();

      fixture.destroy();
    }));

    it('does not flash a skeleton for fast responses (resolves before the skeleton delay)', fakeAsync(() => {
      fixture.detectChanges();
      expect(component.buttonsPhase).toBe('loading');

      // Resolve well before the skeleton-delay.
      tick(50);
      displayInfoSubject.next(enhancedDisplayInfo);

      expect(component.showSkeleton).toBeFalse();
      expect(component.buttonsPhase).toBe('enhanced');

      // The skeleton timer must not fire after the fact.
      tick(component['SKELETON_DELAY_MS']);
      expect(component.showSkeleton).toBeFalse();

      fixture.destroy();
    }));

    it('restores native Primo buttons via the max-wait fallback if the call never settles', fakeAsync(() => {
      fixture.detectChanges();
      expect(component.buttonsPhase).toBe('loading');

      tick(component['MAX_WAIT_MS']);

      expect(component.buttonsPhase).toBe('passthrough');
      expect(restoreSpy).toHaveBeenCalled();

      fixture.destroy();
    }));

    it('restores native Primo buttons when the settled result has no Third Iron content', fakeAsync(() => {
      fixture.detectChanges();

      displayInfoSubject.next(emptyDisplayInfo);

      expect(component.hasThirdIronSourceItems).toBeFalse();
      expect(component.buttonsPhase).toBe('passthrough');
      expect(restoreSpy).toHaveBeenCalled();

      fixture.destroy();
    }));
  });

  it('passes translated Primo labels into buildPrimoLinks and updates when translation streams emit', async () => {
    const html$ = new BehaviorSubject('Read Online');
    const pdf$ = new BehaviorSubject('Get PDF');
    const other$ = new BehaviorSubject('Other online options');
    const avail$ = new BehaviorSubject('Available Online');
    const directAria$ = new BehaviorSubject('Open more options');

    const translateMock = {
      stream: (key: string) => {
        switch (key) {
          case 'fulldisplay.HTML':
            return html$.asObservable();
          case 'fulldisplay.PDF':
            return pdf$.asObservable();
          case 'nde.delivery.code.otherOnlineOptions':
            return other$.asObservable();
          case 'delivery.code.fulltext':
            return avail$.asObservable();
          case 'primo.directLink.aria':
            return directAria$.asObservable();
          default:
            return of(key);
        }
      },
    } as Partial<TranslateService>;

    const viewModel$ = new BehaviorSubject<any>({
      onlineLinks: [{ type: 'PDF', url: 'https://example.com/pdf', source: 'primo' }],
      directLink: '/fulldisplay?docid=123',
      ariaLabel: 'primo.directLink.aria',
    });

    const buildPrimoLinksSpy = jasmine.createSpy('buildPrimoLinks').and.returnValue([]);
    const buttonInfoMock = {
      // Ensure TI is considered "present" so the component builds Primo links (for the NoStack replacement UI)
      // and we can validate the translation stream behavior.
      getCampusDisplayInfo: () =>
        singleCampusResults(
          of({
            entityType: EntityType.Article,
            mainButtonType: ButtonType.ArticleLink,
            mainUrl: 'https://example.com/article',
            showSecondaryButton: false,
            secondaryUrl: '',
            showBrowzineButton: false,
            browzineUrl: '',
          })
        ),
      buildCombinedLinks: () => [],
      buildPrimoLinks: buildPrimoLinksSpy,
    };

    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [ThirdIronButtonsComponent],
        providers: [
          ConfigService,
          { provide: Store, useValue: mockStore },
          { provide: 'MODULE_PARAMETERS', useValue: MOCK_MODULE_PARAMETERS },
          { provide: TranslateService, useValue: translateMock },
        ],
      })
      // ThirdIronButtonsComponent declares its own `providers: [SearchEntityService]`, so we must override it
      // to ensure `shouldEnhanceButtons()` is controllable in this test.
      .overrideProvider(SearchEntityService, {
        useValue: {
          shouldEnhanceButtons: () => true,
        },
      })
      .overrideProvider(ButtonInfoService, { useValue: buttonInfoMock })
      .overrideProvider(PrimoAvailabilityDomController, { useValue: createAvailabilityDomFake() })
      .compileComponents();

    const fixture = TestBed.createComponent(ThirdIronButtonsComponent);
    const component = fixture.componentInstance;

    component.hostComponent = {
      searchResult: { pnx: { control: { recordid: ['rec-1'] } } },
      viewModel$: viewModel$.asObservable(),
    };

    fixture.detectChanges(); // runs ngOnInit
    // Subscribe as another consumer would; ngOnInit already drives the pipeline.
    const sub = component.enhancement$?.subscribe();
    await fixture.whenStable();

    expect(buildPrimoLinksSpy).toHaveBeenCalled();
    const firstArgs = buildPrimoLinksSpy.calls.mostRecent().args;
    expect(firstArgs[3]).toBe(component.hostComponent);
    expect(firstArgs[1]).toEqual({
      htmlText: 'Read Online',
      pdfText: 'Get PDF',
      otherOptions: 'Other online options',
      availableOnline: 'Available Online',
      directLinkAriaLabel: 'Open more options',
    });

    // Simulate language change by emitting new translated text
    pdf$.next('PDF (FR)');
    directAria$.next('Open more options (FR)');
    await fixture.whenStable();

    expect(buildPrimoLinksSpy.calls.count()).toBeGreaterThan(1);
    const lastArgs = buildPrimoLinksSpy.calls.mostRecent().args;
    expect(lastArgs[1]).toEqual({
      htmlText: 'Read Online',
      pdfText: 'PDF (FR)',
      otherOptions: 'Other online options',
      availableOnline: 'Available Online',
      directLinkAriaLabel: 'Open more options (FR)',
    });

    sub?.unsubscribe();
  });

  it('passes through literal (not translation key, but actual text) direct-link aria labels unchanged', async () => {
    const buildPrimoLinksSpy = jasmine.createSpy('buildPrimoLinks').and.returnValue([]);
    const buttonInfoMock = {
      getCampusDisplayInfo: () =>
        singleCampusResults(
          of({
            entityType: EntityType.Article,
            mainButtonType: ButtonType.ArticleLink,
            mainUrl: 'https://example.com/article',
            showSecondaryButton: false,
            secondaryUrl: '',
            showBrowzineButton: false,
            browzineUrl: '',
          })
        ),
      buildCombinedLinks: () => [],
      buildPrimoLinks: buildPrimoLinksSpy,
    };

    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [ThirdIronButtonsComponent],
        providers: [
          ConfigService,
          { provide: Store, useValue: mockStore },
          { provide: 'MODULE_PARAMETERS', useValue: MOCK_MODULE_PARAMETERS },
          {
            provide: TranslateService,
            useValue: {
              stream: (key: string) => of(key),
            },
          },
        ],
      })
      .overrideProvider(SearchEntityService, {
        useValue: {
          shouldEnhanceButtons: () => true,
        },
      })
      .overrideProvider(ButtonInfoService, { useValue: buttonInfoMock })
      .overrideProvider(PrimoAvailabilityDomController, { useValue: createAvailabilityDomFake() })
      .compileComponents();

    const fixture = TestBed.createComponent(ThirdIronButtonsComponent);
    const component = fixture.componentInstance;

    component.hostComponent = {
      searchResult: { pnx: { control: { recordid: ['rec-2'] } } },
      viewModel$: of({
        onlineLinks: [{ type: 'PDF', url: 'https://example.com/pdf', source: 'primo' }],
        directLink: '/fulldisplay?docid=456',
        ariaLabel: 'Literal direct link aria label',
      }),
    };

    fixture.detectChanges();
    const sub = component.enhancement$?.subscribe();
    await fixture.whenStable();

    expect(buildPrimoLinksSpy).toHaveBeenCalled();
    const args = buildPrimoLinksSpy.calls.mostRecent().args;
    expect(args[1].directLinkAriaLabel).toBe('Literal direct link aria label');

    sub?.unsubscribe();
  });

  describe('Primo availability label', () => {
    const getAvailableOnlineLabel = async (
      onlineAvailability: string | null,
      translations: Record<string, string>,
      availabilityPlaceholder?: Record<string, string>
    ): Promise<string> => {
      const buildPrimoLinksSpy = jasmine.createSpy('buildPrimoLinks').and.returnValue([]);
      const buttonInfoMock = {
        getCampusDisplayInfo: () =>
          singleCampusResults(
            of({
              entityType: EntityType.Article,
              mainButtonType: ButtonType.ArticleLink,
              mainUrl: 'https://example.com/article',
              showSecondaryButton: false,
              secondaryUrl: '',
              showBrowzineButton: false,
              browzineUrl: '',
            })
          ),
        buildCombinedLinks: () => [],
        buildPrimoLinks: buildPrimoLinksSpy,
      };

      await TestBed.resetTestingModule()
        .configureTestingModule({
          imports: [ThirdIronButtonsComponent],
          providers: [
            ConfigService,
            { provide: Store, useValue: mockStore },
            { provide: 'MODULE_PARAMETERS', useValue: MOCK_MODULE_PARAMETERS },
            {
              provide: TranslateService,
              useValue: {
                stream: (key: string, params?: Record<string, string>) =>
                  of(
                    (translations[key] ?? key).replace(
                      /\{\{(\w+)\}\}/g,
                      (_, name) => params?.[name] ?? ''
                    )
                  ),
              },
            },
          ],
        })
        .overrideProvider(SearchEntityService, {
          useValue: { shouldEnhanceButtons: () => true },
        })
        .overrideProvider(ButtonInfoService, { useValue: buttonInfoMock })
        .overrideProvider(PrimoAvailabilityDomController, { useValue: createAvailabilityDomFake() })
        .compileComponents();

      const fixture = TestBed.createComponent(ThirdIronButtonsComponent);
      const component = fixture.componentInstance;
      component.hostComponent = {
        searchResult: { pnx: { control: { recordid: ['rec-3'] } } },
        onlineAvailability,
        availabilityPlaceholder,
        viewModel$: of({ onlineLinks: [], ariaLabel: '' }),
      };

      fixture.detectChanges();
      const sub = component.enhancement$?.subscribe();
      await fixture.whenStable();
      sub?.unsubscribe();

      return buildPrimoLinksSpy.calls.mostRecent().args[1].availableOnline;
    };

    it("uses Primo's label for the record's online availability status", async () => {
      const label = await getAvailableOnlineLabel('not_restricted', {
        'delivery.code.not_restricted': 'Online Access Available',
        'delivery.code.fulltext': 'Full text available',
      });

      expect(label).toBe('Online Access Available');
    });

    it("uses Primo's not_available label for the 'Not available' status", async () => {
      const label = await getAvailableOnlineLabel('Not available', {
        'delivery.code.not_available': 'Not available',
        'delivery.code.fulltext': 'Full text available',
      });

      expect(label).toBe('Not available');
    });

    it("fills the label's placeholders from the host's availabilityPlaceholder", async () => {
      const label = await getAvailableOnlineLabel(
        'available_in_library',
        { 'delivery.code.available_in_library': 'Available at {{idx_1}}' },
        { idx_0: 'Colorado School of Mines', idx_1: 'Main Library' }
      );

      expect(label).toBe('Available at Main Library');
    });

    it('falls back to the fulltext label when the status has no translation', async () => {
      const label = await getAvailableOnlineLabel('not_restricted', {
        'delivery.code.fulltext': 'Full text available',
      });

      expect(label).toBe('Full text available');
    });

    it('uses the fulltext label when the host has no status', async () => {
      const label = await getAvailableOnlineLabel(null, {
        'delivery.code.fulltext': 'Full text available',
      });

      expect(label).toBe('Full text available');
    });

    it('falls back to the default text when neither key has a translation', async () => {
      const label = await getAvailableOnlineLabel('not_restricted', {});

      expect(label).toBe('Available Online');
    });
  });

  // Multi-campus views run the waterfall once per campus and render one row per campus. These tests
  // drive the real pipeline with a real three-campus ConfigService and a controllable
  // getCampusDisplayInfo stream, with child components stubbed so their inputs can be inspected.
  describe('multi-campus rows', () => {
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

    const tiDisplayInfo = {
      entityType: EntityType.Article,
      mainButtonType: ButtonType.DirectToPDF,
      mainUrl: 'https://example.com/pdf',
      showSecondaryButton: false,
      secondaryUrl: '',
      showBrowzineButton: true,
      browzineUrl: 'https://example.com/browzine',
    };

    const noTiDisplayInfo = {
      entityType: EntityType.Article,
      mainButtonType: ButtonType.None,
      mainUrl: '',
      showSecondaryButton: false,
      secondaryUrl: '',
      showBrowzineButton: false,
      browzineUrl: '',
    };

    let campusResults$: Subject<CampusDisplayInfo[]>;
    let campuses: CampusConfig[];
    let primoHasLinks: boolean;
    let buildCombinedLinksSpy: jasmine.Spy;
    let buildPrimoLinksSpy: jasmine.Spy;
    let availabilityDom: AvailabilityDomFake;
    let fixture: ReturnType<typeof TestBed.createComponent<ThirdIronButtonsComponent>>;
    let component: ThirdIronButtonsComponent;

    // Stands in for ButtonInfoService's builders: the prefix is visible in what they return.
    const primoLink = (labelPrefix: string) => ({
      source: 'quicklink',
      entityType: 'PDF' as const,
      url: 'https://primo.example/pdf',
      label: `${labelPrefix} Get PDF`.trim(),
    });

    beforeEach(async () => {
      campusResults$ = new Subject<CampusDisplayInfo[]>();
      primoHasLinks = true;
      availabilityDom = createAvailabilityDomFake();
      buildCombinedLinksSpy = jasmine
        .createSpy('buildCombinedLinks')
        .and.callFake(
          (displayInfo: any, _vm: any, _labels: any, _host: any, labelPrefix: string) => [
            {
              source: 'thirdIron',
              entityType: displayInfo.entityType,
              mainButtonType: displayInfo.mainButtonType,
              url: displayInfo.mainUrl,
              labelPrefix,
            },
            ...(primoHasLinks ? [primoLink(labelPrefix)] : []),
          ]
        );
      buildPrimoLinksSpy = jasmine
        .createSpy('buildPrimoLinks')
        .and.callFake(
          (_vm: any, _labels: any, _entityType: any, _host: any, labelPrefix: string) =>
            primoHasLinks ? [primoLink(labelPrefix)] : []
        );

      await TestBed.resetTestingModule()
        .configureTestingModule({
          imports: [ThirdIronButtonsComponent],
          providers: [
            ConfigService,
            { provide: Store, useValue: mockStore },
            { provide: 'MODULE_PARAMETERS', useValue: MULTI_CAMPUS_PARAMETERS },
            { provide: TranslateService, useValue: { stream: (key: string) => of(key) } },
            { provide: SearchEntityService, useValue: { shouldEnhanceButtons: () => true } },
            {
              provide: ButtonInfoService,
              useValue: {
                getCampusDisplayInfo: () => campusResults$.asObservable(),
                buildCombinedLinks: buildCombinedLinksSpy,
                buildPrimoLinks: buildPrimoLinksSpy,
              },
            },
            {
              provide: DebugLogService,
              useValue: { debug: () => {}, warn: () => {}, safeSearchEntityMeta: () => ({}) },
            },
          ],
        })
        .overrideComponent(ThirdIronButtonsComponent, {
          set: {
            imports: [
              AsyncPipe,
              StackedDropdownStubComponent,
              MainButtonStubComponent,
              ArticleLinkButtonStubComponent,
              BrowzineButtonStubComponent,
            ],
          },
        })
        .overrideProvider(PrimoAvailabilityDomController, { useValue: availabilityDom })
        .compileComponents();

      campuses = TestBed.inject(ConfigService).getCampuses();
      fixture = TestBed.createComponent(ThirdIronButtonsComponent);
      component = fixture.componentInstance;
      component.hostComponent = {
        searchResult: {
          pnx: {
            control: { recordid: ['rec-multi-campus'] },
            display: { type: ['article'] },
            addata: { doi: ['10.1000/multi'] },
          },
        },
        viewModel$: of({
          onlineLinks: [],
          consolidatedCoverage: 'Coverage: 2010 - present',
          ariaLabel: '',
        }),
      };
    });

    afterEach(() => fixture.destroy());

    // Starts the pipeline with the given view option (read once from config, so override it first).
    const start = (viewOption: ViewOptionType) => {
      component.viewOption = viewOption;
      fixture.detectChanges(); // runs ngOnInit
    };

    const settle = (...displayInfos: (any | undefined)[]) => {
      // Positional: one entry per campus, `undefined` for a campus that has not settled.
      campusResults$.next(
        displayInfos.flatMap((displayInfo, i) =>
          displayInfo ? [{ campus: campuses[i], displayInfo }] : []
        )
      );
      fixture.detectChanges();
    };

    const el = () => fixture.nativeElement as HTMLElement;
    const stubInputs = <T>(stub: new (...args: any[]) => T): T[] =>
      fixture.debugElement.queryAll(By.directive(stub)).map(de => de.componentInstance as T);
    const rowPrefixes = () => component.campusRows.map(row => row.labelPrefix);

    it('reads three campuses from the config', () => {
      expect(campuses.map(campus => campus.labelPrefix)).toEqual(['NTK:', 'VSCHT:', 'UOCHB:']);
    });

    it('waits for every campus to settle before rendering', fakeAsync(() => {
      start(ViewOptionType.NoStack);

      settle(tiDisplayInfo);
      expect(component.buttonsPhase).toBe('loading');
      settle(tiDisplayInfo, undefined, tiDisplayInfo);
      expect(component.buttonsPhase).toBe('loading');

      settle(tiDisplayInfo, tiDisplayInfo, tiDisplayInfo);
      expect(component.buttonsPhase).toBe('enhanced');
      expect(rowPrefixes()).toEqual(['NTK:', 'VSCHT:', 'UOCHB:']);
    }));

    it('NoStack: renders one row per campus, each button and Primo link set prefixed', fakeAsync(() => {
      start(ViewOptionType.NoStack);
      settle(tiDisplayInfo, tiDisplayInfo, tiDisplayInfo);

      expect(el().querySelectorAll('.ti-no-stack-container').length).toBe(3);
      expect(stubInputs(MainButtonStubComponent).map(b => b.labelPrefix)).toEqual([
        'NTK:',
        'VSCHT:',
        'UOCHB:',
      ]);
      expect(stubInputs(BrowzineButtonStubComponent).map(b => b.labelPrefix)).toEqual([
        'NTK:',
        'VSCHT:',
        'UOCHB:',
      ]);
      expect(stubInputs(StackedDropdownStubComponent).map(d => d.links[0].label)).toEqual([
        'NTK: Get PDF',
        'VSCHT: Get PDF',
        'UOCHB: Get PDF',
      ]);
      // The row's prefix names each stack's menu toggle for screen readers.
      expect(stubInputs(StackedDropdownStubComponent).map(d => d.labelPrefix)).toEqual([
        'NTK:',
        'VSCHT:',
        'UOCHB:',
      ]);
      expect(buildPrimoLinksSpy.calls.allArgs().map(args => args[4])).toEqual([
        'NTK:',
        'VSCHT:',
        'UOCHB:',
      ]);
      expect(buildCombinedLinksSpy).not.toHaveBeenCalled();
    }));

    it('StackPlusBrowzine: renders one stack and one prefixed BrowZine button per campus', fakeAsync(() => {
      start(ViewOptionType.StackPlusBrowzine);
      settle(tiDisplayInfo, tiDisplayInfo, tiDisplayInfo);

      expect(el().querySelectorAll('.ti-stack-options-container').length).toBe(3);
      expect(stubInputs(StackedDropdownStubComponent).map(d => d.links[0].labelPrefix)).toEqual([
        'NTK:',
        'VSCHT:',
        'UOCHB:',
      ]);
      expect(stubInputs(BrowzineButtonStubComponent).map(b => b.labelPrefix)).toEqual([
        'NTK:',
        'VSCHT:',
        'UOCHB:',
      ]);
      expect(buildCombinedLinksSpy.calls.allArgs().map(args => args[4])).toEqual([
        'NTK:',
        'VSCHT:',
        'UOCHB:',
      ]);
    }));

    it('SingleStack: renders one stack per campus and no separate BrowZine buttons', fakeAsync(() => {
      start(ViewOptionType.SingleStack);
      settle(tiDisplayInfo, tiDisplayInfo, tiDisplayInfo);

      expect(el().querySelectorAll('.ti-stack-options-container').length).toBe(3);
      expect(stubInputs(StackedDropdownStubComponent).length).toBe(3);
      expect(stubInputs(BrowzineButtonStubComponent).length).toBe(0);
      expect(stubInputs(StackedDropdownStubComponent).map(d => d.labelPrefix)).toEqual([
        'NTK:',
        'VSCHT:',
        'UOCHB:',
      ]);
    }));

    it('gives a campus with no Third Iron content a prefixed Primo-only row', fakeAsync(() => {
      start(ViewOptionType.SingleStack);
      settle(tiDisplayInfo, noTiDisplayInfo, tiDisplayInfo);

      expect(rowPrefixes()).toEqual(['NTK:', 'VSCHT:', 'UOCHB:']);
      const primoOnlyRow = component.campusRows[1];
      expect(primoOnlyRow.links).toEqual([primoLink('VSCHT:')]);
      expect(primoOnlyRow.displayInfo.mainButtonType).toBe(ButtonType.None);
      // Primo links carry the prefix only in their labels, so the row passes it to the dropdown.
      expect(stubInputs(StackedDropdownStubComponent)[1].labelPrefix).toBe('VSCHT:');
      // Primo-only rows use Primo's links only, for the record's entity type.
      expect(buildPrimoLinksSpy).toHaveBeenCalledOnceWith(
        jasmine.anything(),
        jasmine.anything(),
        EntityType.Article,
        component.hostComponent,
        'VSCHT:'
      );
    }));

    it('gives the record entity type to a Primo-only row whose campus lookup failed', fakeAsync(() => {
      start(ViewOptionType.NoStack);
      settle({ ...noTiDisplayInfo, entityType: EntityType.Unknown }, tiDisplayInfo, tiDisplayInfo);

      expect(buildPrimoLinksSpy.calls.first().args[2]).toBe(EntityType.Article);
      expect(component.campusRows[0].displayInfo.entityType).toBe(EntityType.Article);
    }));

    it('gives no row to a campus with neither Third Iron content nor Primo links', fakeAsync(() => {
      primoHasLinks = false;
      start(ViewOptionType.NoStack);
      settle(tiDisplayInfo, noTiDisplayInfo, tiDisplayInfo);

      expect(rowPrefixes()).toEqual(['NTK:', 'UOCHB:']);
      expect(el().querySelectorAll('.ti-no-stack-container').length).toBe(2);
    }));

    it('shows native Primo buttons when no campus has Third Iron content', fakeAsync(() => {
      start(ViewOptionType.SingleStack);
      settle(noTiDisplayInfo, noTiDisplayInfo, noTiDisplayInfo);

      expect(component.buttonsPhase).toBe('passthrough');
      expect(component.campusRows).toEqual([]);
      expect(availabilityDom.restoreAvailability).toHaveBeenCalled();
      expect(el().querySelector('.ti-stack-options-container')).toBeNull();
    }));

    it('renders consolidated coverage once, in the last row', fakeAsync(() => {
      start(ViewOptionType.StackPlusBrowzine);
      settle(tiDisplayInfo, tiDisplayInfo, tiDisplayInfo);

      const coverage = el().querySelectorAll('.ti-consolidated-coverage');
      expect(coverage.length).toBe(1);
      const rows = el().querySelectorAll('.ti-stack-options-container');
      expect(rows[2].contains(coverage[0])).toBeTrue();
    }));

    describe('max-wait', () => {
      it('renders the campuses that settled and drops the slow one', fakeAsync(() => {
        start(ViewOptionType.NoStack);
        settle(tiDisplayInfo, undefined, tiDisplayInfo);

        tick(component['MAX_WAIT_MS']);
        fixture.detectChanges();

        expect(component.buttonsPhase).toBe('enhanced');
        expect(rowPrefixes()).toEqual(['NTK:', 'UOCHB:']);
        expect(el().querySelectorAll('.ti-no-stack-container').length).toBe(2);
      }));

      it('adds no row for a campus that settles after max-wait', fakeAsync(() => {
        start(ViewOptionType.NoStack);
        settle(tiDisplayInfo, undefined, tiDisplayInfo);
        tick(component['MAX_WAIT_MS']);

        settle(tiDisplayInfo, tiDisplayInfo, tiDisplayInfo);

        expect(rowPrefixes()).toEqual(['NTK:', 'UOCHB:']);
        expect(el().querySelectorAll('.ti-no-stack-container').length).toBe(2);
      }));

      it('keeps native Primo buttons when the settled campuses have no Third Iron content, even if a late one does', fakeAsync(() => {
        start(ViewOptionType.NoStack);
        settle(noTiDisplayInfo);
        tick(component['MAX_WAIT_MS']);

        expect(component.buttonsPhase).toBe('passthrough');

        settle(noTiDisplayInfo, tiDisplayInfo, tiDisplayInfo);

        expect(component.buttonsPhase).toBe('passthrough');
        expect(component.campusRows).toEqual([]);
      }));

      it('falls back to native Primo buttons when no campus has settled', fakeAsync(() => {
        start(ViewOptionType.NoStack);

        tick(component['MAX_WAIT_MS']);

        expect(component.buttonsPhase).toBe('passthrough');
        expect(availabilityDom.restoreAvailability).toHaveBeenCalled();
      }));
    });
  });
});
