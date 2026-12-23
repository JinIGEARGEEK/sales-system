import { defineConfig, devices } from '@playwright/test'

// End-to-end smoke tests (e2e/*.e2e.ts; not *.spec.ts, so Vitest doesn't
// pick them up). They run against the production build (`pnpm build`
// first) with every /api/v1/* call answered by fixtures inside the test
// (see e2e/support.ts), so no backend or database is needed.
// Not 3000/3100, which other local apps commonly take.
const PORT = Number(process.env.E2E_PORT || 3917)

function e2eWorkers (value: string | undefined): number | string | undefined {
  if (!value) return undefined
  if (value.endsWith('%')) return value
  const count = Number(value)
  return Number.isInteger(count) && count > 0 ? count : undefined
}

export default defineConfig({
  testDir: './e2e',
  testMatch: '**/*.e2e.ts',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  // One retry locally too: on a loaded machine (other builds, several
  // sessions) an assertion occasionally times out while the page is only
  // slow. A test that passes on retry is reported as "flaky", not passed, so
  // a real breakage (fails twice) still fails the run.
  retries: 1,
  // E2E_WORKERS caps parallel browsers (e.g. E2E_WORKERS=2 on a busy laptop,
  // or a share of the cores like E2E_WORKERS=50%); unset = Playwright's
  // default (half the CPU cores). Env vars are strings and Playwright only
  // takes a number or a "N%" string, so a plain count is converted.
  workers: e2eWorkers(process.env.E2E_WORKERS),
  // 15s, not Playwright's 5s: the first render of a page (the production
  // SPA booting, then its fixture requests) passed 5s, then 10s, with several
  // workers on a busy machine (load 30-65 on 8 cores), while the page was
  // only slow, not broken.
  expect: { timeout: 15_000 },
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: 'retain-on-failure',
    // This codebase's test hooks are data-cy (see CLAUDE.md), not data-testid.
    testIdAttribute: 'data-cy',
    locale: 'en-US',
    ...devices['Desktop Chrome'],
    viewport: { width: 1600, height: 1000 },
    // Optional: point at an already-installed Chromium instead of
    // `playwright install chromium` (handy offline / on locked-down laptops).
    launchOptions: process.env.PLAYWRIGHT_CHROMIUM_PATH
      ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH }
      : {},
  },
  webServer: {
    command: 'node .output/server/index.mjs',
    url: `http://localhost:${PORT}`,
    env: { PORT: String(PORT) },
    // Never reuse whatever already answers on the port: it may be another app,
    // and every test would then run against it. A busy port fails the run.
    reuseExistingServer: false,
    timeout: 60_000,
  },
})
