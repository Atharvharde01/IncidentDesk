import Incident from '../models/Incident.js';

export const getDashboardSummary = async () => {
  const [summary] = await Incident.aggregate([
    {
      $group: {
        _id: null,
        totalIncidents: { $sum: 1 },
        openIncidents: {
          $sum: { $cond: [{ $eq: ['$status', 'Open'] }, 1, 0] },
        },
        investigatingIncidents: {
          $sum: { $cond: [{ $eq: ['$status', 'Investigating'] }, 1, 0] },
        },
        criticalIncidents: {
          $sum: { $cond: [{ $eq: ['$severity', 'Critical'] }, 1, 0] },
        },
        resolvedIncidents: {
          $sum: { $cond: [{ $eq: ['$status', 'Resolved'] }, 1, 0] },
        },
        closedIncidents: {
          $sum: { $cond: [{ $eq: ['$status', 'Closed'] }, 1, 0] },
        },
      },
    },
  ]);

  if (!summary) {
    return {
      totalIncidents: 0,
      openIncidents: 0,
      investigatingIncidents: 0,
      criticalIncidents: 0,
      resolvedIncidents: 0,
      closedIncidents: 0,
    };
  }

  return {
    totalIncidents: summary.totalIncidents,
    openIncidents: summary.openIncidents,
    investigatingIncidents: summary.investigatingIncidents,
    criticalIncidents: summary.criticalIncidents,
    resolvedIncidents: summary.resolvedIncidents,
    closedIncidents: summary.closedIncidents,
  };
};
