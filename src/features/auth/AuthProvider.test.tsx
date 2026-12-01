import { act, render, screen } from '@testing-library/react';
import type { Session } from '@supabase/supabase-js';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeSession } from '../../test/mockSupabase';
import { AuthProvider } from './AuthProvider';
import { useAuth } from './authContext';

const mocks = vi.hoisted(() => ({ client: null as unknown }));
vi.mock('../../lib/supabase', () => ({ getSupabase: () => mocks.client }));

function Status() {
  const { status } = useAuth();
  return <p data-testid="status">{status}</p>;
}

beforeEach(() => {
  vi.stubEnv('VITE_SUPABASE_URL', 'http://127.0.0.1:55321');
  vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'test-anon-key-test-anon-key');
});

describe('AuthProvider', () => {
  it('a slow "signed in" update cannot overwrite a newer "signed out" update (regression)', async () => {
    let listener: (event: string, session: Session | null) => void = () => {};
    let releaseRoles: (value: { data: { role: string }[]; error: null }) => void = () => {};
    const rolesQuery = {
      select: () => rolesQuery,
      eq: () =>
        new Promise((resolve) => {
          releaseRoles = resolve;
        }),
    };
    mocks.client = {
      auth: {
        getSession: () => Promise.resolve({ data: { session: null } }),
        onAuthStateChange: (callback: typeof listener) => {
          listener = callback;
          return { data: { subscription: { unsubscribe: vi.fn() } } };
        },
      },
      from: () => rolesQuery,
    };

    render(
      <AuthProvider>
        <Status />
      </AuthProvider>,
    );
    expect(await screen.findByText('signed_out')).toBeInTheDocument();

    vi.useFakeTimers();
    // 1. Signed-in event arrives; its role lookup is still pending.
    act(() => listener('SIGNED_IN', fakeSession()));
    await act(async () => {
      await vi.runAllTimersAsync();
    });
    // 2. Signed-out event arrives and completes immediately.
    act(() => listener('SIGNED_OUT', null));
    await act(async () => {
      await vi.runAllTimersAsync();
    });
    // 3. The stale role lookup finally resolves.
    await act(async () => {
      releaseRoles({ data: [{ role: 'moderator' }], error: null });
      await vi.runAllTimersAsync();
    });
    vi.useRealTimers();

    expect(screen.getByTestId('status')).toHaveTextContent('signed_out');
  });
});
