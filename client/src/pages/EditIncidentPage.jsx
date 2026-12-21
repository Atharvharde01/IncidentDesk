import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { AlertCircle, FileSearch, Info, Lock, ShieldAlert } from 'lucide-react';
import { toast } from 'sonner';
import IncidentForm from '../components/incidents/IncidentForm';
import Button from '../components/ui/Button';
import Card from '../components/ui/Card';
import EmptyState from '../components/ui/EmptyState';
import ErrorState from '../components/ui/ErrorState';
import { PageTransition } from '../components/ui/MotionPrimitives';
import PageHeader from '../components/ui/PageHeader';
import Skeleton from '../components/ui/Skeleton';
import { useAuth } from '../context/AuthContext';
import { fetchIncidentById, updateIncidentRequest } from '../services/incidentService';
import { fetchAssignees } from '../services/userService';

function EditIncidentPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();

  const [incident, setIncident] = useState(null);
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [serverError, setServerError] = useState('');
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    let active = true;

    Promise.all([fetchIncidentById(id), fetchAssignees().catch(() => ({ data: { users: [] } }))])
      .then(([incidentRes, usersRes]) => {
        if (!active) return;
        setIncident(incidentRes?.data?.incident || null);
        setUsers(usersRes?.data?.users || []);
        setError('');
        setNotFound(false);
      })
      .catch((err) => {
        if (!active) return;
        if (err.status === 404 || err.status === 400) {
          setNotFound(true);
          setError('');
        } else {
          setError(err.message || 'Unable to load incident for editing.');
        }
      })
      .finally(() => {
        if (active) {
          setLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [id, reloadTick]);

  const handleRetry = () => {
    setLoading(true);
    setError('');
    setNotFound(false);
    setReloadTick((prev) => prev + 1);
  };

  if (loading) {
    return (
      <PageTransition>
        <PageHeader title="Edit Incident" backTo="/incidents" backLabel="Back to Incidents" />
        <div className="id-form-container">
          <Card padded>
            <div className="d-flex flex-column gap-3">
              <Skeleton width="35%" height="18px" />
              <Skeleton width="100%" height="42px" />
              <Skeleton width="100%" height="42px" />
              <Skeleton width="100%" height="120px" />
            </div>
          </Card>
        </div>
      </PageTransition>
    );
  }

  if (notFound || (!error && !incident)) {
    return (
      <PageTransition>
        <PageHeader title="Incident Not Found" backTo="/incidents" backLabel="Back to Incidents" />
        <Card>
          <EmptyState
            icon={FileSearch}
            title="Cannot edit a missing incident"
            description="The requested incident does not exist or may have been deleted."
            action={<Button to="/incidents">Return to Incidents</Button>}
          />
        </Card>
      </PageTransition>
    );
  }

  if (error) {
    return (
      <PageTransition>
        <PageHeader title="Edit Incident" backTo="/incidents" backLabel="Back to Incidents" />
        <Card>
          <ErrorState title="Could not load incident" description={error} onRetry={handleRetry} />
        </Card>
      </PageTransition>
    );
  }

  const isCreator = incident.createdBy?.id === user?.id;
  const isLockedByStatus = incident.status === 'Resolved' || incident.status === 'Closed';

  if (isLockedByStatus) {
    return (
      <PageTransition>
        <PageHeader
          title="Edit Incident"
          subtitle={incident.title}
          backTo={`/incidents/${incident.id}`}
          backLabel="Back to Incident Details"
        />
        <Card>
          <EmptyState
            icon={Lock}
            title={`Editing is locked for ${incident.status} incidents`}
            description="Incident metadata cannot be edited after an incident becomes Resolved or Closed. Status progression and resolution notes belong to the incident workflow."
            action={
              <Button to={`/incidents/${incident.id}`} variant="primary">
                Return to Incident Details
              </Button>
            }
          />
        </Card>
      </PageTransition>
    );
  }

  if (!isCreator) {
    return (
      <PageTransition>
        <PageHeader
          title="Edit Incident"
          subtitle={incident.title}
          backTo={`/incidents/${incident.id}`}
          backLabel="Back to Incident Details"
        />
        <Card>
          <EmptyState
            icon={ShieldAlert}
            title="Creator permission required"
            description={`Only the incident creator (${incident.createdBy?.name || 'owner'}) can edit incident details or assignment.`}
            action={
              <Button to={`/incidents/${incident.id}`} variant="primary">
                Return to Incident Details
              </Button>
            }
          />
        </Card>
      </PageTransition>
    );
  }

  const handleUpdate = async (payload) => {
    setSubmitting(true);
    setServerError('');

    const apiPayload = {
      title: payload.title,
      description: payload.description,
      affectedService: payload.affectedService,
      environment: payload.environment,
      severity: payload.severity,
      assignedTo: payload.assignedTo || null,
    };

    try {
      await updateIncidentRequest(incident.id, apiPayload);
      toast.success('Incident updated successfully.');
      navigate(`/incidents/${incident.id}`, { replace: true });
    } catch (err) {
      setServerError(err.message || 'Unable to update incident. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <PageTransition>
      <PageHeader
        title="Edit Incident"
        subtitle="Update permitted incident metadata and developer assignment."
        backTo={`/incidents/${incident.id}`}
        backLabel="Back to Incident Details"
      />

      <div className="id-form-container mb-4 d-flex flex-column gap-3">
        <div className="id-alert-banner id-alert-info">
          <Info size={17} style={{ flexShrink: 0, marginTop: '2px' }} aria-hidden="true" />
          <div style={{ fontSize: '0.8125rem', lineHeight: 1.5 }}>
            Status transitions, resolution notes, and lifecycle timestamps (<code>resolvedAt</code>,{' '}
            <code>closedAt</code>) are managed through the workflow on the Incident Details page.
          </div>
        </div>

        {serverError ? (
          <div className="id-alert-banner id-alert-danger" role="alert">
            <AlertCircle size={18} style={{ flexShrink: 0, marginTop: '2px' }} aria-hidden="true" />
            <div style={{ fontSize: '0.84rem', lineHeight: 1.5 }}>{serverError}</div>
          </div>
        ) : null}
      </div>

      <IncidentForm
        initialValues={{
          title: incident.title,
          description: incident.description,
          affectedService: incident.affectedService,
          environment: incident.environment,
          severity: incident.severity,
          assignedTo: incident.assignedTo?.id || '',
        }}
        users={users}
        submitLabel={submitting ? 'Saving Changes...' : 'Save Changes'}
        cancelTo={`/incidents/${incident.id}`}
        submitting={submitting}
        onSubmit={handleUpdate}
      />
    </PageTransition>
  );
}

export default EditIncidentPage;
