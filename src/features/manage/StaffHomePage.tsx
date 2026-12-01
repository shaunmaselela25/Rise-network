import { Link } from 'react-router';
import { usePageTitle } from '../../lib/usePageTitle';
import { useAuth } from '../auth/authContext';

export function StaffHomePage() {
  usePageTitle('Staff');
  const { roles } = useAuth();
  const isAdmin = roles.includes('admin');
  return (
    <div className="container prose">
      <h1>Staff</h1>
      <p>
        Tools for RISE NETWORK moderators and administrators. Every change is recorded in the audit
        log.
      </p>
      <ul>
        <li>
          <Link to="/staff/dashboard">Dashboard</Link> — totals: review queue, reports, listings
          that need rechecking, members and content.
        </li>
        <li>
          <Link to="/moderation">Moderation</Link> — review submitted opportunities, published
          listings and reports.
        </li>
        <li>
          <Link to="/staff/learning">Learning resources</Link> — add, edit, publish and archive
          learning resources.
        </li>
        <li>
          <Link to="/staff/careers">Career guides</Link> — add, edit, publish and archive career
          guidance.
        </li>
        {isAdmin && (
          <>
            <li>
              <Link to="/staff/users">Users and roles</Link> — give or remove moderator and
              administrator roles (administrators only).
            </li>
            <li>
              <Link to="/staff/audit">Audit log</Link> — read the permanent record of important
              actions (administrators only).
            </li>
          </>
        )}
      </ul>
    </div>
  );
}
