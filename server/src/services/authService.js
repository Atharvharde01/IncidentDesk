import bcrypt from 'bcryptjs';
import User from '../models/User.js';
import AppError from '../utils/AppError.js';
import generateToken from '../utils/generateToken.js';

export const BCRYPT_SALT_ROUNDS = 12;

const INVALID_CREDENTIALS_MESSAGE = 'Invalid email or password';
const EMAIL_ALREADY_EXISTS_MESSAGE = 'An account with this email already exists';
const DUMMY_PASSWORD_HASH = '$2b$12$igc7bZuHOsB.W1kypSBZO.KisFtnj9sJrRfZqdyRZ1xsFQBXoPymK';

export const formatUser = (user) => ({
  id: String(user._id),
  name: user.name,
  email: user.email,
});

export const registerUser = async ({ name, email, password }) => {
  const normalizedName = name.trim();
  const normalizedEmail = email.trim().toLowerCase();

  const existingUser = await User.findOne({ email: normalizedEmail });
  if (existingUser) {
    throw new AppError(EMAIL_ALREADY_EXISTS_MESSAGE, 409);
  }

  const passwordHash = await bcrypt.hash(password, BCRYPT_SALT_ROUNDS);

  let user;
  try {
    user = await User.create({
      name: normalizedName,
      email: normalizedEmail,
      passwordHash,
    });
  } catch (error) {
    if (error?.code === 11000) {
      throw new AppError(EMAIL_ALREADY_EXISTS_MESSAGE, 409);
    }
    throw error;
  }

  const tokenData = generateToken(user._id);

  return {
    user: formatUser(user),
    ...tokenData,
  };
};

export const loginUser = async ({ email, password }) => {
  const normalizedEmail = email.trim().toLowerCase();

  const user = await User.findOne({ email: normalizedEmail }).select('+passwordHash');

  if (!user || !user.passwordHash) {
    await bcrypt.compare(password, DUMMY_PASSWORD_HASH);
    throw new AppError(INVALID_CREDENTIALS_MESSAGE, 401);
  }

  const isPasswordValid = await bcrypt.compare(password, user.passwordHash);
  if (!isPasswordValid) {
    throw new AppError(INVALID_CREDENTIALS_MESSAGE, 401);
  }

  const tokenData = generateToken(user._id);

  return {
    user: formatUser(user),
    ...tokenData,
  };
};

export const getUserById = async (userId) => {
  const user = await User.findById(userId);
  return user ? formatUser(user) : null;
};
