import { Link, useSearchParams } from 'react-router';
import { LoadError, Loading } from '../../components/AsyncStates';
import { SelectField } from '../../components/form/Field';
import { useData } from '../../lib/errors';
import { usePageTitle } from '../../lib/usePageTitle';
import { AUDIT_PAGE_SIZE, listAudit } from './api';
import { describeChange } from './auditFormat';
import styles from './admin.module.css';

const ENTITY_TYPES = [
  { value: 'opportunities', label: 'Opportunities' },
  { value: 'user_roles', label: 'Roles' },
  { value: 'reports', label: 'Reports' },
  { value: 'profiles', label: 'Accounts' },
  { value: 'learning_resources', label: 'Learning resources' },
  { value: 'career_resources', label: 'Career guides' },
  { value: 'opportunity_categories', label: 'Opportunity categories' },
  { value: 'learning_categories', label: 'Learning categories' },
];

const timestamp = new Intl.DateTimeFormat('en-ZA', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'Africa/Johannesburg',
});

export function AuditPage() {
  usePageTitle('Audit log');
  const [searchParams, setSearchParams] = useSearchParams();
  const entity = ENTITY_TYPES.some((e) => e.value === searchParams.get('entity'))
    ? (searchParams.get('entity') as string)
    : '';
  const page = Math.max(1, Number(searchParams.get('page')) || 1);
  const result = useData(() => listAudit(entity, page), `${entity}|${page}`);
  const totalPages =
    result.status === 'ready' ? Math.max(1, Math.ceil(result.data.total / AUDIT_PAGE_SIZE)) : 1;

  return (
    <div className="container">
      <p>
        <Link to="/staff">← Staff</Link>
      </p>
      <h1>Audit log</h1>
      <p>
        A permanent record of important actions. Entries cannot be edited or deleted. Actors are
        shown by account ID; deleted accounts remain as IDs only.
      </p>
      <div className={styles.searchRow}>
        <SelectField
          label="Show"
          name="entity"
          showOptional={false}
          value={entity}
          placeholder="All records"
          options={ENTITY_TYPES}
          onChange={(event) =>
            setSearchParams(event.currentTarget.value ? { entity: event.currentTarget.value } : {})
          }
        />
      </div>
      {result.status === 'loading' && <Loading label="Loading audit log…" />}
      {result.status === 'error' && <LoadError message={result.message} onRetry={result.reload} />}
      {result.status === 'ready' && result.data.items.length === 0 && <p>No entries.</p>}
      {result.status === 'ready' && result.data.items.length > 0 && (
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <caption className="visually-hidden">Audit log entries, newest first</caption>
            <thead>
              <tr>
                <th scope="col">When</th>
                <th scope="col">Action</th>
                <th scope="col">Record</th>
                <th scope="col">Details</th>
                <th scope="col">Actor</th>
              </tr>
            </thead>
            <tbody>
              {result.data.items.map((entry) => (
                <tr key={entry.id}>
                  <td>{timestamp.format(new Date(entry.created_at))}</td>
                  <td>{entry.action}</td>
                  <td>
                    {entry.entity_type}
                    <br />
                    <code className={styles.muted}>{entry.entity_id.slice(0, 8)}</code>
                  </td>
                  <td>{describeChange(entry)}</td>
                  <td>
                    <code className={styles.muted}>
                      {entry.actor_id ? entry.actor_id.slice(0, 8) : 'system'}
                    </code>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {totalPages > 1 && (
        <nav aria-label="Pagination" className={styles.pagination}>
          {page > 1 ? (
            <Link
              className="button button--secondary"
              to={`?${new URLSearchParams({ ...(entity ? { entity } : {}), page: String(page - 1) })}`}
            >
              Newer<span className="visually-hidden"> entries</span>
            </Link>
          ) : (
            <span />
          )}
          <span>
            Page {page} of {totalPages}
          </span>
          {page < totalPages ? (
            <Link
              className="button button--secondary"
              to={`?${new URLSearchParams({ ...(entity ? { entity } : {}), page: String(page + 1) })}`}
            >
              Older<span className="visually-hidden"> entries</span>
            </Link>
          ) : (
            <span />
          )}
        </nav>
      )}
    </div>
  );
}
