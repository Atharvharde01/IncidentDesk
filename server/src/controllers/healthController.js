import { getDatabaseReadiness } from '../config/database.js';

export const getHealth = (_req, res) => {
  res.status(200).json({
    success: true,
    message: 'IncidentDesk API is running',
    timestamp: new Date().toISOString(),
  });
};

export const getHealthReady = (_req, res) => {
  const { isReady, status } = getDatabaseReadiness();

  if (!isReady) {
    return res.status(503).json({
      success: false,
      message: 'Database is not ready',
      database: status,
    });
  }

  return res.status(200).json({
    success: true,
    message: 'Application and database are ready',
    database: status,
  });
};
