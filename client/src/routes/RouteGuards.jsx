import { Navigate, Outlet, useLocation } from 'react-router-dom';
import incidentDeskLogo from '../assets/incidentdesk-logo.svg';
import { useAuth } from '../context/AuthContext';

export function SessionLoadingScreen() {
  return (
    <div
      className="d-flex flex-column align-items-center justify-content-center gap-3"
      style={{ minHeight: '100vh', background: 'var(--id-bg)', padding: '24px' }}
      role="status"
      aria-live="polite"
    >
      <img src={incidentDeskLogo} alt="IncidentDesk" className="id-brand-logo-img" />
      <div
        className="d-inline-flex align-items-center gap-2"
        style={{ color: 'var(--id-text-secondary)', fontSize: '0.875rem' }}
      >
        <span className="id-spinner" aria-hidden="true" />
        <span>Verifying session...</span>
      </div>
    </div>
  );
}

export function ProtectedRoute() {
  const { isAuthenticated, initializing } = useAuth();
  const location = useLocation();

  if (initializing) {
    return <SessionLoadingScreen />;
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  return <Outlet />;
}

export function PublicOnlyRoute() {
  const { isAuthenticated, initializing } = useAuth();

  if (initializing) {
    return <SessionLoadingScreen />;
  }

  if (isAuthenticated) {
    return <Navigate to="/dashboard" replace />;
  }

  return <Outlet />;
}
