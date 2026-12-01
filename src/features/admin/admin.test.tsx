import { screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeSession } from '../../test/mockSupabase';
import { createQueryClient } from '../../test/mockQuery';
import { renderRoute } from '../../test/renderRoute';
import { describeChange } from './auditFormat';

const mocks = vi.hoisted(() => ({ client: null as unknown }));
vi.mock('../../lib/supabase', () => ({ getSupabase: () => mocks.client }));

let client: ReturnType<typeof createQueryClient>;

const stats = {
  published_active: 4,
  published_closed: 1,
  closing_14_days: 2,
  pending_review: 3,
  changes_requested: 0,
  needs_recheck: 0,
  open_reports: 1,
  members: 12,
  saved_total: 9,
  learning_published: 5,
  careers_published: 2,
  by_type: { bursary: 3, internship: 1 },
  generated_at: '2026-12-01T08:00:00Z',
};

const users = [
  {
    id: '11111111-1111-1111-1111-111111111111',
    email: 'thandi@example.com',
    display_name: 'Thandi',
    roles: ['admin'],
    email_confirmed: true,
    created_at: '2026-11-01T08:00:00Z',
    last_sign_in_at: null,
  },
  {
    id: '22222222-2222-2222-2222-222222222222',
    email: 'sipho@example.com',
    display_name: 'Sipho',
    roles: [],
    email_confirmed: true,
    created_at: '2026-11-02T08:00:00Z',
    last_sign_in_at: null,
  },
];

function useClient(roles: string[]) {
  client = createQueryClient({
    session: fakeSession(),
    tables: { user_roles: { data: roles.map((role) => ({ role })), error: null } },
    rpc: (name) => {
      if (name === 'admin_dashboard_stats') return { data: stats, error: null };
      if (name === 'admin_list_users') return { data: users, error: null };
      return { data: null, error: null };
    },
  });
  mocks.client = client;
}

beforeEach(() => {
  vi.stubEnv('VITE_SUPABASE_URL', 'http://127.0.0.1:55321');
  vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'test-anon-key-test-anon-key');
});

describe('admin dashboard (FR-017)', () => {
  it('shows aggregate totals to staff and highlights items needing attention', async () => {
    useClient(['moderator']);
    renderRoute('/staff/dashboard');
    const pending = (await screen.findByRole('link', { name: 'Waiting for review' })).closest('li');
    expect(pending).toHaveTextContent('3');
    expect(screen.getByText('Member accounts').closest('li')).toHaveTextContent('12');
    expect(screen.getByRole('cell', { name: 'Bursary' })).toBeInTheDocument();
    expect(screen.queryByText(/@/)).not.toBeInTheDocument();
  });

  it('is not shown to members', async () => {
    useClient([]);
    renderRoute('/staff/dashboard');
    expect(await screen.findByRole('heading', { name: /not authorised/i })).toBeInTheDocument();
    expect(client.rpc).not.toHaveBeenCalledWith('admin_dashboard_stats');
  });
});

describe('users and roles (FR-016)', () => {
  it('is admin only: moderators are refused', async () => {
    useClient(['moderator']);
    renderRoute('/staff/users');
    expect(await screen.findByRole('heading', { name: /not authorised/i })).toBeInTheDocument();
    expect(client.rpc).not.toHaveBeenCalledWith('admin_list_users', expect.anything());
  });

  it('lets an admin grant a role after confirming, and never their own', async () => {
    useClient(['admin']);
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    const { user } = renderRoute('/staff/users');
    const siphoRow = (await screen.findByRole('cell', { name: 'Sipho' })).closest(
      'tr',
    ) as HTMLElement;
    await user.click(within(siphoRow).getByRole('button', { name: /moderator role for sipho/i }));
    expect(client.rpc).toHaveBeenCalledWith('set_user_role', {
      target_user: '22222222-2222-2222-2222-222222222222',
      target_role: 'moderator',
      should_have: true,
    });
    expect(await screen.findByText(/moderator role given to sipho/i)).toBeInTheDocument();

    // fakeSession() user id is 1111…: their own role buttons are disabled.
    const selfRow = screen.getByText('(you)').closest('tr') as HTMLElement;
    for (const button of within(selfRow).getAllByRole('button')) expect(button).toBeDisabled();
  });

  it('does nothing if the admin cancels the confirmation', async () => {
    useClient(['admin']);
    vi.spyOn(window, 'confirm').mockReturnValue(false);
    const { user } = renderRoute('/staff/users');
    const siphoRow = (await screen.findByRole('cell', { name: 'Sipho' })).closest(
      'tr',
    ) as HTMLElement;
    await user.click(
      within(siphoRow).getByRole('button', { name: /administrator role for sipho/i }),
    );
    expect(client.rpc).not.toHaveBeenCalledWith('set_user_role', expect.anything());
  });
});

describe('audit log (FR-018)', () => {
  it('is admin only', async () => {
    useClient(['moderator']);
    renderRoute('/staff/audit');
    expect(await screen.findByRole('heading', { name: /not authorised/i })).toBeInTheDocument();
  });

  it.each([
    [
      { action: 'grant_role', old_data: null, new_data: { role: 'moderator' }, note: null },
      'Granted moderator',
    ],
    [
      { action: 'revoke_role', old_data: { role: 'admin' }, new_data: null, note: null },
      'Revoked admin',
    ],
    [
      {
        action: 'update',
        old_data: { status: 'pending_review', title: 'A', updated_at: 1 },
        new_data: { status: 'published', title: 'A', updated_at: 2 },
        note: null,
      },
      'Status pending_review → published',
    ],
    [
      { action: 'update', old_data: { title: 'A' }, new_data: { title: 'B' }, note: null },
      'Changed: title',
    ],
    [
      { action: 'resolve_report', old_data: null, new_data: null, note: 'Fixed date' },
      'Fixed date',
    ],
  ])('summarises %o as "%s"', (entry, expected) => {
    expect(describeChange(entry)).toBe(expected);
  });
});
