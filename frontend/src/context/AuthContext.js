/**
 * Authentication Context
 * Manages user authentication state across the application
 */

import React, { createContext, useState, useContext, useEffect, useCallback, useMemo } from 'react';
import apiService from '../services/api.service';
import { API_ENDPOINTS } from '../config/api';

const AuthContext = createContext();

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [isAuthenticated, setIsAuthenticated] = useState(false);

  const logout = useCallback(async () => {
    try {
      await apiService.post(API_ENDPOINTS.AUTH.LOGOUT);
    } finally {
      ['authToken', 'user', 'tokenExpiry', 'sessionOnly'].forEach((k) => {
        localStorage.removeItem(k);
        sessionStorage.removeItem(k);
      });
      setUser(null);
      setIsAuthenticated(false);
    }
  }, []);

  const refreshToken = useCallback(async () => {
    try {
      const response = await apiService.post(API_ENDPOINTS.AUTH.REFRESH_TOKEN);
      if (response.success) {
        const { token } = response.data;

        // Calculate new token expiry
        const expiryDate = new Date();
        expiryDate.setDate(expiryDate.getDate() + 7); // Add 7 days

        const targetStorage = sessionStorage.getItem('authToken') ? sessionStorage : localStorage;
        targetStorage.setItem('authToken', token);
        targetStorage.setItem('tokenExpiry', expiryDate.toISOString());

        return true;
      }
      return false;
    } catch (error) {
      return false;
    }
  }, []);

  const checkAuth = useCallback(async () => {
    try {
      const activeStorage = sessionStorage.getItem('authToken') ? sessionStorage : localStorage;
      const token = activeStorage.getItem('authToken');
      const storedUser = activeStorage.getItem('user');
      const tokenExpiry = activeStorage.getItem('tokenExpiry');

      if (!token) {
        setLoading(false);
        return;
      }

      // Check if user is online
      if (!apiService.isOnline()) {
        if (storedUser) {
          try {
            const userData = JSON.parse(storedUser);
            setUser(userData);
            setIsAuthenticated(true);
          } catch (parseError) {
            // Failed to parse cached user data
          }
        }
        setLoading(false);
        return;
      }

      // Check if token is expired locally first
      if (tokenExpiry && new Date(tokenExpiry) < new Date()) {
        const refreshSuccess = await refreshToken();
        if (!refreshSuccess) {
          logout();
          return;
        }
      }

      // Try to get fresh user data
      const response = await apiService.get(API_ENDPOINTS.AUTH.USER);
      if (response.success) {
        // Ensure roles is an array
        const normalizedUser = {
          ...response.data.user,
          roles: Array.isArray(response.data.user.roles) ? response.data.user.roles : (response.data.user.roles ? Object.values(response.data.user.roles) : [])
        };
        setUser(normalizedUser);
        setIsAuthenticated(true);
        // Update stored user data in the active storage
        const targetStorage = sessionStorage.getItem('authToken') ? sessionStorage : localStorage;
        targetStorage.setItem('user', JSON.stringify(normalizedUser));
      } else {
        throw new Error('Invalid response');
      }
    } catch (error) {
      // Handle different error types
      if (error.message === 'No internet connection') {
        // Offline - use cached data
        const storedUser = sessionStorage.getItem('user') || localStorage.getItem('user');
        if (storedUser) {
          try {
            const userData = JSON.parse(storedUser);
            setUser(userData);
            setIsAuthenticated(true);
          } catch (parseError) {
            logout();
          }
        } else {
          logout();
        }
      } else if (error.response?.status === 401) {
        // Authentication error
        logout();
      } else {
        // Other errors - try to use cached data
        const storedUser = sessionStorage.getItem('user') || localStorage.getItem('user');
        if (storedUser) {
          try {
            const userData = JSON.parse(storedUser);
            setUser(userData);
            setIsAuthenticated(true);
          } catch (parseError) {
            logout();
          }
        } else {
          logout();
        }
      }
    } finally {
      setLoading(false);
    }
  }, [logout, refreshToken]);

  // Check if user is logged in on mount
  useEffect(() => {
    checkAuth();

    // Listen for online/offline events
    const handleOnline = () => {
      checkAuth();
    };

    const handleOffline = () => {
      // User went offline
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [checkAuth]);

  const login = useCallback(async (email, password, rememberMe = false) => {
    try {
      const response = await apiService.post(API_ENDPOINTS.AUTH.LOGIN, {
        email,
        password,
      });

      if (response.success) {
        if (response.data?.requires_2fa) {
          return {
            success: false,
            requires_2fa: true,
            temp_token: response.data.temp_token,
            message: response.message || 'Two-factor authentication required',
          };
        }

        const { token, user } = response.data;

        // Normalize roles to an array (same as register/checkAuth)
        const normalizedUser = {
          ...user,
          roles: Array.isArray(user?.roles) ? user.roles : (user?.roles ? Object.values(user.roles) : [])
        };

        // Match backend 7-day token expiration
        const expiryDate = new Date();
        expiryDate.setDate(expiryDate.getDate() + 7);

        const storage = rememberMe ? localStorage : sessionStorage;
        // Clear both storages first
        ['authToken', 'user', 'tokenExpiry', 'sessionOnly'].forEach(k => {
          localStorage.removeItem(k);
          sessionStorage.removeItem(k);
        });
        // Store in chosen storage only (sessionStorage when rememberMe is false)
        storage.setItem('authToken', token);
        storage.setItem('user', JSON.stringify(normalizedUser));
        storage.setItem('tokenExpiry', expiryDate.toISOString());
        storage.setItem('sessionOnly', (!rememberMe).toString());

        setUser(normalizedUser);
        setIsAuthenticated(true);
        return { success: true, user: normalizedUser };
      }

      return { success: false, message: response.message };
    } catch (error) {
      return {
        success: false,
        message: error.response?.data?.message || 'Login failed',
      };
    }
  }, []);

  const register = useCallback(async (userData) => {
    try {
      const response = await apiService.post(API_ENDPOINTS.AUTH.REGISTER, userData);
      
      if (response.success) {
        const { token, user } = response.data;

        // Calculate token expiry (expires_in is "7 days")
        const expiryDate = new Date();
        expiryDate.setDate(expiryDate.getDate() + 7); // Add 7 days

        // Ensure roles is an array
        const normalizedUser = {
          ...user,
          roles: Array.isArray(user.roles) ? user.roles : (user.roles ? Object.values(user.roles) : [])
        };

        localStorage.setItem('authToken', token);
        localStorage.setItem('user', JSON.stringify(normalizedUser));
        localStorage.setItem('tokenExpiry', expiryDate.toISOString());

        setUser(normalizedUser);
        setIsAuthenticated(true);
        return { success: true, user: normalizedUser };
      }
      
      return { success: false, message: response.message };
    } catch (error) {
      return {
        success: false,
        message: error.response?.data?.message || 'Registration failed',
        errors: error.response?.data?.errors || {},
      };
    }
  }, []);

  // Periodic token refresh (every 6 hours when user is active)
  useEffect(() => {
    if (!isAuthenticated) return;

    const refreshInterval = setInterval(async () => {
      const tokenExpiry = localStorage.getItem('tokenExpiry');
      if (tokenExpiry) {
        const expiryDate = new Date(tokenExpiry);
        const now = new Date();
        const timeUntilExpiry = expiryDate - now;

        // Refresh if token expires within 2 hours
        if (timeUntilExpiry < 2 * 60 * 60 * 1000) {
          await refreshToken();
        }
      }
    }, 6 * 60 * 60 * 1000); // Check every 6 hours

    return () => clearInterval(refreshInterval);
  }, [isAuthenticated, refreshToken]);

  const updateUser = useCallback((updatedUser) => {
    setUser(updatedUser);
    localStorage.setItem('user', JSON.stringify(updatedUser));
  }, []);

  const value = useMemo(() => ({
    user,
    loading,
    isAuthenticated,
    login,
    register,
    logout,
    updateUser,
    checkAuth,
    refreshToken,
  }), [user, loading, isAuthenticated, login, register, logout, updateUser, checkAuth, refreshToken]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export default AuthContext;
