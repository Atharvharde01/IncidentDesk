import { getDashboardSummary } from '../services/dashboardService.js';

export const getDashboardSummaryController = async (_req, res, next) => {
  try {
    const summary = await getDashboardSummary();

    return res.status(200).json({
      success: true,
      data: {
        summary,
      },
    });
  } catch (error) {
    return next(error);
  }
};
