import { defineConfig } from '@playwright/test'
import { readFileSync } from 'node:fs'

/**
 * End-to-end tests (follow-up 14). They run against the staging Supabase
 * project only: the app is served in `--mode staging`, which reads
 * .env.staging.local (git-ignored). The test accounts' password is read from
 * that file into this process and never printed. e2e/fixtures.ts blocks any
 * request to the production database or the production image Worker.
 */
function loadEnv(file: string) {
  let text: string
  try { text = readFileSync(file, 'utf8') } catch { return }
  for (const line of text.split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/)
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^(['"])(.*)\1$/, '$2')
  }
}
loadEnv('.env.staging.local')

const PORT = 5174

export default defineConfig({
  testDir: 'e2e',
  // The paths share staging accounts (wallet balance, drafts): run them one at a time.
  workers: 1,
  fullyParallel: false,
  timeout: 90_000,
  expect: { timeout: 15_000 },
  reporter: [['list']],
  use: {
    baseURL: `http://localhost:${PORT}`,
    // The installed Chrome, so no browser download is needed.
    channel: 'chrome',
    locale: 'ar',
    viewport: { width: 1280, height: 900 },
    trace: 'retain-on-failure',
  },
  webServer: {
    command: `npx vite --mode staging --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: true,
    timeout: 120_000,
  },
})
