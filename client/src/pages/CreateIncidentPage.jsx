import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertCircle } from 'lucide-react';
import { toast } from 'sonner';
import IncidentForm from '../components/incidents/IncidentForm';
import { PageTransition } from '../components/ui/MotionPrimitives';
import PageHeader from '../components/ui/PageHeader';
import { createIncidentRequest } from '../services/incidentService';
import { fetchAssignees } from '../services/userService';

function CreateIncidentPage() {
  const navigate = useNavigate();
  const [users, setUsers] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [serverError, setServerError] = useState('');

  useEffect(() => {
    let active = true;
    fetchAssignees()
      .then((res) => {
        if (active) {
          setUsers(res?.data?.users || []);
        }
      })
      .catch(() => {
        // Incident creation still works cleanly with Unassigned if assignees list fails
      });
    return () => {
      active = false;
    };
  }, []);

  const handleCreate = async (payload) => {
    setSubmitting(true);
    setServerError('');

    const apiPayload = {
      title: payload.title,
      description: payload.description,
      affectedService: payload.affectedService,
      environment: payload.environment,
      severity: payload.severity,
      ...(payload.assignedTo ? { assignedTo: payload.assignedTo } : {}),
    };

    try {
      const response = await createIncidentRequest(apiPayload);
      const created = response?.data?.incident;
      toast.success('Incident reported successfully.');
      navigate(created?.id ? `/incidents/${created.id}` : '/incidents', { replace: true });
    } catch (error) {
      setServerError(error.message || 'Unable to create incident. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <PageTransition>
      <PageHeader
        title="Report Incident"
        subtitle="Log an application or infrastructure issue for triage and resolution."
        backTo="/incidents"
        backLabel="Back to Incidents"
      />

      {serverError ? (
        <div className="id-form-container mb-4">
          <div className="id-alert-banner id-alert-danger" role="alert">
            <AlertCircle size={18} style={{ flexShrink: 0, marginTop: '2px' }} aria-hidden="true" />
            <div style={{ fontSize: '0.84rem', lineHeight: 1.5 }}>{serverError}</div>
          </div>
        </div>
      ) : null}

      <IncidentForm
        users={users}
        submitLabel={submitting ? 'Creating Incident...' : 'Create Incident'}
        cancelTo="/incidents"
        submitting={submitting}
        onSubmit={handleCreate}
      />
    </PageTransition>
  );
}

export default CreateIncidentPage;
