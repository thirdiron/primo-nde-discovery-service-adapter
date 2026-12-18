import type { Page, Route } from '@playwright/test';
import { articleResponse } from '../test-data/article';

/** How one library answers article lookups. Every field is optional. */
export type ArticleMock = {
  /** Response body. Defaults to the `article` passed to mockThirdIronApis. */
  json?: object;
  /** HTTP status. Defaults to 200. */
  status?: number;
  /**
   * Milliseconds to wait before answering. Use a delay over 8000 to miss the add-on's max-wait,
   * after which it renders the campuses that have answered.
   */
  delayMs?: number;
};

export type MockApisOptions = {
  /** Article response for every library and DOI. Defaults to `articleResponse()`. */
  article?: object;
  /**
   * Article mocks for particular library IDs, for multi-campus views: each campus looks the
   * record up against its own library. A library that isn't listed gets `article`.
   */
  articlesByLibrary?: Record<string, ArticleMock>;
  /** Journal search response (GET /search?issns=). Defaults to no journals, `{ data: [] }`. */
  journal?: object;
};

const isThirdIron = (url: URL, path: string) =>
  url.hostname === 'public-api.thirdiron.com' && url.pathname.includes(path);

/** The library ID in a Third Iron API path, /public/v1/libraries/{id}/... */
export const libraryIdOf = (url: string | URL) =>
  new URL(url).pathname.match(/\/libraries\/([^/]+)\//)?.[1] ?? '';

/**
 * Mocks the Third Iron and Unpaywall APIs so the buttons depend only on the test's data.
 * Article responses are served for every DOI, so the record only needs to be an article.
 */
export async function mockThirdIronApis(page: Page, opts: MockApisOptions = {}) {
  const article = opts.article ?? articleResponse();
  const journal = opts.journal ?? { data: [] };

  await page.route(
    url => isThirdIron(url, '/articles/doi/'),
    route => {
      const mock = opts.articlesByLibrary?.[libraryIdOf(route.request().url())] ?? {};
      return fulfill(route, mock.json ?? article, mock.status, mock.delayMs);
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
