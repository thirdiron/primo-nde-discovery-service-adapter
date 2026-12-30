import { Component, ElementRef, Input, ViewEncapsulation, DestroyRef } from '@angular/core';
import {
  Observable,
  combineLatest,
  distinctUntilChanged,
  filter,
  map,
  of,
  shareReplay,
  switchMap,
} from 'rxjs';
import { BrowzineButtonComponent } from '../../components/browzine-button/browzine-button.component';
import { SearchEntity } from '../../types/searchEntity.types';
import { DisplayWaterfallResponse } from '../../types/displayWaterfallResponse.types';
import { SearchEntityService } from '../../services/search-entity.service';
import { ButtonInfoService, PrimoLinkTextBundle } from '../../services/button-info.service';
import { ConfigService } from 'src/app/services/config.service';
import { AsyncPipe } from '@angular/common';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ArticleLinkButtonComponent } from 'src/app/components/article-link-button/article-link-button.component';
import { MainButtonComponent } from 'src/app/components/main-button/main-button.component';
import { PrimoViewModel } from 'src/app/types/primoViewModel.types';
import { CampusDisplayInfo, CampusRow } from 'src/app/types/campusConfig.types';
import { DEFAULT_DISPLAY_WATERFALL_RESPONSE } from 'src/app/shared/displayWaterfall.constants';
import { MatIconModule } from '@angular/material/icon';
import { ViewOptionType } from 'src/app/shared/view-option.enum';
import { ButtonType } from 'src/app/shared/button-type.enum';
import { EntityType } from 'src/app/shared/entity-type.enum';
import { StackedDropdownComponent } from 'src/app/components/stacked-dropdown/stacked-dropdown.component';
import { DebugLogService } from 'src/app/services/debug-log.service';
import { HostComponentProxy } from 'src/app/shared/host-component-proxy';
import {
  getPrimoAvailabilityCode,
  getPrimoAvailabilityHostMeta,
  getPrimoHostRecordKey,
  getPrimoHostShape,
  getPrimoViewModelMeta,
  resolvePrimoHostRecord,
} from 'src/app/shared/primo-host-record.utils';
import { registerDebugHost } from 'src/app/debug/debug-controller';
import { TranslationService } from 'src/app/services/translation.service';
import { PrimoAvailabilityDomController } from 'src/app/shared/primo-availability-dom';
import { TI_SCOPE_CLASS } from 'src/app/styles/css-scope';

// Everything one render of the campus rows needs: the campuses settled so far, plus Primo's state.
interface CampusRenderInput {
  results: CampusDisplayInfo[];
  viewModel: PrimoViewModel;
  primoLinkLabels: PrimoLinkTextBundle;
}

@Component({
  selector: 'custom-third-iron-buttons',
  standalone: true,
  imports: [
    MainButtonComponent,
    BrowzineButtonComponent,
    ArticleLinkButtonComponent,
    AsyncPipe,
    StackedDropdownComponent,
    MatIconModule,
  ],
  templateUrl: './third-iron-buttons.component.html',
  styleUrls: ['./third-iron-buttons.component.scss'],
  providers: [SearchEntityService, PrimoAvailabilityDomController],
  encapsulation: ViewEncapsulation.None,
  // Anchors the scope that ScopedStylesHost rewrites every injected stylesheet against, so our
  // (and Angular Material's) CSS can't reach Primo's markup.
  host: { class: TI_SCOPE_CLASS },
})
export class ThirdIronButtonsComponent {
  // **Host record + viewModel proxy**:
  // The host can mutate `hostComponent` in-place and may also swap the `viewModel$` observable over time.
  // HostComponentProxy turns that mutable input into stable streams:
  // - record$: emits when record-id changes
  // - viewModel$: emits latest PrimoViewModel; auto-rebinds if the host swaps the observable reference
  private readonly hostProxy = new HostComponentProxy<SearchEntity, PrimoViewModel>({
    getRecord: host => resolvePrimoHostRecord(host),
    getRecordId: record => getPrimoHostRecordKey(record),
    getViewModel$: host => (host?.viewModel$ as Observable<PrimoViewModel>) ?? null,
  });

  /**
   * Backing field for the `@Input() hostComponent` setter/getter.
   * We use a setter so we can run side-effects (push latest record + (re)bind viewModel$) whenever the
   * host updates the input.
   */
  private _hostComponent!: any;

  // Setup setter/getter so we can react when the host updates the input.
  @Input()
  set hostComponent(value: any) {
    this._hostComponent = value;
    const cycle = this.hostProxy.setHostComponent(value);
    this.debugLog.debug('ThirdIronButtons.hostProxy.setHostComponent', {
      cycle,
      hostShape: getPrimoHostShape(value),
      availabilityHost: getPrimoAvailabilityHostMeta(value),
      hostRecord: this.debugLog.safeSearchEntityMeta(resolvePrimoHostRecord(value)),
    });
    registerDebugHost(getPrimoHostRecordKey(resolvePrimoHostRecord(value)), value);
  }
  get hostComponent(): any {
    return this._hostComponent;
  }
  elementRef: ElementRef;
  // One row per campus to render, in campus order. Single-campus views have exactly one row, with
  // no label prefix.
  campusRows: CampusRow[] = [];
  showDropdown = false;
  viewOption = this.configService.getViewOption();
  hasThirdIronSourceItems = false;

  // **Render phase / anti-flash state**
  // The host (Primo) paints its native `nde-online-availability` buttons immediately, but our
  // enhancement decision depends on an async LibKey call. To avoid the "native buttons flash then
  // get replaced" effect, we hide the native buttons *eagerly* (as soon as we know a record is
  // enhance-eligible) and show a loading skeleton until the call settles.
  //  - 'idle'        : nothing decided yet (initial)
  //  - 'loading'     : eligible record, LibKey call in-flight; native buttons hidden, skeleton reserved
  //  - 'enhanced'    : LibKey settled with TI content; render our buttons
  //  - 'passthrough' : not eligible / no TI content; native Primo buttons shown, we render nothing
  buttonsPhase: 'idle' | 'loading' | 'enhanced' | 'passthrough' = 'idle';
  // Only becomes true once the skeleton-delay has elapsed, so fast/cached responses never flash a shimmer.
  showSkeleton = false;

  // Timing guards (ms). Kept as constants for easy tuning.
  private readonly SKELETON_DELAY_MS = 150; // don't show the shimmer for fast/cached responses
  private readonly SKELETON_MIN_VISIBLE_MS = 400; // once shown, keep it visible at least this long
  private readonly MAX_WAIT_MS = 8000; // fallback: restore native buttons if the call never settles

  private skeletonShownAt: number | null = null;
  private skeletonDelayTimer: ReturnType<typeof setTimeout> | null = null;
  private enhanceCommitTimer: ReturnType<typeof setTimeout> | null = null;
  private maxWaitTimer: ReturnType<typeof setTimeout> | null = null;

  // **Campus settling (per record)**
  // The latest settled campuses (plus Primo's state), so the max-wait fallback can render them.
  private latestCampusInput: CampusRenderInput | null = null;
  // The campuses whose rows render for this record, fixed at the first render: every campus once all
  // have settled, or the ones settled by max-wait. A campus that settles later gets no row.
  // null until then.
  private renderedCampusIndexes: Set<number> | null = null;

  // Expose enum to template
  ViewOptionType = ViewOptionType;

  // Drives the per-record enhancement (phase transitions, native-button hiding, building
  // `campusRows`). The template reads `campusRows`; this stream only needs a subscriber.
  enhancement$!: Observable<void>;

  // Exposed to template (async pipe) and used for link building.
  // This comes from HostComponentProxy so downstream always sees the latest PrimoViewModel, even if
  // the host swaps the observable instance or mutates without re-setting the @Input.
  viewModel$: Observable<PrimoViewModel> = this.hostProxy.viewModel$;

  private readonly directLinkAriaLabel$ = this.viewModel$.pipe(
    map(viewModel => (viewModel?.ariaLabel ?? '').trim()),
    distinctUntilChanged(),
    switchMap(ariaLabel =>
      ariaLabel ? this.translationService.getTranslatedText$(ariaLabel, ariaLabel) : of('')
    ),
    shareReplay({ bufferSize: 1, refCount: true })
  );

  // Primo labels its own availability button with the record's status key (see
  // `getPrimoAvailabilityCode`) and fills its placeholders from `availabilityPlaceholder`, so we do the
  // same. Read after the viewModel emits, since Primo updates the host state while building it.
  private readonly availableOnlineLabel$ = this.viewModel$.pipe(
    map(() => ({
      code: getPrimoAvailabilityCode(this.hostComponent?.onlineAvailability),
      placeholder: this.hostComponent?.availabilityPlaceholder ?? undefined,
    })),
    distinctUntilChanged(
      (a, b) => a.code === b.code && JSON.stringify(a.placeholder) === JSON.stringify(b.placeholder)
    ),
    switchMap(({ code, placeholder }) => {
      const fulltextLabel$ = this.translationService.getTranslatedText$(
        'delivery.code.fulltext',
        'Available Online'
      );
      if (!code || code === 'delivery.code.fulltext') return fulltextLabel$;
      return combineLatest([
        this.translationService.getTranslatedText$(code, '', placeholder),
        fulltextLabel$,
      ]).pipe(map(([statusLabel, fulltextLabel]) => statusLabel || fulltextLabel));
    }),
    shareReplay({ bufferSize: 1, refCount: true })
  );

  // Emits the translated Primo label strings used when building Primo links
  // (HTML/PDF + direct-link labels + direct-link aria-label).
  // Because it uses `translate.stream(...)` under the hood, it re-emits on language changes; `shareReplay(1)`
  // ensures the latest values are reused across subscribers without redoing the translation work.
  private readonly primoLinkLabels$ = combineLatest([
    this.translationService.getTranslatedText$('fulldisplay.HTML', 'Read Online'),
    this.translationService.getTranslatedText$('fulldisplay.PDF', 'Get PDF'),
    this.translationService.getTranslatedText$(
      'nde.delivery.code.otherOnlineOptions',
      'Other online options'
    ),
    this.availableOnlineLabel$,
    this.directLinkAriaLabel$,
  ]).pipe(
    map(([htmlText, pdfText, otherOptions, availableOnline, directLinkAriaLabel]) => ({
      htmlText,
      pdfText,
      otherOptions,
      availableOnline,
      directLinkAriaLabel,
    })),
    shareReplay({ bufferSize: 1, refCount: true })
  );

  constructor(
    private buttonInfoService: ButtonInfoService,
    private searchEntityService: SearchEntityService,
    private configService: ConfigService,
    private debugLog: DebugLogService,
    private translationService: TranslationService,
    // Owns all DOM coordination with the host Primo `nde-online-availability` element (hiding,
    // restoring, and observing for late/re-renders) and the `<ng-component>` wrapper.
    readonly availabilityDom: PrimoAvailabilityDomController,
    private destroyRef: DestroyRef,
    elementRef: ElementRef
  ) {
    this.elementRef = elementRef;
  }

  ngDoCheck() {
    // Some hosts mutate properties in-place rather than replacing the hostComponent object.
    // doCheck() detects those changes and keeps our proxy streams up to date.
    this.hostProxy.doCheck();
  }

  ngOnDestroy() {
    this.clearPhaseTimers();
    this.availabilityDom.disconnect();
    this.hostProxy.destroy();
  }

  ngOnInit() {
    const hostRecord$ = this.hostProxy.record$.pipe(
      filter((record): record is SearchEntity => !!record),
      distinctUntilChanged((a, b) => getPrimoHostRecordKey(a) === getPrimoHostRecordKey(b))
    );

    // Drive enhancement$ from a single pipeline keyed on the current host record.
    // Using switchMap cancels the previous record's inner stream immediately on record changes,
    // preventing "stale record + new viewModel" emissions that can overwrite our link state.
    this.enhancement$ = hostRecord$.pipe(
      switchMap(record => {
        this.debugLog.debug('ThirdIronButtons.ngOnInit.hostRecord', {
          recordKey: getPrimoHostRecordKey(record),
          ...this.debugLog.safeSearchEntityMeta(record),
        });

        const shouldEnhanceButtons = this.searchEntityService.shouldEnhanceButtons(record);
        if (!shouldEnhanceButtons) {
          this.debugLog.debug(
            'ThirdIronButtons.enhance.skip',
            this.debugLog.safeSearchEntityMeta(record)
          );
          this.enterPassthrough('shouldEnhanceButtons=false');
          return of(undefined);
        }

        this.debugLog.debug('ThirdIronButtons.enhance.start', {
          viewOption: this.viewOption,
          ...this.debugLog.safeSearchEntityMeta(record),
        });

        // Eagerly hide the native Primo buttons and show a loading state *before* the LibKey call
        // resolves. This is what removes the flash: the user never sees the native buttons for
        // enhance-eligible records.
        this.enterLoading();

        // Every campus is looked up in parallel; getCampusDisplayInfo emits each time one settles.
        const campusCount = this.configService.getCampuses().length;
        return combineLatest([
          this.buttonInfoService.getCampusDisplayInfo(record),
          this.viewModel$,
          this.primoLinkLabels$,
        ]).pipe(
          map(([results, viewModel, primoLinkLabels]) =>
            this.onCampusResults({ results, viewModel, primoLinkLabels }, campusCount)
          )
        );
      }),
      takeUntilDestroyed(this.destroyRef),
      shareReplay({ bufferSize: 1, refCount: true })
    );

    // It's this pipeline that *sets* buttonsPhase and campusRows and performs the eager-hide /
    // skeleton side-effects, and the template doesn't subscribe to it. Subscribe here so the phase
    // transitions run regardless of what the template is currently rendering. shareReplay lets any
    // other subscriber share this same source (so we don't issue duplicate LibKey calls).
    this.enhancement$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe();
  }

  /**
   * Handle a new set of settled campuses (or a Primo view model / label change). Waits until every
   * campus has settled before the first render; the max-wait fallback covers campuses that never do.
   * After the first render, only the campuses rendered then are kept, so a late campus adds no row.
   */
  private onCampusResults(input: CampusRenderInput, campusCount: number): void {
    this.latestCampusInput = input;

    if (this.renderedCampusIndexes === null) {
      if (input.results.length < campusCount) {
        this.debugLog.debug('ThirdIronButtons.campuses.waiting', {
          settled: input.results.map(result => result.campus.index),
          campusCount,
        });
        return;
      }
      this.renderedCampusIndexes = new Set(input.results.map(result => result.campus.index));
    }

    this.applyEnhancement(input);
  }

  /**
   * Process the settled campuses: decide whether any has Third Iron content and transition to the
   * appropriate render phase. Extracted from the pipeline so the loading / enhanced / passthrough
   * transitions live in one place.
   */
  private applyEnhancement({ results, viewModel, primoLinkLabels }: CampusRenderInput): void {
    this.debugLog.debug('ThirdIronButtons.viewModel', {
      ...getPrimoViewModelMeta(viewModel),
      ariaLabel: viewModel?.ariaLabel ?? null,
    });
    // Read after the viewModel emits: Primo sets `openLink` as a side effect of building it.
    this.debugLog.debug('ThirdIronButtons.applyEnhancement.hostState', {
      recordKey: getPrimoHostRecordKey(resolvePrimoHostRecord(this.hostComponent)),
      availabilityHost: getPrimoAvailabilityHostMeta(this.hostComponent),
      nativeButtons: this.availabilityDom.describeNativeButtons(
        this.elementRef.nativeElement as HTMLElement
      ),
    });

    const renderedIndexes = this.renderedCampusIndexes;
    const campusResults = renderedIndexes
      ? results.filter(result => renderedIndexes.has(result.campus.index))
      : results;

    // If no campus's waterfall yields a TI-specific button, we should leave the host Primo UI
    // untouched and render nothing from this component (native Primo buttons, shown once, unprefixed).
    this.hasThirdIronSourceItems = campusResults.some(result =>
      this.hasThirdIronAdditions(result.displayInfo)
    );

    if (!this.hasThirdIronSourceItems) {
      // Rarer "reverse" path: we eagerly hid the native buttons but there's no TI content to show,
      // so restore them. enterPassthrough handles restore + wrapper collapse + phase reset.
      this.enterPassthrough('hasThirdIronSourceItems=false');
      return;
    }

    // We are enhancing this record with at least one TI-provided button (main/secondary/BrowZine).
    // The native Primo online availability UI was hidden in enterLoading(); re-hide now that the
    // call has settled (by this point the native element definitely exists) and ensure the observer
    // is still guarding against Primo re-rendering it. Keep our wrapper visible so our buttons show.
    {
      const hostElem = this.elementRef.nativeElement as HTMLElement;
      const removedCount = this.availabilityDom.hideAvailability(hostElem);
      const wrapperRestored = this.availabilityDom.restoreWrapper(hostElem);
      if (!this.availabilityDom.isObserving()) {
        this.availabilityDom.observeAvailability(hostElem, () => this.isGuardingNativeButtons());
      }
      this.debugLog.debug('ThirdIronButtons.applyEnhancement.hideNative', {
        removedCount,
        wrapperRestored,
      });
    }

    this.campusRows = this.buildCampusRows(campusResults, viewModel, primoLinkLabels);
    this.debugLog.debug('ThirdIronButtons.campusRows', {
      campusRows: this.campusRows.map(row => ({
        campus: row.campus.index,
        labelPrefix: row.labelPrefix,
        links: row.links,
      })),
    });

    this.commitEnhanced();
  }

  /**
   * Build one row per campus, each exactly as a single-campus view builds its one result. A campus
   * with Third Iron content always gets a row; a campus without it gets a Primo-only row when Primo
   * has links to show, and no row otherwise. Primo's links repeat in every row, with the prefix.
   */
  private buildCampusRows(
    campusResults: CampusDisplayInfo[],
    viewModel: PrimoViewModel,
    primoLinkLabels: PrimoLinkTextBundle
  ): CampusRow[] {
    // The record's entity type, for Primo-only rows: a campus that failed its lookup has none.
    const recordEntityType =
      campusResults
        .map(result => result.displayInfo.entityType)
        .find(entityType => entityType !== EntityType.Unknown) ?? EntityType.Unknown;

    return campusResults.flatMap(({ campus, displayInfo }): CampusRow[] => {
      const labelPrefix = campus.labelPrefix;

      if (!this.hasThirdIronAdditions(displayInfo)) {
        const links = this.buttonInfoService.buildPrimoLinks(
          viewModel,
          primoLinkLabels,
          recordEntityType,
          this.hostComponent,
          labelPrefix
        );
        if (links.length === 0) return [];
        const primoOnly = { ...DEFAULT_DISPLAY_WATERFALL_RESPONSE, entityType: recordEntityType };
        return [{ campus, displayInfo: primoOnly, labelPrefix, links }];
      }

      // Stack views: one merged stack of TI + Primo links (BrowZine is in it for SingleStack).
      // NoStack: Primo links only, re-rendered via our own `stacked-dropdown`; the TI buttons
      // render individually. Pass the record's entity type so the link resolver (Primo
      // availability) link can be shown/hidden per entity type (article vs journal).
      const links =
        this.viewOption !== ViewOptionType.NoStack
          ? this.buttonInfoService.buildCombinedLinks(
              displayInfo,
              viewModel,
              primoLinkLabels,
              this.hostComponent,
              labelPrefix
            )
          : this.buttonInfoService.buildPrimoLinks(
              viewModel,
              primoLinkLabels,
              displayInfo.entityType,
              this.hostComponent,
              labelPrefix
            );
      return [{ campus, displayInfo, labelPrefix, links }];
    });
  }

  /**
   * Enter the loading phase for an enhance-eligible record: hide the native Primo buttons now,
   * reserve space for our skeleton, and arm the skeleton-delay + max-wait timers.
   */
  private enterLoading(): void {
    this.clearPhaseTimers();
    this.latestCampusInput = null;
    this.renderedCampusIndexes = null;
    this.buttonsPhase = 'loading';
    this.showSkeleton = false;
    this.skeletonShownAt = null;

    const hostElem = this.elementRef.nativeElement as HTMLElement;
    const removedCount = this.availabilityDom.hideAvailability(hostElem);
    // Keep the native element hidden even if Primo renders it *after* us (the common race: we're
    // injected before `nde-online-availability`, so it may not exist yet at this point).
    this.availabilityDom.observeAvailability(hostElem, () => this.isGuardingNativeButtons());
    // Make sure our wrapper is visible so the skeleton (and later, our buttons) can render.
    const wrapperRestored = this.availabilityDom.restoreWrapper(hostElem);
    this.debugLog.debug('ThirdIronButtons.enterLoading', {
      removedCount,
      wrapperRestored,
    });

    // Only reveal the shimmer if loading actually takes a noticeable amount of time. This avoids a
    // sub-150ms flash for fast/cached responses (native hidden -> straight to our buttons).
    this.skeletonDelayTimer = setTimeout(() => {
      this.skeletonDelayTimer = null;
      if (this.buttonsPhase !== 'loading') return;
      this.showSkeleton = true;
      this.skeletonShownAt = Date.now();
      this.debugLog.debug('ThirdIronButtons.skeleton.show', {});
    }, this.SKELETON_DELAY_MS);

    // Safety net: if some campuses never settle (very slow / hung), render the ones that have and
    // drop the rest for this record. If none have settled, restore the native buttons so the user
    // isn't stranded on a skeleton; if every campus settles later, the rows render normally.
    this.maxWaitTimer = setTimeout(() => {
      this.maxWaitTimer = null;
      if (this.buttonsPhase !== 'loading') return;

      const settled = this.latestCampusInput;
      if (!settled || settled.results.length === 0) {
        this.debugLog.warn('ThirdIronButtons.maxWaitFallback', { maxWaitMs: this.MAX_WAIT_MS });
        this.enterPassthrough('maxWaitFallback');
        return;
      }

      const settledIndexes = settled.results.map(result => result.campus.index);
      this.debugLog.warn('ThirdIronButtons.maxWaitPartialRender', {
        maxWaitMs: this.MAX_WAIT_MS,
        renderedCampuses: settledIndexes,
        droppedCampuses: this.configService
          .getCampuses()
          .map(campus => campus.index)
          .filter(index => !settledIndexes.includes(index)),
      });
      this.renderedCampusIndexes = new Set(settledIndexes);
      this.applyEnhancement(settled);
    }, this.MAX_WAIT_MS);
  }

  /**
   * Commit the 'enhanced' phase so the template renders our buttons. If the skeleton is currently
   * visible, defer the swap until it has been shown for at least SKELETON_MIN_VISIBLE_MS so it
   * can't flash-and-vanish.
   */
  private commitEnhanced(): void {
    if (this.maxWaitTimer) {
      clearTimeout(this.maxWaitTimer);
      this.maxWaitTimer = null;
    }
    if (this.skeletonDelayTimer) {
      clearTimeout(this.skeletonDelayTimer);
      this.skeletonDelayTimer = null;
    }
    if (this.enhanceCommitTimer) {
      clearTimeout(this.enhanceCommitTimer);
      this.enhanceCommitTimer = null;
    }

    const elapsed = this.skeletonShownAt !== null ? Date.now() - this.skeletonShownAt : 0;
    const remaining = this.SKELETON_MIN_VISIBLE_MS - elapsed;

    if (this.showSkeleton && remaining > 0) {
      this.enhanceCommitTimer = setTimeout(() => {
        this.enhanceCommitTimer = null;
        this.finalizeEnhanced();
      }, remaining);
      return;
    }

    this.finalizeEnhanced();
  }

  private finalizeEnhanced(): void {
    this.showSkeleton = false;
    this.skeletonShownAt = null;
    this.buttonsPhase = 'enhanced';
  }

  /**
   * Leave our UI out entirely and show the native Primo buttons. Used when a record is not
   * enhance-eligible, when the settled result has no TI content, or as the max-wait fallback.
   */
  private enterPassthrough(reason: string): void {
    this.clearPhaseTimers();
    // Stop guarding the native element *before* restoring it, otherwise the observer would
    // immediately re-hide what we're trying to reveal.
    this.availabilityDom.disconnect();
    this.resetEnhancementState();
    this.showSkeleton = false;
    this.skeletonShownAt = null;
    this.buttonsPhase = 'passthrough';

    const hostElem = this.elementRef.nativeElement as HTMLElement;
    const restoredCount = this.availabilityDom.restoreAvailability(hostElem);
    this.debugLog.debug('ThirdIronButtons.restorePrimoOnlineAvailability', {
      reason,
      restoredCount,
    });
    // We render nothing in this case; collapse our wrapper so the host flex container's
    // gap doesn't apply between us and the sibling `nde-online-availability`.
    const wrapperHidden = this.availabilityDom.hideWrapper(hostElem);
    this.debugLog.debug('ThirdIronButtons.hideHostWrapper', {
      reason,
      wrapperHidden,
    });
  }

  // While loading or enhancing, we intend to keep the native Primo buttons hidden; the availability
  // observer uses this as its guard so it stops re-hiding once we've handed control back to Primo.
  private isGuardingNativeButtons(): boolean {
    return this.buttonsPhase === 'loading' || this.buttonsPhase === 'enhanced';
  }

  private clearPhaseTimers(): void {
    if (this.skeletonDelayTimer) {
      clearTimeout(this.skeletonDelayTimer);
      this.skeletonDelayTimer = null;
    }
    if (this.enhanceCommitTimer) {
      clearTimeout(this.enhanceCommitTimer);
      this.enhanceCommitTimer = null;
    }
    if (this.maxWaitTimer) {
      clearTimeout(this.maxWaitTimer);
      this.maxWaitTimer = null;
    }
  }

  private hasThirdIronAdditions(displayInfo: DisplayWaterfallResponse | null): boolean {
    if (!displayInfo) return false;

    const hasThirdIronMainButton =
      displayInfo.entityType !== EntityType.Unknown &&
      displayInfo.mainButtonType !== ButtonType.None &&
      !!displayInfo.mainUrl;

    const hasThirdIronSecondaryButton =
      !!displayInfo.showSecondaryButton && !!displayInfo.secondaryUrl;

    // For StackPlusBrowzine, Browzine may be shown outside the stack, so it must count as "TI present".
    const hasThirdIronBrowzine = !!displayInfo.showBrowzineButton && !!displayInfo.browzineUrl;

    return hasThirdIronMainButton || hasThirdIronSecondaryButton || hasThirdIronBrowzine;
  }

  private resetEnhancementState(): void {
    this.hasThirdIronSourceItems = false;
    this.campusRows = [];
  }
}
