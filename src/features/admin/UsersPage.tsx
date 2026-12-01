import { useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router';
import { LoadError, Loading } from '../../components/AsyncStates';
import { TextField } from '../../components/form/Field';
import { FormStatus } from '../../components/form/FormStatus';
import { formatTimestamp } from '../../lib/dates';
import { errorMessage, useData } from '../../lib/errors';
import { usePageTitle } from '../../lib/usePageTitle';
import { useAuth } from '../auth/authContext';
import { listUsers, setUserRole, type AdminUser, type AppRole } from './api';
import styles from './admin.module.css';

const ROLES: { role: AppRole; label: string }[] = [
  { role: 'moderator', label: 'Moderator' },
  { role: 'admin', label: 'Administrator' },
];

export function UsersPage() {
  usePageTitle('Users and roles');
  const { session } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const search = (searchParams.get('q') ?? '').slice(0, 100);
  const page = Math.max(1, Number(searchParams.get('page')) || 1);
  const result = useData(() => listUsers(search, page), `${search}|${page}`);
  const [message, setMessage] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  function onSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const q = String(new FormData(event.currentTarget).get('q') ?? '').trim();
    setSearchParams(q ? { q } : {});
  }

  async function toggle(user: AdminUser, role: AppRole, grant: boolean) {
    const label = ROLES.find((r) => r.role === role)?.label ?? role;
    const confirmText = grant
      ? `Give ${user.display_name} the ${label} role?`
      : `Remove the ${label} role from ${user.display_name}?`;
    if (!window.confirm(confirmText)) return;
    setBusy(`${user.id}:${role}`);
    setMessage(null);
    try {
      await setUserRole(user.id, role, grant);
      setMessage({
        kind: 'success',
        text: grant
          ? `${label} role given to ${user.display_name}.`
          : `${label} role removed from ${user.display_name}.`,
      });
      result.reload();
    } catch (e) {
      setMessage({ kind: 'error', text: errorMessage(e) });
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="container">
      <p>
        <Link to="/staff">← Staff</Link>
      </p>
      <h1>Users and roles</h1>
      <p>
        Moderators review opportunities and reports and manage content. Administrators can also
        manage roles and read the audit log. Every change is recorded in the audit log. You cannot
        change your own roles.
      </p>
      <div aria-live="polite">
        {message && <FormStatus kind={message.kind}>{message.text}</FormStatus>}
      </div>
      <form
        key={search}
        onSubmit={onSearch}
        role="search"
        aria-label="Search users"
        className={styles.searchRow}
      >
        <TextField
          label="Search by email or name"
          name="q"
          type="search"
          maxLength={100}
          defaultValue={search}
          showOptional={false}
        />
        <button type="submit" className="button button--primary">
          Search
        </button>
      </form>
      {result.status === 'loading' && <Loading label="Loading users…" />}
      {result.status === 'error' && <LoadError message={result.message} onRetry={result.reload} />}
      {result.status === 'ready' && result.data.length === 0 && <p>No users found.</p>}
      {result.status === 'ready' && result.data.length > 0 && (
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <caption className="visually-hidden">User accounts and roles</caption>
            <thead>
              <tr>
                <th scope="col">Name</th>
                <th scope="col">Email</th>
                <th scope="col">Joined</th>
                <th scope="col">Roles</th>
              </tr>
            </thead>
            <tbody>
              {result.data.map((user) => {
                const isSelf = user.id === session?.user.id;
                return (
                  <tr key={user.id}>
                    <td>
                      {user.display_name}
                      {isSelf && <span className={styles.muted}> (you)</span>}
                    </td>
                    <td>
                      {user.email}
                      {!user.email_confirmed && (
                        <span className={styles.muted}> (not confirmed)</span>
                      )}
                    </td>
                    <td>{formatTimestamp(user.created_at)}</td>
                    <td>
                      <div className={styles.roleButtons}>
                        {ROLES.map(({ role, label }) => {
                          const has = user.roles.includes(role);
                          return (
                            <button
                              key={role}
                              type="button"
                              className={`button ${has ? 'button--primary' : 'button--secondary'}`}
                              aria-pressed={has}
                              aria-label={`${label} role for ${user.display_name}`}
                              disabled={isSelf || busy === `${user.id}:${role}`}
                              onClick={() => void toggle(user, role, !has)}
                            >
                              {label}
                            </button>
                          );
                        })}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {result.status === 'ready' && (page > 1 || result.data.length === 50) && (
        <nav aria-label="Pagination" className={styles.pagination}>
          {page > 1 ? (
            <Link
              className="button button--secondary"
              to={`?${new URLSearchParams({ ...(search ? { q: search } : {}), page: String(page - 1) })}`}
            >
              Previous<span className="visually-hidden"> page</span>
            </Link>
          ) : (
            <span />
          )}
          <span>Page {page}</span>
          {result.data.length === 50 ? (
            <Link
              className="button button--secondary"
              to={`?${new URLSearchParams({ ...(search ? { q: search } : {}), page: String(page + 1) })}`}
            >
              Next<span className="visually-hidden"> page</span>
            </Link>
          ) : (
            <span />
          )}
        </nav>
      )}
    </div>
  );
}
