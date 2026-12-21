import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import {
  clearStoredToken,
  getStoredToken,
  setStoredToken,
  setUnauthorizedHandler,
} from '../services/api';
import {
  fetchCurrentUser,
  loginAccount,
  registerAccount,
  updateCurrentUserProfileRequest,
} from '../services/authService';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [initializing, setInitializing] = useState(() => Boolean(getStoredToken()));

  const handleUnauthorized = useCallback(() => {
    clearStoredToken();
    setUser((previousUser) => {
      if (previousUser) {
        toast.error('Your session has expired. Please sign in again.');
      }
      return null;
    });
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(handleUnauthorized);
    return () => setUnauthorizedHandler(null);
  }, [handleUnauthorized]);

  useEffect(() => {
    const token = getStoredToken();
    if (!token) {
      return undefined;
    }

    let active = true;
    fetchCurrentUser()
      .then((response) => {
        if (active) {
          setUser(response?.data?.user || null);
        }
      })
      .catch(() => {
        if (active) {
          clearStoredToken();
          setUser(null);
        }
      })
      .finally(() => {
        if (active) {
          setInitializing(false);
        }
      });

    return () => {
      active = false;
    };
  }, []);

  const refreshUser = useCallback(async () => {
    const token = getStoredToken();
    if (!token) {
      setUser(null);
      return null;
    }

    try {
      const response = await fetchCurrentUser();
      const loadedUser = response?.data?.user || null;
      setUser(loadedUser);
      return loadedUser;
    } catch {
      clearStoredToken();
      setUser(null);
      return null;
    }
  }, []);

  const login = useCallback(async ({ email, password }) => {
    const response = await loginAccount({ email, password });
    const accessToken = response?.data?.accessToken;
    const authenticatedUser = response?.data?.user;

    if (!accessToken || !authenticatedUser) {
      throw new Error('Unexpected authentication response from server.');
    }

    setStoredToken(accessToken);
    setUser(authenticatedUser);
    return authenticatedUser;
  }, []);

  const register = useCallback(async ({ name, email, password }) => {
    const response = await registerAccount({ name, email, password });
    const accessToken = response?.data?.accessToken;
    const registeredUser = response?.data?.user;

    if (!accessToken || !registeredUser) {
      throw new Error('Unexpected registration response from server.');
    }

    setStoredToken(accessToken);
    setUser(registeredUser);
    return registeredUser;
  }, []);

  const logout = useCallback(({ silent = false } = {}) => {
    clearStoredToken();
    setUser(null);
    if (!silent) {
      toast.success('Signed out successfully.');
    }
  }, []);

  const updateProfile = useCallback(async ({ name }) => {
    const response = await updateCurrentUserProfileRequest({ name });
    const updatedUser = response?.data?.user;

    if (!updatedUser) {
      throw new Error('Unexpected profile update response from server.');
    }

    setUser(updatedUser);
    return updatedUser;
  }, []);

  const value = useMemo(
    () => ({
      user,
      isAuthenticated: Boolean(user),
      initializing,
      login,
      register,
      logout,
      updateProfile,
      refreshUser,
    }),
    [user, initializing, login, register, logout, updateProfile, refreshUser]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
};
