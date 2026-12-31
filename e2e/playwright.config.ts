import { defineConfig, devices } from '@playwright/test';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

// Settings live in e2e/.env (copy e2e/.env.example). Keep URLs out of the command line:
// zsh adds a backslash before ?, & and = when a URL is pasted there, which breaks the URL.
const envFile = join(__dirname, '.env');
if (existsSync(envFile)) {
  // process.loadEnvFile arrived in Node 20.12. Fail clearly instead of with a TypeError.
  if (typeof process.loadEnvFile !== 'function') {
    throw new Error(
      `The e2e tests need Node 20.12 or newer; this is Node ${process.versions.node}.`
    );
  }
  process.loadEnvFile(envFile);
}

const isCI = !!process.env['CI'];

// Slow the browser down only when you watch it: `--headed` on the command line (also via
// `npm run e2e:headed`). Headless runs, including CI, are never slowed. Override the delay
// with SLOWMO=<ms>. UI mode and the VS Code "show browser" option don't pass `--headed`, so
// set SLOWMO=<ms> for those.
//
// Playwright loads this config again in every worker process, and a worker's argv doesn't
// include the CLI flags. So the main process records the flag in an env var, which the workers
// it starts inherit.
if (process.argv.includes('--headed')) {
  process.env['E2E_HEADED'] = '1';
}
const headed = process.env['E2E_HEADED'] === '1';
const slowMoEnv = process.env['SLOWMO'];
const slowMo = slowMoEnv ? Number(slowMoEnv) : headed ? 500 : 0;
if (!Number.isFinite(slowMo) || slowMo < 0) {
  throw new Error(`SLOWMO must be a number of milliseconds, 0 or more. Got "${slowMoEnv}".`);
}

export default defineConfig({
  timeout: 60_000,
  expect: { timeout: 15_000 },
  forbidOnly: isCI,
  retries: isCI ? 1 : 0,
  // Playwright picks a worker count from the CPUs it sees, and a CI container can report the
  // host's CPUs rather than its own share. The CircleCI container has 2.
  workers: isCI ? 2 : undefined,
  // End a stuck CI run while Playwright can still write the report and complete the Qase run.
  globalTimeout: isCI ? 30 * 60_000 : 0,
  reporter: [
    ['list'],
    ['html', { open: 'never', outputFolder: 'playwright-report' }],
    [
      'playwright-qase-reporter',
      {
        // Reporting is opt-in: only `npm run e2e:qase` sets QASE_MODE=testops. Every other
        // run (other npm scripts, bare `npx playwright test`, the VS Code extension) stays off,
        // even when the token is set in e2e/.env.
        mode: process.env.QASE_MODE ?? 'off',
        testops: {
          api: {
            token: process.env.QASE_PLAYWRIGHT_PRIMO_API_TOKEN,
          },
          project: 'PRIMONDE',
          run: {
            complete: true,
          },
          batch: {
            size: 100,
          },
        },
        framework: {
          browser: {
            addAsParameter: true,
            parameterName: 'Browser',
          },
          markAsFlaky: true,
        },
      },
    ],
  ],
  outputDir: 'test-results',
  use: {
    // Requests made by a service worker skip page.route(). Blocking service workers makes
    // sure the Primo config request and the Third Iron API calls pass through our routes.
    serviceWorkers: 'block',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      testDir: './tests',
      use: { ...devices['Desktop Chrome'], launchOptions: { slowMo } },
    },
    // Diagnostic run with `npm run e2e:discover`. Not part of the regular suite.
    { name: 'discovery', testDir: './tools', use: { ...devices['Desktop Chrome'] } },
  ],
});
