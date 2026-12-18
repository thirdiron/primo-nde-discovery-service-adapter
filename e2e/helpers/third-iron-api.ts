import type { Page, Route } from '@playwright/test';
import { articleResponse } from '../test-data/article';
import { COVER_IMAGE_PNG, COVER_URL } from '../test-data/journal';

/** How one library answers article lookups. Every field is optional. */
export type ArticleMock = {
  /** Response body. Defaults to the `articlesByDoi` entry for the DOI, then to `article`. */
  json?: object;
  /** HTTP status. Defaults to 200. */
  status?: number;
  /**
   * Milliseconds to wait before answering. Use a delay over 8000 to miss the add-on's max-wait,
   * after which it renders the campuses that have answered.
   */
  delayMs?: number;
};

/**
 * Article responses, most specific first: an `articlesByLibrary` entry's `json`, then the
 * `articlesByDoi` entry for the DOI, then `article`.
 */
export type MockApisOptions = {
  /** Article response for every library and DOI not listed below. Defaults to `articleResponse()`. */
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
  /**
   * Article mocks for particular library IDs, for multi-campus views: each campus looks the
   * record up against its own library. A library that isn't listed answers with 200 and no delay.
   */
  articlesByLibrary?: Record<string, ArticleMock>;
  /** Journal search response (GET /search?issns=). Defaults to no journals, `{ data: [] }`. */
  journal?: object;
};

/**
 * Hosts of the links the fixtures give the add-on to open: e2e.example.org for the PDF, article and
 * notice links, and browzine.com for BrowZine links, which keep realistic URLs. `mockApis()`
 * answers both with a blank page.
 */
const FIXTURE_LINK_HOSTS = ['e2e.example.org', 'browzine.com'];

const BLANK_PAGE = '<!doctype html><title>E2E fixture link</title>';

const isThirdIron = (url: URL, path: string) =>
  url.hostname === 'public-api.thirdiron.com' && url.pathname.includes(path);

/** The library ID in a Third Iron API path, /public/v1/libraries/{id}/... */
export const libraryIdOf = (url: string | URL) =>
  new URL(url).pathname.match(/\/libraries\/([^/]+)\//)?.[1] ?? '';

/**
 * The DOI in a Third Iron article lookup, /public/v1/libraries/{id}/articles/doi/{doi}, lower
 * case. The add-on URL-encodes the DOI, so its slash arrives as %2F.
 */
export const doiOf = (url: string | URL) =>
  decodeURIComponent(new URL(url).pathname.split('/articles/doi/')[1] ?? '').toLowerCase();

/**
 * Mocks the Third Iron and Unpaywall APIs so the buttons depend only on the test's data.
 * Every library and DOI gets `article` unless the options list it, so the record only needs to
 * be an article. `COVER_URL` is answered with a small image, and every other URL on
 * `FIXTURE_LINK_HOSTS` with a blank page, so a cover or click test loads nothing external.
 */
export async function mockThirdIronApis(page: Page, opts: MockApisOptions = {}) {
  const article = opts.article ?? articleResponse();
  const journal = opts.journal ?? { data: [] };
  const byDoi = new Map(
    Object.entries(opts.articlesByDoi ?? {}).map(([doi, json]) => [doi.toLowerCase(), json])
  );

  await page.route(
    url => isThirdIron(url, '/articles/doi/'),
    route => {
      const url = route.request().url();
      const mock = opts.articlesByLibrary?.[libraryIdOf(url)] ?? {};
      const json = mock.json ?? byDoi.get(doiOf(url)) ?? article;
      return fulfill(route, json, mock.status, mock.delayMs);
    }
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
  // A link the add-on opens in a new tab loads in another page, which page.route() doesn't
  // reach, so route these on the browser context. page.route() takes precedence, so the cover
  // image above still gets its image.
  await page.context().route(
    url => FIXTURE_LINK_HOSTS.includes(url.hostname),
    route => route.fulfill({ contentType: 'text/html', body: BLANK_PAGE })
  );
}

async function fulfill(route: Route, json: object, status = 200, delayMs = 0) {
  if (delayMs > 0) {
    await new Promise(resolve => setTimeout(resolve, delayMs));
  }
  try {
    await route.fulfill({ status, json });
  } catch (error) {
    // A delayed response can outlive the test's page. Nothing is waiting for it then.
    if (!route.request().frame().page().isClosed()) throw error;
  }
}
