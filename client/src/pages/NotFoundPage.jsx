import { ArrowLeft, Compass } from 'lucide-react';
import incidentDeskLogo from '../assets/incidentdesk-logo.svg';
import Button from '../components/ui/Button';
import { PageTransition } from '../components/ui/MotionPrimitives';

function NotFoundPage() {
  return (
    <PageTransition>
      <div
        className="d-flex flex-column align-items-center justify-content-center text-center px-3"
        style={{ minHeight: '78vh' }}
      >
        <img src={incidentDeskLogo} alt="IncidentDesk" className="id-brand-logo-img mb-4" />

        <div className="id-empty-icon mb-3" aria-hidden="true">
          <Compass size={26} />
        </div>

        <p
          style={{
            fontSize: '0.75rem',
            fontWeight: 700,
            textTransform: 'uppercase',
            letterSpacing: '0.08em',
            color: 'var(--id-accent)',
          }}
        >
          Error 404
        </p>
        <h1 className="id-page-title mt-1">Page not found</h1>
        <p className="id-empty-desc mt-2 mb-4">
          The route you requested does not exist in IncidentDesk. Return to your dashboard or browse
          workspace incidents.
        </p>

        <div className="d-flex flex-wrap justify-content-center gap-2">
          <Button to="/dashboard" leftIcon={ArrowLeft}>
            Back to Dashboard
          </Button>
          <Button to="/incidents" variant="outline">
            View Incidents
          </Button>
        </div>
      </div>
    </PageTransition>
  );
}

export default NotFoundPage;
