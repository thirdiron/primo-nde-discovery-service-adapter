# LibKey add-on E2E tests

Playwright tests that run the LibKey add-on inside a real Primo NDE page and check which buttons it renders.

Most tests replace the add-on config that Primo delivers with a fixture and mock the Third Iron API. That way each test controls its own config and data, and nobody has to edit config.json in Alma between runs.

## Setup

The e2e tests need Node 20.12 or newer, because the config reads `e2e/.env` with `process.loadEnvFile`.

1. Install dependencies and the Playwright browser:
   ```bash
   npm install
   npm run e2e:install-browsers
   ```
2. Copy `e2e/.env.example` to `e2e/.env` and set `E2E_RECORD_URL`, `E2E_JOURNAL_RECORD_URL` and `E2E_SEARCH_URL`. Use full-record pages for an article with a DOI and for a journal with online availability, and a search results page with at least two such articles, all on a Primo view whose add-on configuration includes LibKey. The example file has working values for the sandbox view. To report results to Qase, run `npm run e2e:qase`.

   Paste the URL into the file, not on the command line. When a URL is pasted into a zsh command line, zsh adds a backslash before each `?`, `&` and `=`, which breaks it. The tests stop with a clear error if they see backslashes.

## Running

| Command                 | What it does                                                         |
| ----------------------- | -------------------------------------------------------------------- |
| `npm run e2e`           | Runs the suite headless                                              |
| `npm run e2e:headed`    | Runs the suite with a visible browser, slowed down (see below)       |
| `npm run e2e:ui`        | Opens Playwright's UI mode for picking, watching and debugging tests |
| `npm run e2e:report`    | Opens the HTML report from the last run                              |
| `npm run e2e:typecheck` | Type-checks the E2E code                                             |
| `npm run e2e:discover`  | Diagnostic: finds where Primo puts the add-on config (see below)     |
| `npm run e2e:qase`      | Runs the suite headless and reports the results to Qase              |

### Watching a test in slow motion

Runs are headless and full speed by default. When `--headed` is on the command line, the config adds a 500 ms delay (Playwright's `slowMo`) before each action, so you can follow what the test does. For example, to run one spec:

```bash
QASE_MODE=off npx playwright test tests/full-regression/article-button-logic/article-button-logic.spec.ts --project=chromium --headed
```

- Set `SLOWMO=<ms>` to change the delay, e.g. `SLOWMO=1000 npm run e2e:headed`. It also works for runs that don't pass `--headed`: UI mode (`npm run e2e:ui`) and the VS Code "show browser" option. In those, nothing is slowed unless you set it.
- `SLOWMO` must be a number of milliseconds, 0 or more. Anything else stops the run with an error.
- `--headed` and `SLOWMO` only affect the `chromium` project, not the `discovery` diagnostic (`npm run e2e:discover`).
- Headless runs, including CI, are never slowed unless `SLOWMO` is set.
- A slowed run can get close to the 60-second test timeout. Add `--timeout=0` if it does.
- Run from the repo root, add `--config=e2e/playwright.config.ts`. Without it, Playwright ignores `e2e/.env` and writes `test-results/` to the repo root.

Failed tests keep a trace and a screenshot under `e2e/test-results/`. Open a trace with `npx playwright show-trace <path-to-trace.zip>`.

### Empty records from the sandbox

The Primo sandbox sometimes answers the records request (`/primaws/rest/pub/pnxs`) with HTTP 200 and no records. The page then shows "Record cannot be displayed. This record may be restricted to signed-in or on-campus users only." The next load usually works.

The goto helpers check that response and, when it's empty, wait and reload, up to three times: after 5, 15 and 30 seconds. In a bad stretch the sandbox stays empty for a while, so reloading straight away rarely helps. Each reload prints an `[e2e] … reloading in N s` line and adds a `primo-empty-record-reloaded` annotation to the test, which the HTML report shows. A reload also extends the test's timeout by its wait plus 20 seconds, so a test can run past the usual 60 seconds. If all four loads come back empty, the test fails with "Primo returned no records for E2E_RECORD_URL on all 4 loads". That's a sandbox problem, not an add-on failure: run the test again later. The waits and the number of reloads are `RELOAD_DELAYS` in `helpers/goto-primo.ts`.

Only this case is retried. Playwright's own `retries` setting is unchanged, so other failures still fail on the first try.

## Running in CI

CircleCI runs the suite on `develop` every night at 10:00 UTC (it can start up to 10 minutes late) and reports the results to the PRIMONDE project in Qase. The `e2e` workflow in `.circleci/config.yml` does this. It's separate from `build-test-deploy`, so an e2e run never builds or deploys, and a failed one doesn't block a deploy.

The nightly run tests the add-on build that the sandbox view loads (`/staging`), with the tests from `develop`.

- **Schedule:** it's a schedule trigger in the CircleCI project settings, not in the config file. Change the time there.
- **Results:** the job's Artifacts tab has the HTML report (`playwright-report/index.html`) and `test-results/`, which holds a trace and a screenshot for each failed test. A run where every test passes has no traces. The Qase run is named "Nightly E2E run" or "On-demand E2E run", and its description links to the CircleCI job.
- **Failures:** a failed nightly run posts to the Slack channel that gets the deploy messages. On-demand runs don't post.
- **CI settings:** when `CI` is set, `playwright.config.ts` retries a failed test once, uses 2 workers, and stops the run after 30 minutes.

### Running it on demand

To rerun a nightly run, open its workflow in CircleCI and choose "Rerun workflow from start". To start a new run, on any branch that has the `e2e` workflow:

1. In CircleCI, open this project's pipelines and select **Trigger Pipeline**.
2. Pick the branch.
3. Add a boolean parameter named `run-e2e`, set to `true`. Without it, the pipeline runs `build-test-deploy` instead, which deploys.
4. Select **Run Pipeline**.

The branch decides which tests run, not which add-on build they test. That's still the build the view loads.

### CI variables

`e2e/.env` isn't used in CI. These are environment variables in the CircleCI project settings:

| Variable                          | Value                                                     |
| --------------------------------- | --------------------------------------------------------- |
| `E2E_RECORD_URL`                  | Same as in `.env.example`, without the surrounding quotes |
| `E2E_JOURNAL_RECORD_URL`          | Same as in `.env.example`, without the surrounding quotes |
| `E2E_SEARCH_URL`                  | Same as in `.env.example`, without the surrounding quotes |
| `QASE_PLAYWRIGHT_PRIMO_API_TOKEN` | The Qase API token, stored in the password manager        |

The Slack message uses the `slack-secrets` context, like the deploy jobs.

## How it works

The add-on gets its config from Alma by this path:

1. A library uploads config.json for a view in Alma.
2. When the page loads, Primo returns it in the view configuration response, `GET /primaws/rest/pub/configuration/vid/{vid}`, at `ndeAddons.LibKey.properties`. The same object's `url` is the add-on build the view loads.
3. The NDE shell passes those values into the add-on as `MODULE_PARAMETERS`, which `ConfigService` reads.

`useConfig()` intercepts the response in step 2, replaces `ndeAddons.LibKey.properties` with a fixture, and passes the response on. Everything after that point runs unchanged.

`mockApis()` answers the add-on's calls to the Third Iron API and Unpaywall with fixture data. Which buttons appear depends on the article data as much as on the config, so mock the APIs in every test except smoke tests.

Tests run against whichever add-on build the Primo view loads. That's set by the add-on URL in Alma, usually the /staging deploy. `useConfig(config, { addonUrl })` can point a run at a different build, but that option hasn't been tried yet.

## Layout

```
e2e/
  playwright.config.ts   Loads e2e/.env; "chromium" project runs tests/, "discovery" runs tools/
  helpers/               The `addon` fixture, locators, page loading, config swap and API mocks
  test-data/             Add-on configs, and Third Iron article and journal responses
  tests/
    smoke.spec.ts        Alma config and live data, no swap or mocks
    full-regression/     Everything else, one folder per Qase suite
  tools/                 Discovery diagnostic (`npm run e2e:discover`)
```

Folders under `full-regression/` mirror the Qase PRIMONDE suite tree, in lowercase kebab-case, leaving out its "Automation ReOrg" level. Each test has a `QaseID` annotation that links it to its Qase case, so to find the test for a case, search for its ID.

## Glossary

From largest to smallest, a test reaches the add-on's buttons through page → record → slot → container → buttons.

- **View:** a Primo NDE interface, named by the `vid` URL parameter (the sandbox uses `01COLSCHL_INST:LIBKEY_NDE_E2E_TEST`). Each view has its own add-on config in Alma.
- **Full record page:** Primo's page for one item (`/nde/fulldisplay`), opened by `gotoRecord()` and `gotoJournalRecord()`. It has one record.
- **Search results page:** Primo's results list (`/nde/search`), opened by `gotoSearch()`. It has one record per result.
- **Record:** one item on the page, in a Primo `nde-search-result-item-container` element. Records count from 0 in page order. The top-level `addon.*` locators are record 0, and `addon.record(i)` gives the same locators for record `i`.
- **Slot:** the element where the NDE shell puts the add-on's output for one record, `nde-online-availability-before-from-remote-0` (the number is the add-on's position). Every record has one, even when the add-on renders nothing into it. `addon.slot` is record 0's slot.
- **View option:** the `viewOption` config value that picks the button layout: `no-stack`, `single-stack` or `stack-plus-browzine`. No Stack renders `noStackContainer`, and the two stack options render `stackContainer`.
- **Cover slot:** the second element the NDE shell gives the add-on in each record, `nde-record-image-before-from-remote-0`, just before Primo's record image (`nde-record-image`). The add-on shows the journal cover there and hides Primo's image.
- **Stack:** the dropdown layout. It has a main button, a menu toggle (the arrow), and menu options. The menu opens in an overlay on `document.body`, outside the slot, so `stackMenuOptions` is found on the page rather than in a record.
- **Primo links:** Primo's own links, which the add-on can copy into its stack: Primo's availability button ("Available Online" or "Other online options", which leads to the Alma link resolver), Ex Libris Quick Links and Primo's Unpaywall links. They come from Primo's `nde-online-availability` element, which `addon.primoOnlineAvailability` finds.
- **Config swap:** `useConfig()` replacing the Alma config with a fixture from `test-data/addon-configs.ts`. The **swap guard** fails a passing test if the swap never happened.
- **Mocks:** `mockApis()` answering the add-on's Third Iron and Unpaywall API calls with fixture data, so the buttons depend only on the test.
- **Scenario:** a named, complete add-on config in `SCENARIOS`, such as `SCENARIOS.noStackPdfLinkDisabled`.

## Writing a test

Import `test` and `expect` from `helpers/test`. The `addon` fixture gives each test:

- `addon.mockApis({ article?, articlesByDoi?, articlesByLibrary?, journal? })` mocks the APIs, and answers the fixtures' links (on `e2e.example.org` and `browzine.com`) with a blank page. Call it before `gotoRecord()`. `article` is served for every library and DOI, and `journal` for every journal search (use `journalResponse()`). `articlesByDoi` overrides `article` for particular DOIs, for pages with several records such as search results. `articlesByLibrary` sets the response for particular library IDs, for multi-campus views, where each campus looks the record up against its own library. Each entry can set `json`, `status` and `delayMs`; an entry's `json` takes precedence over `articlesByDoi`.
- `addon.useConfig(config, { addonUrl? })` swaps the config. Call it before `gotoRecord()`.
- `addon.gotoRecord()` opens `E2E_RECORD_URL`; `addon.gotoJournalRecord()` opens `E2E_JOURNAL_RECORD_URL`; `addon.gotoSearch()` opens `E2E_SEARCH_URL`. Each reloads the page when the sandbox returns no records (see [Empty records from the sandbox](#empty-records-from-the-sandbox)).
- `addon.expectNewTab(locator, url)` clicks `locator`, waits for the new tab the click opens, and checks its URL. It returns the tab. The add-on opens external links with `window.open(url, '_blank')`, so use this for any click test. Call `mockApis()` first, so the tab loads a blank page instead of a real PDF, article or BrowZine page.
- Locators, all for the first record unless noted, grouped by where the element is on the page. Names start with their area, and plural names can match several elements.
  - The add-on's button slot:
    - `addon.slot`, `addon.noStackContainer`, `addon.stackContainer`
    - `addon.buttonLabels`: labels of the individual (non-stacked) buttons
    - `addon.stackMainButtons`: the visible main button of each stack, including a no-stack row's stack of Primo links
    - `addon.stackMenuToggle`: the arrow that opens a stack's menu
    - `addon.browzineButtons`: standalone BrowZine buttons (no-stack, and beside the stack in Stack + BrowZine), not BrowZine links inside a stack
    - `addon.rows`: the rows of buttons, one per campus in a multi-campus view
    - `addon.row(i)`: `buttonLabels`, `stackMainButtons`, `stackMenuToggle` and `browzineButtons` scoped to one row
  - The stack menu, which renders in an overlay at the end of `<body>`, outside every record:
    - `addon.stackMenuOptions`: items in the open stack menu
    - `addon.stackQuickLinks`: Primo's own direct links (Quick Links, Primo's Unpaywall links) copied into the stack or its menu
  - Primo's own elements in the record, outside the add-on's slots:
    - `addon.primoOnlineAvailability`: Primo's `nde-online-availability` element, which the add-on hides while it renders its buttons
    - `addon.primoRecordImage`: Primo's `nde-record-image`, which the add-on hides while it shows a journal cover
  - The cover slot:
    - `addon.coverSlot`: the slot itself
    - `addon.coverImage`: the journal cover the add-on shows
- On a search results page, `addon.record(i)` gives all of the locators above for record `i`, counting from 0, so `addon.record(1).buttonLabels` are the second result's buttons. The top-level locators are record 0.

For example, a campus whose article lookup is slower than the add-on's 8 s max-wait:

```ts
await addon.mockApis({ articlesByLibrary: { '333': { delayMs: 10_000 } } });
```

Or a click that opens the PDF in a new tab:

```ts
await addon.expectNewTab(addon.buttonLabels.filter({ hasText: LABELS.pdf }), ARTICLE.fullTextFile);
```

```ts
import { SCENARIOS } from '../test-data/addon-configs';
import { articleResponse } from '../test-data/article';
import { LABELS } from '../helpers/addon-locators';
import { test, expect } from '../helpers/test';

test('PDF link disabled falls back to the article link', async ({ addon }) => {
  await addon.mockApis({ article: articleResponse() });
  await addon.useConfig(SCENARIOS.noStackPdfLinkDisabled);
  await addon.gotoRecord();

  await expect(addon.buttonLabels.first()).toHaveText(LABELS.articleLink);
});
```

Guidelines:

- **Configs:** add a named scenario in `test-data/addon-configs.ts` built from `BASE_CONFIG`. Keep values as strings (`'true'`, not `true`), because that's how Primo sends them. `src/app/services/config.service.ts` shows what each key controls.
- **Multi-campus configs:** build them from `campusKeys(1)`, `campusKeys(2)` and `campusKeys(3)`, which give each campus's library ID, API key and label prefix keys. Pass a campus as the second argument to put it in another slot, e.g. `campusKeys(1, CAMPUSES[1])`. `CAMPUSES` holds the same values for assertions and for `articlesByLibrary`. These tests need an add-on build with multi-campus rows, so point `E2E_RECORD_URL` at a view that loads one.
- **Article data:** use `articleResponse({ ... })`. For example, `retractionNoticeUrl`, `expressionOfConcernNoticeUrl`, `problematicJournalArticleNoticeUrl` and `documentDeliveryFulfillmentUrl` drive the alert and delivery buttons. The field types come from `src/app/types/tiData.types.ts`.
- **Several records:** on a search results page, give each record its own response with `articlesByDoi`, keyed by the DOI as Primo shows it. A DOI that isn't listed gets `article`. `E2E_SEARCH_URL`'s two DOIs are in `.env.example`.
- **Covers:** the fixture journal's cover URL contains "default", which the add-on treats as a placeholder and hides. To show a cover, set `coverImageUrl: COVER_URL`: `journalResponse({ coverImageUrl: COVER_URL })` on a journal record, or `articleResponse({}, { coverImageUrl: COVER_URL })` on an article record, which takes its cover from the included journal. `COVER_URL` is in `test-data/journal.ts`; `mockApis()` serves a small image for it, so nothing external loads. Check `addon.coverImage` is visible and `addon.primoRecordImage` is hidden.
- **Links:** fixture links that open a page (`fullTextFile`, `contentLocation`, notice URLs) go on `e2e.example.org`, and BrowZine links on `browzine.com`, so `mockApis()` gives them a blank page. A link on any other host would load for real.
- **Button logic:** the order in which buttons are chosen is in `src/app/services/button-info.service.ts`. For example, "Read Article" only appears next to "Download PDF" when `showFormatChoice` is on.
- **Labels:** views can rename buttons in Alma. One sandbox view shows "View Article" instead of "Read Article". Match labels through `LABELS` so there's one place to adjust.
- **The swap guard:** if a test calls `useConfig()` but Primo's config request is never intercepted, the test fails with "Primo configuration request was never intercepted". Otherwise it would quietly test the Alma config.

## When Primo changes

The config location is part of Primo's undocumented API. If a release moves it, tests that use `useConfig()` fail with an error that mentions `ndeAddons.LibKey`. To find the new location:

1. Run `npm run e2e:discover`. It prints each response that carries the add-on's parameters, where they sit in the body, how values are written, and which add-on build loaded.
2. Update `CONFIG_REQUEST` and the property path in `helpers/route-addon-config.ts`.

Matching bodies are saved to `e2e/discovery-output/` (gitignored) with the API key redacted. They still contain the institution's config, so don't share them outside the team.

If every goto helper fails with "Primo's records request (/primaws/rest/pub/pnxs) never came", Primo has changed how it requests records. Update `RECORDS_REQUEST` in `helpers/goto-primo.ts`, and check that an empty answer still has `"docs": []`.

If the parameters stop arriving as JSON, response swapping can't work. The fallback is a test-only config override built into the add-on. Ask the add-on developers about it.

## Not covered yet

- Expression of concern, problematic journal, Unpaywall, document delivery and link resolver scenarios
- Journal cover cases (COV). The harness supports them through `COVER_URL`, `addon.coverImage` and `addon.primoRecordImage`.
