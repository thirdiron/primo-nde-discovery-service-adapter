import type { Page } from '@playwright/test';
import { articleResponse } from '../test-data/article';
import { COVER_IMAGE_PNG, COVER_URL } from '../test-data/journal';

export type MockApisOptions = {
  /** Article response for every DOI not in `articlesByDoi`. Defaults to `articleResponse()`. */
  article?: object;
  /**
   * Article responses for particular DOIs, for pages with several records, e.g. a search
   * results page. Keys are DOIs as Primo shows them; case doesn't matter. A DOI that isn't
   * listed gets `article`.
   * e.g.
   * articlesByDoi: {
   * '10.5194/gmd-12-2915-2019': articleResponse({ doi: … }),                      // record 0: PDF
   * '10.1186/s13021-021-00191-6': articleResponse({ doi: …, fullTextFile: '' }),  // record 1: article link only
   * }
   */
  articlesByDoi?: Record<string, object>;
  /** Journal search response (GET /search?issns=). Defaults to no journals, `{ data: [] }`. */
  journal?: object;
};

const isThirdIron = (url: URL, path: string) =>
  url.hostname === 'public-api.thirdiron.com' && url.pathname.includes(path);

/**
 * The DOI in a Third Iron article lookup, /public/v1/libraries/{id}/articles/doi/{doi}, lower
 * case. The add-on URL-encodes the DOI, so its slash arrives as %2F.
 */
export const doiOf = (url: string | URL) =>
  decodeURIComponent(new URL(url).pathname.split('/articles/doi/')[1] ?? '').toLowerCase();

/**
 * Mocks the Third Iron and Unpaywall APIs so the buttons depend only on the test's data.
 * Every DOI gets `article` unless `articlesByDoi` lists it, so the record only needs to be an
 * article. `COVER_URL` is answered with a small image, so a cover test loads nothing external.
 */
export async function mockThirdIronApis(page: Page, opts: MockApisOptions = {}) {
  const article = opts.article ?? articleResponse();
  const journal = opts.journal ?? { data: [] };
  const byDoi = new Map(
    Object.entries(opts.articlesByDoi ?? {}).map(([doi, json]) => [doi.toLowerCase(), json])
  );

  await page.route(
    url => isThirdIron(url, '/articles/doi/'),
    route => route.fulfill({ json: byDoi.get(doiOf(route.request().url())) ?? article })
  );
  await page.route(
    url => isThirdIron(url, '/search'),
    route => route.fulfill({ json: journal })
  );
  await page.route(
    url => url.hostname === 'api.unpaywall.org',
    route => route.fulfill({ status: 404, json: {} })
  );
  await page.route(COVER_URL, route =>
    route.fulfill({ contentType: 'image/png', body: COVER_IMAGE_PNG })
  );
}
