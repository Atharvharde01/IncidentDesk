import { Link } from 'react-router-dom';
import { ArrowRight, ExternalLink } from 'lucide-react';
import { EnvironmentBadge, SeverityBadge, StatusBadge } from '../ui/Badge';
import Button from '../ui/Button';
import { Card, CardHeader } from '../ui/Card';
import { formatShortDate, getUserInitials } from '../../utils/formatters';

function RecentIncidentsList({ incidents }) {
  const recent = [...incidents]
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
    .slice(0, 5);

  return (
    <Card>
      <CardHeader
        title="Recent Incidents"
        subtitle="Latest reported incidents across the shared workspace"
        action={
          <Button to="/incidents" variant="outline" size="sm" rightIcon={ArrowRight}>
            View all
          </Button>
        }
      />

      <div className="id-table-wrap id-desktop-table-only">
        <table className="id-table">
          <thead>
            <tr>
              <th>Incident</th>
              <th>Severity</th>
              <th>Status</th>
              <th>Environment</th>
              <th>Assignee</th>
              <th>Created</th>
              <th style={{ textAlign: 'right' }}>Action</th>
            </tr>
          </thead>
          <tbody>
            {recent.map((incident) => (
              <tr key={incident.id}>
                <td style={{ maxWidth: '340px' }}>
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
                <td
                  className="id-tabular"
                  style={{ color: 'var(--id-text-secondary)', whiteSpace: 'nowrap' }}
                >
                  {formatShortDate(incident.createdAt)}
                </td>
                <td style={{ textAlign: 'right' }}>
                  <Button
                    to={`/incidents/${incident.id}`}
                    variant="ghost"
                    size="sm"
                    rightIcon={ExternalLink}
                  >
                    Details
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="id-mobile-incident-list">
        {recent.map((incident) => (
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
              className="d-flex align-items-center justify-content-between gap-2 pt-2"
              style={{ borderTop: '1px solid var(--id-border-subtle)' }}
            >
              <span style={{ fontSize: '0.78rem', color: 'var(--id-text-secondary)' }}>
                {incident.assignedTo ? incident.assignedTo.name : 'Unassigned'} ·{' '}
                {formatShortDate(incident.createdAt)}
              </span>
              <Button to={`/incidents/${incident.id}`} variant="outline" size="sm">
                View
              </Button>
            </div>
          </article>
        ))}
      </div>
    </Card>
  );
}

export default RecentIncidentsList;
