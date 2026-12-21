import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  CheckCircle2,
  Clock,
  FileSearch,
  Lock,
  Pencil,
  PlayCircle,
  Shield,
  Trash2,
  UserPlus,
} from 'lucide-react';
import { toast } from 'sonner';
import ChangeAssigneeModal from '../components/incidents/ChangeAssigneeModal';
import ResolveIncidentModal from '../components/incidents/ResolveIncidentModal';
import WorkflowProgress from '../components/incidents/WorkflowProgress';
import { EnvironmentBadge, SeverityBadge, StatusBadge } from '../components/ui/Badge';
import Button from '../components/ui/Button';
import { Card, CardBody, CardHeader } from '../components/ui/Card';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import EmptyState from '../components/ui/EmptyState';
import ErrorState from '../components/ui/ErrorState';
import { PageTransition } from '../components/ui/MotionPrimitives';
import PageHeader from '../components/ui/PageHeader';
import Skeleton from '../components/ui/Skeleton';
import { useAuth } from '../context/AuthContext';
import {
  deleteIncidentRequest,
  fetchIncidentById,
  updateIncidentRequest,
  updateIncidentStatusRequest,
} from '../services/incidentService';
import { fetchAssignees } from '../services/userService';
import { formatDateTime, getUserInitials } from '../utils/formatters';

function IncidentDetailsSkeleton() {
  return (
    <div aria-label="Loading incident details">
      <div className="mb-4 d-flex flex-column gap-2">
        <Skeleton width="45%" height="28px" />
        <Skeleton width="28%" height="14px" />
      </div>
      <div className="id-details-grid">
        <div className="id-details-stack">
          <Card padded>
            <Skeleton width="35%" height="16px" className="mb-3" />
            <Skeleton width="100%" height="90px" />
          </Card>
          <Card padded>
            <Skeleton width="25%" height="16px" className="mb-3" />
            <Skeleton width="100%" height="120px" />
          </Card>
        </div>
        <div className="id-details-stack">
          <Card padded>
            <Skeleton width="40%" height="16px" className="mb-3" />
            <Skeleton width="100%" height="140px" />
          </Card>
        </div>
      </div>
    </div>
  );
}

function IncidentDetailsPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();

  const [incident, setIncident] = useState(null);
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState('');

  const [resolveModalOpen, setResolveModalOpen] = useState(false);
  const [closeDialogOpen, setCloseDialogOpen] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [assigneeModalOpen, setAssigneeModalOpen] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);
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
          setError(err.message || 'Unable to load incident details.');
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
        <PageHeader title="Incident Details" backTo="/incidents" backLabel="Back to Incidents" />
        <IncidentDetailsSkeleton />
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
            title="This incident could not be found"
            description="It may have been deleted or the incident identifier is invalid."
            action={
              <Button to="/incidents" variant="primary">
                Return to Incidents
              </Button>
            }
          />
        </Card>
      </PageTransition>
    );
  }

  if (error) {
    return (
      <PageTransition>
        <PageHeader title="Incident Details" backTo="/incidents" backLabel="Back to Incidents" />
        <Card>
          <ErrorState title="Could not load incident" description={error} onRetry={handleRetry} />
        </Card>
      </PageTransition>
    );
  }

  const isCreator = incident.createdBy?.id === user?.id;
  const isAssignee = incident.assignedTo?.id === user?.id;
  const canEditMetadata =
    isCreator && incident.status !== 'Resolved' && incident.status !== 'Closed';
  const canUpdateStatus = isCreator || isAssignee;
  const canDelete = isCreator && incident.status === 'Open';

  const handleStartInvestigation = async () => {
    setActionLoading(true);
    try {
      const res = await updateIncidentStatusRequest(incident.id, { status: 'Investigating' });
      setIncident(res?.data?.incident || incident);
      toast.success('Incident status updated to Investigating.');
    } catch (err) {
      toast.error(err.message || 'Unable to update incident status.');
    } finally {
      setActionLoading(false);
    }
  };

  const handleConfirmResolve = async (resolutionNotes) => {
    setActionLoading(true);
    try {
      const res = await updateIncidentStatusRequest(incident.id, {
        status: 'Resolved',
        resolutionNotes,
      });
      setIncident(res?.data?.incident || incident);
      setResolveModalOpen(false);
      toast.success('Incident marked as Resolved.');
    } catch (err) {
      toast.error(err.message || 'Unable to resolve incident.');
    } finally {
      setActionLoading(false);
    }
  };

  const handleConfirmClose = async () => {
    setActionLoading(true);
    try {
      const res = await updateIncidentStatusRequest(incident.id, { status: 'Closed' });
      setIncident(res?.data?.incident || incident);
      setCloseDialogOpen(false);
      toast.success('Incident closed successfully.');
    } catch (err) {
      toast.error(err.message || 'Unable to close incident.');
    } finally {
      setActionLoading(false);
    }
  };

  const handleConfirmAssignee = async (nextAssigneeId) => {
    setActionLoading(true);
    try {
      const res = await updateIncidentRequest(incident.id, { assignedTo: nextAssigneeId });
      setIncident(res?.data?.incident || incident);
      setAssigneeModalOpen(false);
      toast.success('Assigned developer updated.');
    } catch (err) {
      toast.error(err.message || 'Unable to update assignee.');
    } finally {
      setActionLoading(false);
    }
  };

  const handleConfirmDelete = async () => {
    setActionLoading(true);
    try {
      await deleteIncidentRequest(incident.id);
      setDeleteDialogOpen(false);
      toast.success('Incident deleted successfully.');
      navigate('/incidents', { replace: true });
    } catch (err) {
      toast.error(err.message || 'Unable to delete incident.');
    } finally {
      setActionLoading(false);
    }
  };

  return (
    <PageTransition>
      <PageHeader
        title={incident.title}
        subtitle={`Affected Service: ${incident.affectedService}`}
        backTo="/incidents"
        backLabel="Back to Incidents"
        actions={
          <>
            {canEditMetadata ? (
              <Button to={`/incidents/${incident.id}/edit`} variant="outline" leftIcon={Pencil}>
                Edit Incident
              </Button>
            ) : null}
            {canDelete ? (
              <Button
                variant="danger-outline"
                leftIcon={Trash2}
                onClick={() => setDeleteDialogOpen(true)}
                disabled={actionLoading}
              >
                Delete
              </Button>
            ) : null}
          </>
        }
      />

      <div className="d-flex flex-wrap align-items-center gap-2 mb-4">
        <SeverityBadge severity={incident.severity} />
        <StatusBadge status={incident.status} />
        <EnvironmentBadge environment={incident.environment} />
        <span
          className="id-mono"
          style={{
            fontSize: '0.75rem',
            color: 'var(--id-text-muted)',
            marginLeft: '4px',
            overflowWrap: 'anywhere',
          }}
        >
          ID: {incident.id}
        </span>
      </div>

      <div className="id-details-grid">
        <div className="id-details-stack">
          <Card>
            <CardHeader
              title="Status Lifecycle"
              subtitle="Strict forward progression: Open → Investigating → Resolved → Closed"
            />
            <CardBody className="d-flex flex-column gap-4">
              <WorkflowProgress currentStatus={incident.status} />

              <div
                className="d-flex flex-wrap align-items-center justify-content-between gap-3 pt-3"
                style={{ borderTop: '1px solid var(--id-border-subtle)' }}
              >
                {incident.status === 'Closed' ? (
                  <div
                    className="d-inline-flex align-items-center gap-2"
                    style={{ fontSize: '0.84rem', color: 'var(--id-text-secondary)' }}
                  >
                    <Lock size={15} aria-hidden="true" />
                    <span>
                      This incident is closed. Reopening is not enabled in this workspace.
                    </span>
                  </div>
                ) : !canUpdateStatus ? (
                  <div
                    className="d-inline-flex align-items-center gap-2"
                    style={{ fontSize: '0.84rem', color: 'var(--id-text-secondary)' }}
                  >
                    <Shield size={15} aria-hidden="true" />
                    <span>
                      Only the creator ({incident.createdBy?.name || 'Unknown'}) or assigned
                      developer ({incident.assignedTo ? incident.assignedTo.name : 'unassigned'})
                      can advance incident status.
                    </span>
                  </div>
                ) : (
                  <>
                    <span style={{ fontSize: '0.8125rem', color: 'var(--id-text-secondary)' }}>
                      Next allowed workflow transition:
                    </span>
                    <div className="d-flex flex-wrap gap-2">
                      {incident.status === 'Open' ? (
                        <Button
                          leftIcon={PlayCircle}
                          loading={actionLoading}
                          onClick={handleStartInvestigation}
                        >
                          Start Investigation
                        </Button>
                      ) : null}

                      {incident.status === 'Investigating' ? (
                        <Button
                          leftIcon={CheckCircle2}
                          disabled={actionLoading}
                          onClick={() => setResolveModalOpen(true)}
                        >
                          Resolve Incident
                        </Button>
                      ) : null}

                      {incident.status === 'Resolved' ? (
                        <Button
                          variant="secondary"
                          leftIcon={Lock}
                          disabled={actionLoading}
                          onClick={() => setCloseDialogOpen(true)}
                        >
                          Close Incident
                        </Button>
                      ) : null}
                    </div>
                  </>
                )}
              </div>
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Description" subtitle="Reported problem statement and impact" />
            <CardBody>
              <p
                style={{
                  color: 'var(--id-text-primary)',
                  lineHeight: 1.7,
                  whiteSpace: 'pre-wrap',
                }}
              >
                {incident.description}
              </p>
            </CardBody>
          </Card>

          <Card>
            <CardHeader
              title="Resolution Notes"
              subtitle={
                incident.resolvedAt
                  ? `Resolved on ${formatDateTime(incident.resolvedAt)}`
                  : 'Recorded when transitioning from Investigating to Resolved'
              }
            />
            <CardBody>
              {incident.resolutionNotes ? (
                <p
                  style={{
                    color: 'var(--id-text-primary)',
                    lineHeight: 1.7,
                    whiteSpace: 'pre-wrap',
                  }}
                >
                  {incident.resolutionNotes}
                </p>
              ) : (
                <p style={{ color: 'var(--id-text-muted)', fontStyle: 'italic' }}>
                  No resolution notes yet. Resolution notes become required when marking this
                  incident as Resolved.
                </p>
              )}
            </CardBody>
          </Card>
        </div>

        <div className="id-details-stack">
          <Card>
            <CardHeader
              title="Ownership"
              action={
                canEditMetadata ? (
                  <Button
                    variant="outline"
                    size="sm"
                    leftIcon={UserPlus}
                    disabled={actionLoading}
                    onClick={() => setAssigneeModalOpen(true)}
                  >
                    {incident.assignedTo ? 'Reassign' : 'Assign'}
                  </Button>
                ) : null
              }
            />
            <CardBody>
              <div className="id-meta-row">
                <span className="id-meta-label">Created by</span>
                <span className="id-meta-value d-inline-flex align-items-center gap-2">
                  <span className="id-avatar id-avatar-sm" aria-hidden="true">
                    {getUserInitials(incident.createdBy?.name)}
                  </span>
                  <span>{incident.createdBy?.name || '—'}</span>
                </span>
              </div>

              <div className="id-meta-row">
                <span className="id-meta-label">Assigned developer</span>
                <span className="id-meta-value d-inline-flex align-items-center gap-2">
                  {incident.assignedTo ? (
                    <>
                      <span className="id-avatar id-avatar-sm" aria-hidden="true">
                        {getUserInitials(incident.assignedTo.name)}
                      </span>
                      <span>{incident.assignedTo.name}</span>
                    </>
                  ) : (
                    <span style={{ color: 'var(--id-text-muted)' }}>Unassigned</span>
                  )}
                </span>
              </div>

              <div className="id-meta-row">
                <span className="id-meta-label">Affected service</span>
                <span className="id-meta-value">{incident.affectedService}</span>
              </div>

              <div className="id-meta-row">
                <span className="id-meta-label">Environment</span>
                <span className="id-meta-value">
                  <EnvironmentBadge environment={incident.environment} />
                </span>
              </div>
            </CardBody>
          </Card>

          <Card>
            <CardHeader
              title="Timeline"
              subtitle="Server-managed incident timestamps"
              action={
                <Clock size={16} style={{ color: 'var(--id-text-muted)' }} aria-hidden="true" />
              }
            />
            <CardBody>
              <div className="id-meta-row">
                <span className="id-meta-label">Created</span>
                <span className="id-meta-value id-tabular">
                  {formatDateTime(incident.createdAt)}
                </span>
              </div>
              <div className="id-meta-row">
                <span className="id-meta-label">Last updated</span>
                <span className="id-meta-value id-tabular">
                  {formatDateTime(incident.updatedAt)}
                </span>
              </div>
              <div className="id-meta-row">
                <span className="id-meta-label">Resolved</span>
                <span className="id-meta-value id-tabular">
                  {formatDateTime(incident.resolvedAt)}
                </span>
              </div>
              <div className="id-meta-row">
                <span className="id-meta-label">Closed</span>
                <span className="id-meta-value id-tabular">
                  {formatDateTime(incident.closedAt)}
                </span>
              </div>
            </CardBody>
          </Card>
        </div>
      </div>

      <ResolveIncidentModal
        open={resolveModalOpen}
        onClose={() => setResolveModalOpen(false)}
        onConfirm={handleConfirmResolve}
        incidentTitle={incident.title}
        submitting={actionLoading}
      />

      <ChangeAssigneeModal
        open={assigneeModalOpen}
        onClose={() => setAssigneeModalOpen(false)}
        onConfirm={handleConfirmAssignee}
        users={users}
        currentAssigneeId={incident.assignedTo?.id || ''}
        submitting={actionLoading}
      />

      <ConfirmDialog
        open={closeDialogOpen}
        onClose={() => {
          if (!actionLoading) setCloseDialogOpen(false);
        }}
        onConfirm={handleConfirmClose}
        title="Close Resolved Incident?"
        message="Closing confirms that the fix has been verified and records the closedAt timestamp. Closed incidents cannot be reopened or edited."
        confirmLabel={actionLoading ? 'Closing...' : 'Close Incident'}
        variant="primary"
        loading={actionLoading}
      />

      <ConfirmDialog
        open={deleteDialogOpen}
        onClose={() => {
          if (!actionLoading) setDeleteDialogOpen(false);
        }}
        onConfirm={handleConfirmDelete}
        title="Delete Open Incident?"
        message={`Permanently delete "${incident.title}"? Only Open incidents can be deleted by their creator.`}
        confirmLabel={actionLoading ? 'Deleting...' : 'Delete Incident'}
        variant="danger"
        loading={actionLoading}
      />
    </PageTransition>
  );
}

export default IncidentDetailsPage;
