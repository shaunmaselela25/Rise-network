import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { RequireAuth } from './RequireAuth';
import { useAuth } from './authContext';

/** Hides admin-only screens. Usability only — the database enforces the admin role. */
export function RequireAdmin({ children }: { children: ReactNode }) {
  return (
    <RequireAuth>
      <AdminOnly>{children}</AdminOnly>
    </RequireAuth>
  );
}

function AdminOnly({ children }: { children: ReactNode }) {
  const { roles } = useAuth();
  if (!roles.includes('admin')) {
    return (
      <div className="container prose">
        <h1>Not authorised</h1>
        <p>This page is only available to RISE NETWORK administrators.</p>
        <p>
          <Link to="/staff">Back to staff tools</Link>
        </p>
      </div>
    );
  }
  return <>{children}</>;
}
