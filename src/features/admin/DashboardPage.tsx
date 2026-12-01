import { Link } from 'react-router';
import { LoadError, Loading } from '../../components/AsyncStates';
import { formatTimestamp } from '../../lib/dates';
import { useData } from '../../lib/errors';
import { usePageTitle } from '../../lib/usePageTitle';
import { opportunityTypeLabels, type OpportunityType } from '../opportunities/labels';
import { getDashboardStats, type DashboardStats } from './api';
import styles from './admin.module.css';

type StatKey = Exclude<keyof DashboardStats, 'by_type' | 'generated_at'>;

const tiles: { key: StatKey; label: string; link?: string; attention?: boolean }[] = [
  { key: 'pending_review', label: 'Waiting for review', link: '/moderation', attention: true },
  { key: 'open_reports', label: 'Open reports', link: '/moderation?tab=reports', attention: true },
  {
    key: 'needs_recheck',
    label: 'Published listings needing a recheck',
    link: '/moderation?tab=published',
    attention: true,
  },
  { key: 'published_active', label: 'Active published opportunities' },
  { key: 'closing_14_days', label: 'Closing in the next 14 days' },
  { key: 'published_closed', label: 'Closed, not yet archived' },
  { key: 'changes_requested', label: 'Waiting for submitter changes' },
  { key: 'members', label: 'Member accounts' },
  { key: 'saved_total', label: 'Saved opportunities (all members)' },
  { key: 'learning_published', label: 'Published learning resources' },
  { key: 'careers_published', label: 'Published career guides' },
];

export function DashboardPage() {
  usePageTitle('Dashboard');
  const result = useData(getDashboardStats, 'dashboard');

  return (
    <div className="container">
      <p>
        <Link to="/staff">← Staff</Link>
      </p>
      <h1>Dashboard</h1>
      <p>Totals only. No personal information is shown here.</p>
      {result.status === 'loading' && <Loading label="Loading dashboard…" />}
      {result.status === 'error' && <LoadError message={result.message} onRetry={result.reload} />}
      {result.status === 'ready' && (
        <>
          <ul className={styles.tiles}>
            {tiles.map((tile) => {
              const value = result.data[tile.key];
              const needsAttention = tile.attention && value > 0;
              return (
                <li
                  key={tile.key}
                  className={`${styles.tile} ${needsAttention ? styles.tileAttention : ''}`}
                >
                  <span className={styles.tileValue}>{value}</span>
                  <span className={styles.tileLabel}>
                    {tile.link ? <Link to={tile.link}>{tile.label}</Link> : tile.label}
                  </span>
                </li>
              );
            })}
          </ul>
          <section aria-labelledby="by-type-heading" style={{ marginTop: 'var(--space-6)' }}>
            <h2 id="by-type-heading">Active opportunities by type</h2>
            {Object.keys(result.data.by_type).length === 0 ? (
              <p>No active opportunities yet.</p>
            ) : (
              <table className={styles.table}>
                <caption className="visually-hidden">Active opportunities by type</caption>
                <thead>
                  <tr>
                    <th scope="col">Type</th>
                    <th scope="col">Count</th>
                  </tr>
                </thead>
                <tbody>
                  {Object.entries(result.data.by_type)
                    .sort((a, b) => b[1] - a[1])
                    .map(([type, count]) => (
                      <tr key={type}>
                        <td>{opportunityTypeLabels[type as OpportunityType] ?? type}</td>
                        <td>{count}</td>
                      </tr>
                    ))}
                </tbody>
              </table>
            )}
          </section>
          <p className={styles.muted}>Updated {formatTimestamp(result.data.generated_at)}</p>
        </>
      )}
    </div>
  );
}
