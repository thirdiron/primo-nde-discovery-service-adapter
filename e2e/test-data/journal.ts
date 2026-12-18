import type { JournalData } from '../../src/app/types/tiData.types';

// Third Iron API responses for a journal.
// Included with an article lookup, and returned by GET /public/v1/libraries/{id}/search?issns=

/**
 * A journal cover URL the add-on will show: it has no "default" in it, which the add-on treats as
 * a placeholder and hides. `mockApis()` answers it with `COVER_IMAGE_PNG`, so nothing external loads.
 */
export const COVER_URL = 'https://e2e.example.org/journal-cover.png';

/** A 1x1 PNG, served for `COVER_URL`. */
export const COVER_IMAGE_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64'
);

// coverImageUrl is the default placeholder, so no cover shows unless a test sets COVER_URL.
export const JOURNAL: JournalData = {
  id: 10292,
  type: 'journals',
  title: 'E2E Fixture Journal',
  issn: '00284793',
  coverImageUrl: 'https://assets.thirdiron.com/default-journal-cover.png',
  browzineEnabled: true,
  browzineWebLink: 'https://browzine.com/libraries/222/journals/10292',
  sjrValue: 1.1,
};

/** Builds a journal search response (GET /search?issns=), optionally changing fields. */
export function journalResponse(overrides: Partial<JournalData> = {}) {
  return { data: [{ ...JOURNAL, ...overrides }] };
}
