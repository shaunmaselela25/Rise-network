import { defineConfig, devices } from '@playwright/test';

/**
 * Smoke tests against the deployed production site (no local server).
 * Required: PROD_BASE_URL, PROD_SUPABASE_URL, PROD_SUPABASE_ANON_KEY (public values).
 * Optional: PROD_SERVICE_ROLE_KEY — enables the signed-in journey (test account is created
 * through the Auth admin API and deleted afterwards). Held by the test process only.
 * See docs/DEPLOYMENT.md §8.
 */
for (const name of ['PROD_BASE_URL', 'PROD_SUPABASE_URL', 'PROD_SUPABASE_ANON_KEY']) {
  if (!process.env[name]) throw new Error(`${name} must be set to run production smoke tests`);
}

export default defineConfig({
  testDir: './e2e/production',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  expect: { timeout: 15_000 },
  reporter: 'list',
  use: {
    baseURL: process.env.PROD_BASE_URL,
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'desktop-chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'mobile-chromium', use: { ...devices['Pixel 7'] }, grep: /@mobile/ },
  ],
});
