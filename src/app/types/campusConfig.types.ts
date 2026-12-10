import { DisplayWaterfallResponse } from './displayWaterfallResponse.types';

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
