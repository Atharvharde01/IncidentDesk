import { useState } from 'react';
import { Activity, CheckCircle2, Layers, Server, XCircle } from 'lucide-react';
import StatusBadge from '../components/common/StatusBadge';
import { checkApiHealth } from '../services/healthService';

function HomePage() {
  const [healthState, setHealthState] = useState({
    status: 'idle',
    data: null,
    error: null,
  });

  const handleCheckHealth = async () => {
    setHealthState({ status: 'loading', data: null, error: null });
    try {
      const data = await checkApiHealth();
      setHealthState({ status: 'success', data, error: null });
    } catch (error) {
      setHealthState({ status: 'error', data: null, error: error.message });
    }
  };

  return (
    <div className="container">
      <section className="bg-white id-card p-4 p-md-5 shadow-sm mb-4">
        <div className="d-flex flex-wrap align-items-center justify-content-between gap-3 mb-3">
          <StatusBadge label="Cloud Incident Management" variant="light" icon={Layers} />
          <span className="text-muted small">Foundation Workspace Ready</span>
        </div>

        <h1 className="display-6 fw-bold mb-3">IncidentDesk</h1>
        <p className="lead text-secondary mb-4">
          A lightweight, maintainable cloud incident management platform built for development teams
          to report, track, manage, and resolve software incidents.
        </p>

        <div className="d-flex flex-wrap align-items-center gap-3">
          <button
            type="button"
            className="btn btn-primary d-inline-flex align-items-center gap-2"
            onClick={handleCheckHealth}
            disabled={healthState.status === 'loading'}
          >
            <Activity size={18} aria-hidden="true" />
            <span>{healthState.status === 'loading' ? 'Checking API...' : 'Check API Health'}</span>
          </button>

          {healthState.status === 'success' && (
            <StatusBadge label={healthState.data.message} variant="success" icon={CheckCircle2} />
          )}

          {healthState.status === 'error' && (
            <StatusBadge
              label={`API unreachable: ${healthState.error}`}
              variant="danger"
              icon={XCircle}
            />
          )}
        </div>

        {healthState.status === 'success' && (
          <div className="mt-3 text-muted small">
            Last verified: <code>{healthState.data.timestamp}</code>
          </div>
        )}
      </section>

      <section className="row g-4">
        <div className="col-md-6">
          <div className="card id-card h-100 shadow-sm">
            <div className="card-body p-4">
              <div className="d-flex align-items-center gap-2 mb-2 text-primary">
                <Layers size={20} aria-hidden="true" />
                <h2 className="h5 mb-0">Frontend Foundation</h2>
              </div>
              <p className="text-secondary mb-0">
                React, Vite, React Router DOM, Bootstrap 5, Lucide icons, and a centralised Axios
                API client are configured and ready for upcoming dashboard and incident modules.
              </p>
            </div>
          </div>
        </div>

        <div className="col-md-6">
          <div className="card id-card h-100 shadow-sm">
            <div className="card-body p-4">
              <div className="d-flex align-items-center gap-2 mb-2 text-primary">
                <Server size={20} aria-hidden="true" />
                <h2 className="h5 mb-0">Backend API Foundation</h2>
              </div>
              <p className="text-secondary mb-0">
                Express (ES Modules) with Helmet, CORS, Morgan, centralised error handling, and the{' '}
                <code>/api/health</code> endpoint. Database and authentication will be introduced in
                subsequent milestones.
              </p>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}

export default HomePage;
