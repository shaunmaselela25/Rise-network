import { expect, test } from '@playwright/test';
import { expectNoA11yViolations } from './a11y';
import { createConfirmedUser, deleteUser, grantRole, serviceKey, signedInPage } from './helpers';

/** Phase 5 journey (FR-016, FR-017, FR-018) against the local stack. */

const runId = Date.now();
const userIds: string[] = [];
test.afterAll(async () => {
  for (const id of userIds) await deleteUser(id);
});

test('admin views dashboard, grants a role, and the change is audited', async ({ browser }) => {
  test.skip(!serviceKey, 'SUPABASE_SERVICE_ROLE_KEY is required for this journey');
  const adminEmail = `admin-${runId}@example.com`;
  const memberEmail = `promote-${runId}@example.com`;
  const memberName = `Promote Me ${runId}`;
  const adminId = await createConfirmedUser(adminEmail, `Admin ${runId}`);
  userIds.push(adminId);
  await grantRole(adminId, 'admin');
  userIds.push(await createConfirmedUser(memberEmail, memberName));

  // Member has no staff access yet.
  const member = await signedInPage(browser, memberEmail);
  await member.goto('/staff/dashboard');
  await expect(member.getByRole('heading', { name: 'Not authorised' })).toBeVisible();

  // Admin: dashboard with aggregate totals.
  const admin = await signedInPage(browser, adminEmail);
  await admin.goto('/staff');
  await admin.getByRole('link', { name: 'Dashboard' }).click();
  await expect(admin.getByText('Member accounts')).toBeVisible();
  await expectNoA11yViolations(admin, 'admin dashboard');

  // Admin grants the moderator role through the UI.
  await admin.goto('/staff');
  await admin.getByRole('link', { name: 'Users and roles' }).click();
  await admin.getByRole('searchbox', { name: /search by email or name/i }).fill(memberEmail);
  await admin.getByRole('button', { name: 'Search', exact: true }).click();
  const row = admin.getByRole('row', { name: new RegExp(memberName) });
  await expect(row).toBeVisible();
  await expectNoA11yViolations(admin, 'users and roles');
  admin.once('dialog', (dialog) => void dialog.accept());
  await row
    .getByRole('button', { name: new RegExp(`moderator role for ${memberName}`, 'i') })
    .click();
  await expect(
    admin.getByText(new RegExp(`moderator role given to ${memberName}`, 'i')),
  ).toBeVisible();
  await expect(
    row.getByRole('button', { name: new RegExp(`moderator role for ${memberName}`, 'i') }),
  ).toHaveAttribute('aria-pressed', 'true');

  // Admin cannot change their own roles (buttons disabled; the database also refuses).
  await admin.getByRole('searchbox', { name: /search by email or name/i }).fill(adminEmail);
  await admin.getByRole('button', { name: 'Search', exact: true }).click();
  const selfRow = admin.getByRole('row', { name: /\(you\)/ });
  for (const button of await selfRow.getByRole('button').all()) await expect(button).toBeDisabled();

  // The grant is in the audit log.
  await admin.goto('/staff/audit?entity=user_roles');
  await expect(
    admin.getByRole('row', { name: /grant_role.*Granted moderator/ }).first(),
  ).toBeVisible();
  await expectNoA11yViolations(admin, 'audit log');

  // The promoted member now has staff access after signing in again.
  const promoted = await signedInPage(browser, memberEmail);
  await expect(
    promoted.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Staff' }),
  ).toBeVisible();
  await promoted.goto('/staff/dashboard');
  await expect(promoted.getByRole('heading', { level: 1, name: 'Dashboard' })).toBeVisible();
  // Moderators still cannot manage roles.
  await promoted.goto('/staff/users');
  await expect(promoted.getByRole('heading', { name: 'Not authorised' })).toBeVisible();
});
