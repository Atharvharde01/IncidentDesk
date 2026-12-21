const SEVERITY_CLASS_MAP = {
  Low: 'id-sev-low',
  Medium: 'id-sev-medium',
  High: 'id-sev-high',
  Critical: 'id-sev-critical',
};

const STATUS_CLASS_MAP = {
  Open: 'id-status-open',
  Investigating: 'id-status-investigating',
  Resolved: 'id-status-resolved',
  Closed: 'id-status-closed',
};

export function SeverityBadge({ severity }) {
  const styleClass = SEVERITY_CLASS_MAP[severity] || 'id-sev-medium';
  return (
    <span className={`id-badge ${styleClass}`}>
      <span className="id-badge-dot" aria-hidden="true" />
      <span>{severity}</span>
    </span>
  );
}

export function StatusBadge({ status }) {
  const styleClass = STATUS_CLASS_MAP[status] || 'id-status-open';
  return (
    <span className={`id-badge ${styleClass}`}>
      <span className="id-badge-dot" aria-hidden="true" />
      <span>{status}</span>
    </span>
  );
}

export function EnvironmentBadge({ environment }) {
  const isProd = environment === 'Production';
  return (
    <span className={`id-badge ${isProd ? 'id-env-production' : 'id-env-badge'}`}>
      <span>{environment}</span>
    </span>
  );
}
