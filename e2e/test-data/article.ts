import type { ArticleData, JournalData } from '../../src/app/types/tiData.types';

// Third Iron API responses for an article record.
// Shape of GET /public/v1/libraries/{id}/articles/doi/{doi}?include=journal,library

export const ARTICLE: ArticleData = {
  id: 55134408,
  type: 'articles',
  title: 'E2E fixture article',
  date: '2015-05-12',
  doi: '10.1002/ijc.25451',
  authors: 'Fixture, A.',
  inPress: false,
  openAccess: false,
  availableThroughBrowzine: true,
  unpaywallUsable: false,
  bestIntegratorLink: '',
  browzineWebLink: 'https://browzine.com/libraries/222/journals/10292/issues/1',
  fullTextFile: 'https://e2e.example.org/full-text.pdf',
  contentLocation: 'https://e2e.example.org/article',
};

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

// A Primo journal record (ISSN, no DOI) with online availability on the E2E view.
export const JOURNAL_RECORD_URL =
  'https://sandbox01-na.primo.exlibrisgroup.com/nde/fulldisplay?query=Journal%20of%20the%20Royal%20Society%20of%20Medicine&tab=Everything&search_scope=MyInst_and_CI&lang=en&vid=01COLSCHL_INST:LIBKEY_NDE_E2E_TEST&docid=alma992016940000521&adaptor=Local%20Search%20Engine&context=L&isFrbr=false&isHighlightedRecord=false&state=';

/** Builds an article response, optionally changing fields, e.g. `{ retractionNoticeUrl: '…' }`. */
export function articleResponse(overrides: Partial<ArticleData> = {}) {
  return { data: { ...ARTICLE, ...overrides }, included: [JOURNAL] };
}

/** Builds a journal search response (GET /search?issns=), optionally changing fields. */
export function journalResponse(overrides: Partial<JournalData> = {}) {
  return { data: [{ ...JOURNAL, ...overrides }] };
}
