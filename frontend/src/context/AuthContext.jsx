import { createContext, useContext, useEffect, useState } from "react";

import {
  registerUser,
  loginUser,
  getCurrentUser,
} from "../services/authService";

const AuthContext = createContext(null);

const getStoredUser = () => {
  const storedUser = localStorage.getItem("user");

  if (!storedUser) {
    return null;
  }

  try {
    return JSON.parse(storedUser);
  } catch (error) {
    console.error("Unable to read the saved user profile:", error);
    localStorage.removeItem("user");
    return null;
  }
};

export const AuthProvider = ({ children }) => {
  const [token, setToken] = useState(() => localStorage.getItem("token"));
  const [user, setUser] = useState(() =>
    localStorage.getItem("token") ? getStoredUser() : null
  );
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;

    const checkUser = async () => {
      if (!token) {
        if (!cancelled) {
          setLoading(false);
        }
        return;
      }

      try {
        const response = await getCurrentUser(token);
        if (cancelled) {
          return;
        }

        setUser(response.user);
        localStorage.setItem("user", JSON.stringify(response.user));
      } catch (error) {
        if (cancelled) {
          return;
        }

        if (error.response?.status === 401 || error.response?.status === 403) {
          localStorage.removeItem("token");
          localStorage.removeItem("user");
          setToken(null);
          setUser(null);
        } else {
          console.error("Unable to verify the saved session:", error);
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    checkUser();

    return () => {
      cancelled = true;
    };
  }, [token]);

  const saveAuthentication = (data) => {
    localStorage.setItem("token", data.token);
    localStorage.setItem("user", JSON.stringify(data.user));
    setToken(data.token);
    setUser(data.user);
  };

  const updateUser = (updatedUser, updatedToken) => {
    const nextUser = { ...user, ...updatedUser };
    if (updatedToken) {
      localStorage.setItem("token", updatedToken);
      setToken(updatedToken);
    }
    localStorage.setItem("user", JSON.stringify(nextUser));
    setUser(nextUser);
  };

  const register = async (userData) => {
    const data = await registerUser(userData);
    saveAuthentication(data);
    return data;
  };

  const login = async (credentials) => {
    const data = await loginUser(credentials);
    saveAuthentication(data);
    return data;
  };

  const logout = () => {
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    setToken(null);
    setUser(null);
  };

  const value = {
    user,
    token,
    loading,
    isAuthenticated: Boolean(user && token),
    register,
    login,
    updateUser,
    logout,
  };

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  return useContext(AuthContext);
};