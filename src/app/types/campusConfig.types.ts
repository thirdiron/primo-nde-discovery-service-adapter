import { DisplayWaterfallResponse } from './displayWaterfallResponse.types';
import { StackLink } from './primoViewModel.types';

/**
 * One Third Iron library ("campus") the add-on looks records up against.
 *
 * Single-campus views have exactly one campus (index 1) with an empty `labelPrefix`.
 * Multi-campus views have 2–3 fully configured campuses, each with a non-empty prefix.
 */
export interface CampusConfig {
  /** Campus number from the config keys: 1 = `libraryId`, 2 = `campus2LibraryId`, … */
  index: number;
  libraryId: string;
  apiKey: string;
  /** Trimmed label prefix (e.g. "NTK:"); always '' outside multi-campus mode. */
  labelPrefix: string;
}

/** The display waterfall result for one campus. */
export interface CampusDisplayInfo {
  campus: CampusConfig;
  displayInfo: DisplayWaterfallResponse;
}

/** One rendered row of buttons in the buttons component: one campus's buttons plus Primo's links. */
export interface CampusRow {
  campus: CampusConfig;
  /**
   * The campus's waterfall result. A campus with no Third Iron content (a Primo-only row) gets an
   * empty result, so the row renders only its Primo links.
   */
  displayInfo: DisplayWaterfallResponse;
  /** Prefix for the row's Third Iron button labels; '' outside multi-campus mode. */
  labelPrefix: string;
  /**
   * Links for the row's `stacked-dropdown`, already prefixed. Stack views: the campus's Third Iron
   * links plus Primo's links. No-stack view, or a Primo-only row: Primo's links only.
   */
  links: StackLink[];
}
