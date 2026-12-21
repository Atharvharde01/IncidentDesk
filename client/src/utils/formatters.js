export const formatDateTime = (isoString) => {
  if (!isoString) {
    return '—';
  }
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) {
    return '—';
  }
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
};

export const formatShortDate = (isoString) => {
  if (!isoString) {
    return '—';
  }
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) {
    return '—';
  }
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(date);
};

export const getUserInitials = (name) => {
  if (typeof name !== 'string' || !name.trim()) {
    return 'U';
  }
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase();
  }
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
};

export const computeDashboardSummary = (incidents) => {
  return incidents.reduce(
    (acc, item) => {
      acc.totalIncidents += 1;
      if (item.status === 'Open') acc.openIncidents += 1;
      if (item.status === 'Investigating') acc.investigatingIncidents += 1;
      if (item.severity === 'Critical') acc.criticalIncidents += 1;
      if (item.status === 'Resolved') acc.resolvedIncidents += 1;
      if (item.status === 'Closed') acc.closedIncidents += 1;
      return acc;
    },
    {
      totalIncidents: 0,
      openIncidents: 0,
      investigatingIncidents: 0,
      criticalIncidents: 0,
      resolvedIncidents: 0,
      closedIncidents: 0,
    }
  );
};
