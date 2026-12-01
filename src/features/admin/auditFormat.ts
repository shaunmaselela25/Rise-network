import type { AuditEntry } from './api';

/** A short, human-readable summary of what changed (field names only for updates). */
export function describeChange(
  entry: Pick<AuditEntry, 'action' | 'old_data' | 'new_data' | 'note'>,
): string {
  if (entry.note) return entry.note;
  const before = (entry.old_data ?? {}) as Record<string, unknown>;
  const after = (entry.new_data ?? {}) as Record<string, unknown>;
  if (entry.action === 'grant_role') return `Granted ${String(after.role ?? '')}`;
  if (entry.action === 'revoke_role') return `Revoked ${String(before.role ?? '')}`;
  if (entry.action === 'update') {
    const changed = Object.keys(after).filter(
      (key) =>
        key !== 'updated_at' &&
        key !== 'search_vector' &&
        JSON.stringify(after[key]) !== JSON.stringify(before[key]),
    );
    if ('status' in after && before.status !== after.status) {
      return `Status ${String(before.status)} → ${String(after.status)}${changed.length > 1 ? ` (and ${changed.length - 1} other fields)` : ''}`;
    }
    return changed.length ? `Changed: ${changed.join(', ')}` : 'No visible changes';
  }
  if (entry.action === 'insert')
    return `Created ${String(after.title ?? after.label ?? '')}`.trim();
  if (entry.action === 'delete')
    return `Deleted ${String(before.title ?? before.label ?? '')}`.trim();
  return entry.action;
}
