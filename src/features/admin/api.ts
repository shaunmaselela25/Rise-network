import type { Database } from '../../lib/database.types';
import { toUserFacing, UserFacingError } from '../../lib/errors';
import { getSupabase, type RiseSupabaseClient } from '../../lib/supabase';

type Public = Database['public'];
export type AppRole = Public['Enums']['app_role'];
export type AdminUser = Public['Functions']['admin_list_users']['Returns'][number];
export type AuditEntry = Public['Tables']['audit_logs']['Row'];

function client(): RiseSupabaseClient {
  const supabase = getSupabase();
  if (!supabase) throw new UserFacingError('Admin tools are not available right now.');
  return supabase;
}

export interface DashboardStats {
  published_active: number;
  published_closed: number;
  closing_14_days: number;
  pending_review: number;
  changes_requested: number;
  needs_recheck: number;
  open_reports: number;
  members: number;
  saved_total: number;
  learning_published: number;
  careers_published: number;
  by_type: Record<string, number>;
  generated_at: string;
}

export async function getDashboardStats(): Promise<DashboardStats> {
  const { data, error } = await client().rpc('admin_dashboard_stats');
  if (error) throw toUserFacing(error, 'We could not load the dashboard.');
  return data as unknown as DashboardStats;
}

export async function listUsers(search: string, page: number): Promise<AdminUser[]> {
  const { data, error } = await client().rpc('admin_list_users', {
    ...(search ? { search } : {}),
    page_number: page,
  });
  if (error) throw toUserFacing(error, 'We could not load users.');
  return data;
}

export async function setUserRole(userId: string, role: AppRole, grant: boolean): Promise<void> {
  const { error } = await client().rpc('set_user_role', {
    target_user: userId,
    target_role: role,
    should_have: grant,
  });
  if (error) {
    // Messages from set_user_role are written for administrators (42501 rule refusals).
    if (error.code === '42501' && error.message) throw new UserFacingError(error.message);
    throw toUserFacing(error, 'We could not change this role.');
  }
}

export const AUDIT_PAGE_SIZE = 50;

export async function listAudit(
  entityType: string,
  page: number,
): Promise<{ items: AuditEntry[]; total: number }> {
  let query = client().from('audit_logs').select('*', { count: 'exact' });
  if (entityType) query = query.eq('entity_type', entityType);
  const from = (page - 1) * AUDIT_PAGE_SIZE;
  const { data, error, count } = await query
    .order('created_at', { ascending: false })
    .order('id', { ascending: false })
    .range(from, from + AUDIT_PAGE_SIZE - 1);
  if (error) throw toUserFacing(error, 'We could not load the audit log.');
  return { items: data, total: count ?? 0 };
}
