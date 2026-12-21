import { Link } from 'react-router-dom';
import { Eye, Pencil, Trash2 } from 'lucide-react';
import { formatShortDate, getUserInitials } from '../../utils/formatters';
import { EnvironmentBadge, SeverityBadge, StatusBadge } from '../ui/Badge';
import Button from '../ui/Button';

function IncidentTable({ incidents, activeUserId, onRequestDelete }) {
  return (
    <>
      <div className="id-table-wrap id-desktop-table-only">
        <table className="id-table">
          <thead>
            <tr>
              <th>Incident</th>
              <th>Severity</th>
              <th>Status</th>
              <th>Environment</th>
              <th>Assigned Developer</th>
              <th>Creator</th>
              <th>Created</th>
              <th style={{ textAlign: 'right' }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {incidents.map((incident) => {
              const isCreator = incident.createdBy?.id === activeUserId;
              const canEdit =
                isCreator && incident.status !== 'Resolved' && incident.status !== 'Closed';
              const canDelete = isCreator && incident.status === 'Open';

              return (
                <tr key={incident.id}>
                  <td style={{ maxWidth: '300px' }}>
                    <Link
                      to={`/incidents/${incident.id}`}
                      className="id-incident-title-link id-truncate"
                    >
                      {incident.title}
                    </Link>
                    <div className="id-incident-service-sub">{incident.affectedService}</div>
                  </td>
                  <td>
                    <SeverityBadge severity={incident.severity} />
                  </td>
                  <td>
                    <StatusBadge status={incident.status} />
                  </td>
                  <td>
                    <EnvironmentBadge environment={incident.environment} />
                  </td>
                  <td>
                    {incident.assignedTo ? (
                      <span className="d-inline-flex align-items-center gap-2">
                        <span className="id-avatar id-avatar-sm" aria-hidden="true">
                          {getUserInitials(incident.assignedTo.name)}
                        </span>
                        <span style={{ fontSize: '0.8125rem' }}>{incident.assignedTo.name}</span>
                      </span>
                    ) : (
                      <span style={{ color: 'var(--id-text-muted)', fontSize: '0.8125rem' }}>
                        Unassigned
                      </span>
                    )}
                  </td>
                  <td style={{ fontSize: '0.8125rem', color: 'var(--id-text-secondary)' }}>
                    {incident.createdBy?.name || '—'}
                  </td>
                  <td
                    className="id-tabular"
                    style={{ color: 'var(--id-text-secondary)', whiteSpace: 'nowrap' }}
                  >
                    {formatShortDate(incident.createdAt)}
                  </td>
                  <td>
                    <div className="d-flex align-items-center justify-content-end gap-1">
                      <Button
                        to={`/incidents/${incident.id}`}
                        variant="ghost"
                        size="sm"
                        iconOnly
                        aria-label={`View ${incident.title}`}
                        title="View details"
                      >
                        <Eye size={15} />
                      </Button>

                      {canEdit ? (
                        <Button
                          to={`/incidents/${incident.id}/edit`}
                          variant="ghost"
                          size="sm"
                          iconOnly
                          aria-label={`Edit ${incident.title}`}
                          title="Edit incident"
                        >
                          <Pencil size={15} />
                        </Button>
                      ) : null}

                      {canDelete ? (
                        <Button
                          variant="ghost"
                          size="sm"
                          iconOnly
                          onClick={() => onRequestDelete(incident)}
                          aria-label={`Delete ${incident.title}`}
                          title="Delete Open incident"
                          style={{ color: 'var(--id-danger)' }}
                        >
                          <Trash2 size={15} />
                        </Button>
                      ) : null}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="id-mobile-incident-list">
        {incidents.map((incident) => {
          const isCreator = incident.createdBy?.id === activeUserId;
          const canEdit =
            isCreator && incident.status !== 'Resolved' && incident.status !== 'Closed';
          const canDelete = isCreator && incident.status === 'Open';

          return (
            <article key={incident.id} className="id-mobile-incident-card">
              <div>
                <Link to={`/incidents/${incident.id}`} className="id-incident-title-link">
                  {incident.title}
                </Link>
                <div className="id-incident-service-sub">{incident.affectedService}</div>
              </div>

              <div className="d-flex flex-wrap gap-2">
                <SeverityBadge severity={incident.severity} />
                <StatusBadge status={incident.status} />
                <EnvironmentBadge environment={incident.environment} />
              </div>

              <div
                className="d-flex flex-column gap-1"
                style={{ fontSize: '0.78rem', color: 'var(--id-text-secondary)' }}
              >
                <div>
                  Assignee:{' '}
                  <strong style={{ color: 'var(--id-text-primary)' }}>
                    {incident.assignedTo ? incident.assignedTo.name : 'Unassigned'}
                  </strong>
                </div>
                <div>
                  Creator: {incident.createdBy?.name || '—'} · Created{' '}
                  {formatShortDate(incident.createdAt)}
                </div>
              </div>

              <div
                className="d-flex flex-wrap align-items-center justify-content-end gap-2 pt-2"
                style={{ borderTop: '1px solid var(--id-border-subtle)' }}
              >
                <Button to={`/incidents/${incident.id}`} variant="outline" size="sm">
                  View Details
                </Button>
                {canEdit ? (
                  <Button to={`/incidents/${incident.id}/edit`} variant="secondary" size="sm">
                    Edit
                  </Button>
                ) : null}
                {canDelete ? (
                  <Button
                    variant="danger-outline"
                    size="sm"
                    onClick={() => onRequestDelete(incident)}
                  >
                    Delete
                  </Button>
                ) : null}
              </div>
            </article>
          );
        })}
      </div>
    </>
  );
}

export default IncidentTable;
