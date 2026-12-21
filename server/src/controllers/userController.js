import { getAssignees } from '../services/userService.js';

export const getAssigneesController = async (_req, res, next) => {
  try {
    const users = await getAssignees();

    return res.status(200).json({
      success: true,
      data: {
        users,
      },
    });
  } catch (error) {
    return next(error);
  }
};
