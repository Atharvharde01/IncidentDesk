import User from '../models/User.js';

export const MAX_ASSIGNEE_LIMIT = 100;

export const getAssignees = async () => {
  const users = await User.find({})
    .select('name email')
    .sort({ name: 1 })
    .limit(MAX_ASSIGNEE_LIMIT)
    .lean();

  return users.map((user) => ({
    id: String(user._id),
    name: user.name,
    email: user.email,
  }));
};
