import { expect, test, type Page } from '@playwright/test';
import { expectNoA11yViolations } from '../a11y';

/**
 * Production smoke tests (Phase 9 of the release process). Read-only except for the
 * signed-in journey, which creates one test account and removes it again.
 */

const supabaseUrl = process.env.PROD_SUPABASE_URL ?? '';
const anonKey = process.env.PROD_SUPABASE_ANON_KEY ?? '';
const serviceKey = process.env.PROD_SERVICE_ROLE_KEY ?? '';

/** Collects console errors and failed requests (e.g. CSP violations) for a page. */
function watchForErrors(page: Page) {
  const problems: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') problems.push(`console: ${message.text()}`);
  });
  page.on('pageerror', (error) => problems.push(`pageerror: ${error.message}`));
  page.on('requestfailed', (request) => {
    // Navigating away cancels in-flight requests; that is expected, not a failure.
    if (request.failure()?.errorText !== 'net::ERR_ABORTED') {
      problems.push(`requestfailed: ${request.url()} ${request.failure()?.errorText ?? ''}`);
    }
  });
  page.on('response', (response) => {
    if (response.status() >= 400) {
      problems.push(`http ${response.status()}: ${response.url()}`);
      if (process.env.SMOKE_TRACE)
        console.log(
          `[trace] ${response.status()} on page ${page.url()} <- ${response.request().method()} ${response.url()}`,
        );
    }
  });
  return problems;
}

test.describe('public site @mobile', () => {
  for (const [path, heading] of [
    ['/', /find legitimate opportunities/i],
    ['/opportunities', /^opportunities$/i],
    ['/learning', /^learning$/i],
    ['/careers', /^careers$/i],
    ['/about', /about rise network/i],
    ['/privacy', /privacy notice/i],
    ['/terms', /terms of use/i],
    ['/sign-in', /^sign in$/i],
    ['/register', /create an account/i],
  ] as const) {
    test(`${path} loads without errors`, async ({ page }) => {
      const problems = watchForErrors(page);
      const response = await page.goto(path);
      expect(response?.status()).toBe(200);
      await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible();
      await page.waitForLoadState('networkidle');
      expect(problems).toEqual([]);
    });
  }
});

test('directories reach the production database and show honest empty states', async ({ page }) => {
  const problems = watchForErrors(page);
  await page.goto('/opportunities');
  await expect(page.getByText(/opportunit(y|ies) found/)).toBeVisible();
  await expect(page.getByRole('alert')).toHaveCount(0);
  await expectNoA11yViolations(page, 'production opportunities directory');
  await page.goto('/learning');
  await expect(page.getByText(/resources? found/)).toBeVisible();
  await page.goto('/careers');
  await expect(page.getByRole('heading', { level: 1, name: 'Careers' })).toBeVisible();
  await expect(page.getByRole('alert')).toHaveCount(0);
  expect(problems).toEqual([]);
});

test('unknown listing and unknown page show not-found states', async ({ page }) => {
  await page.goto('/opportunities/does-not-exist');
  await expect(page.getByRole('heading', { name: /opportunity not found/i })).toBeVisible();
  await page.goto('/no-such-page');
  await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible();
});

test.describe('database access rules over the public API', () => {
  const headers = { apikey: anonKey, Authorization: `Bearer ${anonKey}` };

  test('anonymous visitors can read the public listing view', async ({ request }) => {
    const response = await request.get(
      `${supabaseUrl}/rest/v1/public_opportunities?select=id,title&limit=1`,
      { headers },
    );
    expect(response.status()).toBe(200);
  });

  for (const table of [
    'profiles',
    'user_roles',
    'audit_logs',
    'opportunities',
    'reports',
    'saved_opportunities',
  ]) {
    test(`anonymous visitors cannot read ${table}`, async ({ request }) => {
      const response = await request.get(`${supabaseUrl}/rest/v1/${table}?select=*&limit=1`, {
        headers,
      });
      expect([401, 403]).toContain(response.status());
    });
  }

  test('anonymous visitors cannot create opportunities', async ({ request }) => {
    const response = await request.post(`${supabaseUrl}/rest/v1/opportunities`, {
      headers: { ...headers, 'Content-Type': 'application/json' },
      data: {
        title: 'Smoke test should be rejected',
        summary: 'x',
        description: 'x',
        opportunity_type: 'other',
        category_code: 'general',
        provider_name: 'Nobody',
        source_url: 'https://example.org',
        status: 'published',
      },
    });
    expect([401, 403]).toContain(response.status());
  });

  test('anonymous visitors cannot call privileged functions', async ({ request }) => {
    const response = await request.post(`${supabaseUrl}/rest/v1/rpc/delete_my_account`, {
      headers: { ...headers, 'Content-Type': 'application/json' },
      data: {},
    });
    expect([401, 403, 404]).toContain(response.status());
  });

  test('password policy is enforced by production auth', async ({ request }) => {
    const response = await request.post(`${supabaseUrl}/auth/v1/signup`, {
      headers: { apikey: anonKey, 'Content-Type': 'application/json' },
      data: { email: `weak-${Date.now()}@example.com`, password: 'short1' },
    });
    expect(response.status()).toBe(422);
    expect(await response.text()).toMatch(/weak_password|at least 10/i);
  });
});

test.describe('signed-in member journey', () => {
  const email = `prod-smoke-${Date.now()}@example.com`;
  const password = 'ProdSmokeTest123';
  let userId = '';
  const admin = () => ({
    apikey: serviceKey,
    Authorization: `Bearer ${serviceKey}`,
    'Content-Type': 'application/json',
  });

  test.afterAll(async ({ request }) => {
    if (serviceKey && userId) {
      await request.delete(`${supabaseUrl}/auth/v1/admin/users/${userId}`, { headers: admin() });
    }
  });

  test('member signs in, edits profile, drafts and deletes a submission, deletes account', async ({
    page,
    request,
  }) => {
    test.skip(!serviceKey, 'PROD_SERVICE_ROLE_KEY not provided');
    const created = await request.post(`${supabaseUrl}/auth/v1/admin/users`, {
      headers: admin(),
      data: {
        email,
        password,
        email_confirm: true,
        user_metadata: {
          display_name: 'Production Smoke Test',
          age_confirmed: true,
          terms_version: '0.1-draft',
          privacy_version: '0.1-draft',
        },
      },
    });
    expect(created.status(), await created.text()).toBe(200);
    userId = ((await created.json()) as { id: string }).id;

    const problems = watchForErrors(page);
    await page.goto('/sign-in');
    await page.getByRole('textbox', { name: 'Email address' }).fill(email);
    await page.getByLabel('Password').fill(password);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page).toHaveURL(/\/account$/);

    // Profile created by the database sign-up hook; edits persist.
    const name = page.getByRole('textbox', { name: 'Name to display' });
    await expect(name).toHaveValue('Production Smoke Test');
    await name.fill('Production Smoke Test Edited');
    await page.getByRole('combobox', { name: 'Province' }).selectOption('gauteng');
    await page.getByRole('button', { name: 'Save profile' }).click();
    await expect(page.getByRole('status')).toContainText('profile has been saved');
    await page.reload();
    await expect(page.getByRole('textbox', { name: 'Name to display' })).toHaveValue(
      'Production Smoke Test Edited',
    );

    // Draft submission: written, listed, then deleted (never reaches the review queue).
    const title = `Production smoke draft ${Date.now()}`;
    await page.goto('/submit');
    await page.getByRole('textbox', { name: 'Title' }).fill(title);
    await page.getByRole('textbox', { name: 'Short summary' }).fill('Smoke test draft.');
    await page.getByRole('textbox', { name: 'Full description' }).fill('Smoke test draft.');
    await page.getByRole('combobox', { name: 'Type' }).selectOption('other');
    await page.getByRole('combobox', { name: 'Field' }).selectOption('general');
    await page.getByRole('textbox', { name: 'Organisation offering it' }).fill('Smoke Test');
    await page
      .getByRole('textbox', { name: /where did you find this information/i })
      .fill('https://example.org/smoke');
    await page.getByRole('button', { name: 'Save as draft' }).click();
    await expect(page).toHaveURL(/\/my-submissions\?saved=draft$/);
    const row = page.getByRole('row', { name: new RegExp(title) });
    await expect(row).toContainText('Draft');
    page.once('dialog', (dialog) => void dialog.accept());
    await row.getByRole('button', { name: /delete draft/i }).click();
    await expect(page.getByRole('row', { name: new RegExp(title) })).toHaveCount(0);

    // Not staff: no Staff link, moderation refused.
    await expect(
      page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Staff' }),
    ).toHaveCount(0);
    await page.goto('/moderation');
    await expect(page.getByRole('heading', { name: 'Not authorised' })).toBeVisible();

    // Account deletion through the UI.
    await page.goto('/account');
    await page.getByRole('checkbox', { name: /deleting my account is permanent/i }).check();
    await page.getByRole('button', { name: 'Delete my account' }).click();
    await expect(page).toHaveURL(/\/account-deleted$/);

    await page.goto('/sign-in');
    await page.getByRole('textbox', { name: 'Email address' }).fill(email);
    await page.getByLabel('Password').fill(password);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page.getByRole('alert')).toContainText('could not sign you in');
    // Expected responses, matched by URL:
    //  - 403 from /auth/v1/logout: signing out after deletion; the user no longer exists, and
    //    the client clears the local session regardless.
    //  - 400 from /auth/v1/token: the deliberately refused sign-in of the deleted account.
    // Generic "Failed to load resource" console lines duplicate the http entries above.
    const expected = [
      /^http 403: .*\/auth\/v1\/logout\?scope=local$/,
      /^http 400: .*\/auth\/v1\/token\?grant_type=password$/,
      /^console: Failed to load resource: the server responded with a status of (400|403)/,
    ];
    expect(problems.filter((p) => !expected.some((pattern) => pattern.test(p)))).toEqual([]);
    userId = '';
  });
});

test.describe('administration', () => {
  const stamp = Date.now();
  const adminEmail = `prod-smoke-admin-${stamp}@example.com`;
  const memberEmail = `prod-smoke-member-${stamp}@example.com`;
  const memberName = `Smoke Member ${stamp}`;
  const password = 'ProdSmokeTest123';
  const created: string[] = [];
  const admin = () => ({
    apikey: serviceKey,
    Authorization: `Bearer ${serviceKey}`,
    'Content-Type': 'application/json',
  });

  test.afterAll(async ({ request }) => {
    // Deleting the accounts also removes their roles (cascade).
    for (const id of created) {
      await request.delete(`${supabaseUrl}/auth/v1/admin/users/${id}`, { headers: admin() });
    }
  });

  test('admin sees the dashboard, manages a role, and the change is audited', async ({
    page,
    request,
  }) => {
    test.skip(!serviceKey, 'PROD_SERVICE_ROLE_KEY not provided');
    for (const [email, name] of [
      [adminEmail, `Smoke Admin ${stamp}`],
      [memberEmail, memberName],
    ]) {
      const response = await request.post(`${supabaseUrl}/auth/v1/admin/users`, {
        headers: admin(),
        data: {
          email,
          password,
          email_confirm: true,
          user_metadata: {
            display_name: name,
            age_confirmed: true,
            terms_version: '0.1-draft',
            privacy_version: '0.1-draft',
          },
        },
      });
      expect(response.status(), await response.text()).toBe(200);
      created.push(((await response.json()) as { id: string }).id);
    }
    const grant = await request.post(`${supabaseUrl}/rest/v1/user_roles`, {
      headers: { ...admin(), Prefer: 'return=minimal' },
      data: { user_id: created[0], role: 'admin' },
    });
    expect(grant.status(), await grant.text()).toBe(201);

    const problems = watchForErrors(page);
    await page.goto('/sign-in');
    await page.getByRole('textbox', { name: 'Email address' }).fill(adminEmail);
    await page.getByLabel('Password').fill(password);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page).toHaveURL(/\/account$/);

    await page.goto('/staff/dashboard');
    await expect(page.getByText('Member accounts')).toBeVisible();
    await expect(page.getByRole('alert')).toHaveCount(0);

    await page.goto(`/staff/users?q=${encodeURIComponent(memberEmail)}`);
    const row = page.getByRole('row', { name: new RegExp(memberName) });
    const moderatorButton = row.getByRole('button', {
      name: new RegExp(`moderator role for ${memberName}`, 'i'),
    });
    page.once('dialog', (dialog) => void dialog.accept());
    await moderatorButton.click();
    await expect(moderatorButton).toHaveAttribute('aria-pressed', 'true');
    page.once('dialog', (dialog) => void dialog.accept());
    await moderatorButton.click();
    await expect(moderatorButton).toHaveAttribute('aria-pressed', 'false');

    await page.goto('/staff/audit?entity=user_roles');
    await expect(
      page.getByRole('row', { name: /grant_role.*Granted moderator/ }).first(),
    ).toBeVisible();
    await expect(
      page.getByRole('row', { name: /revoke_role.*Revoked moderator/ }).first(),
    ).toBeVisible();
    expect(problems).toEqual([]);
  });
});
