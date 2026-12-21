import { loginUser, registerUser } from '../services/authService.js';

export const register = async (req, res, next) => {
  try {
    const data = await registerUser(req.body);

    return res.status(201).json({
      success: true,
      message: 'Account created successfully',
      data,
    });
  } catch (error) {
    return next(error);
  }
};

export const login = async (req, res, next) => {
  try {
    const data = await loginUser(req.body);

    return res.status(200).json({
      success: true,
      message: 'Login successful',
      data,
    });
  } catch (error) {
    return next(error);
  }
};

export const me = (req, res) => {
  return res.status(200).json({
    success: true,
    data: {
      user: req.user,
    },
  });
};
