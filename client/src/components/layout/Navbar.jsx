import { Link } from 'react-router-dom';
import { ShieldAlert } from 'lucide-react';
import StatusBadge from '../common/StatusBadge';

function Navbar() {
  return (
    <nav className="navbar navbar-expand-lg bg-white border-bottom sticky-top">
      <div className="container">
        <Link
          to="/"
          className="navbar-brand d-inline-flex align-items-center gap-2 fw-semibold text-dark"
        >
          <ShieldAlert size={22} className="text-primary" aria-hidden="true" />
          <span>IncidentDesk</span>
        </Link>

        <div className="d-flex align-items-center gap-2">
          <StatusBadge label="Milestone 1 – Foundation" variant="primary" />
        </div>
      </div>
    </nav>
  );
}

export default Navbar;
