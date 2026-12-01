import { RequireAdmin } from '../auth/RequireAdmin';
import { RequireStaff } from '../auth/RequireStaff';
import { AuditPage } from './AuditPage';
import { DashboardPage } from './DashboardPage';
import { UsersPage } from './UsersPage';

/** Dashboard: all staff. Users/roles and audit log: administrators only. */
export function DashboardRoute() {
  return (
    <RequireStaff>
      <DashboardPage />
    </RequireStaff>
  );
}

export function UsersRoute() {
  return (
    <RequireAdmin>
      <UsersPage />
    </RequireAdmin>
  );
}

export function AuditRoute() {
  return (
    <RequireAdmin>
      <AuditPage />
    </RequireAdmin>
  );
}
