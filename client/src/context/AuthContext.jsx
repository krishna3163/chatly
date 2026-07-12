import React, { createContext, useState, useEffect, useContext } from 'react';
import axios from 'axios';

const AuthContext = createContext();

// Create custom axios instance
export const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:5000',
  withCredentials: true, // Send cookies
});

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(localStorage.getItem('token') || null);
  const [loading, setLoading] = useState(true);

  // Set auth header helper
  const setAuthHeader = (accessToken) => {
    if (accessToken) {
      api.defaults.headers.common['Authorization'] = `Bearer ${accessToken}`;
    } else {
      delete api.defaults.headers.common['Authorization'];
    }
  };

  // Check user authentication status on load
  useEffect(() => {
    const initializeAuth = async () => {
      if (token) {
        setAuthHeader(token);
        try {
          // Fetch user details
          const response = await api.get('/api/users/profile');
          setUser(response.data);
        } catch (error) {
          console.error('Error fetching profile with existing token', error);
          // Try to refresh token if profile fetch fails
          await handleRefresh();
        }
      } else {
        // Try refreshing token initially in case user refreshed page and token is not in local storage
        await handleRefresh();
      }
      setLoading(false);
    };

    initializeAuth();
  }, []);

  // Set up request/response interceptors for silent token refreshes
  useEffect(() => {
    const requestInterceptor = api.interceptors.request.use(
      (config) => {
        if (token && !config.headers['Authorization']) {
          config.headers['Authorization'] = `Bearer ${token}`;
        }
        return config;
      },
      (error) => Promise.reject(error)
    );

    const responseInterceptor = api.interceptors.response.use(
      (response) => response,
      async (error) => {
        const originalRequest = error.config;
        // Avoid retrying if the error status is 401, we already retried, or the request was to the refresh token endpoint itself
        if (
          error.response?.status === 401 &&
          !originalRequest._retry &&
          !originalRequest.url?.includes('/api/auth/refresh') &&
          !originalRequest.url?.includes('/api/auth/logout') &&
          !originalRequest.url?.includes('/api/auth/login')
        ) {
          originalRequest._retry = true;
          try {
            const newAccessToken = await refreshAccessToken();
            if (newAccessToken) {
              originalRequest.headers['Authorization'] = `Bearer ${newAccessToken}`;
              return api(originalRequest);
            }
          } catch (refreshError) {
            console.error('Refresh token failed, logging out...', refreshError);
            logout();
          }
        }
        return Promise.reject(error);
      }
    );


    return () => {
      api.interceptors.request.eject(requestInterceptor);
      api.interceptors.response.eject(responseInterceptor);
    };
  }, [token]);

  // Request new access token from backend using refresh token cookie
  const refreshAccessToken = async () => {
    try {
      const response = await api.post('/api/auth/refresh');
      const { accessToken } = response.data;
      setToken(accessToken);
      localStorage.setItem('token', accessToken);
      setAuthHeader(accessToken);
      return accessToken;
    } catch (error) {
      localStorage.removeItem('token');
      setToken(null);
      setUser(null);
      setAuthHeader(null);
      throw error;
    }
  };

  const handleRefresh = async () => {
    try {
      const accessToken = await refreshAccessToken();
      const response = await api.get('/api/users/profile');
      setUser(response.data);
      console.log('Silent token refresh successful');
    } catch (e) {
      setLoading(false);
    }
  };

  const login = async (email, password) => {
    const response = await api.post('/api/auth/login', { email, password });
    const { accessToken, user: userData } = response.data;
    setToken(accessToken);
    localStorage.setItem('token', accessToken);
    setAuthHeader(accessToken);
    setUser(userData);
    return response.data;
  };

  const signup = async (name, email, password) => {
    const response = await api.post('/api/auth/signup', { name, email, password });
    return response.data;
  };

  const verifyOTP = async (email, otp) => {
    const response = await api.post('/api/auth/verify-otp', { email, otp });
    const { accessToken, user: userData } = response.data;
    setToken(accessToken);
    localStorage.setItem('token', accessToken);
    setAuthHeader(accessToken);
    setUser(userData);
    return response.data;
  };

  const logout = async () => {
    try {
      await api.post('/api/auth/logout');
    } catch (error) {
      console.error('Logout request failed:', error);
    } finally {
      setToken(null);
      setUser(null);
      localStorage.removeItem('token');
      setAuthHeader(null);
    }
  };

  const forgotPassword = async (email) => {
    const response = await api.post('/api/auth/forgot-password', { email });
    return response.data;
  };

  const resetPassword = async (email, otp, newPassword) => {
    const response = await api.post('/api/auth/reset-password', { email, otp, newPassword });
    return response.data;
  };

  const updateProfile = async (profileData) => {
    const response = await api.put('/api/users/profile', profileData);
    setUser(response.data);
    return response.data;
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        loading,
        login,
        signup,
        verifyOTP,
        logout,
        forgotPassword,
        resetPassword,
        updateProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
