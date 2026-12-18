import { useCallback, useEffect, useRef, useState } from "react";
import { setCsrfToken } from "../services/api";

import {
  registerUser,
  loginUser,
  getCurrentUser,
  getCsrfToken as requestCsrfToken,
  logoutUser,
  resendVerification as resendVerificationEmail,
} from "../services/authService";
import AuthContext from "./authContextInstance";

const getAuthErrorMessage = (error) =>
  error?.response?.data?.message ||
  error?.message ||
  "Authentication request failed.";

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const authActionVersion = useRef(0);

  const clearAuthentication = useCallback(() => {
    authActionVersion.current += 1;
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    setUser(null);
  }, []);

  useEffect(() => {
    const handleSessionExpired = () => clearAuthentication();
    const handleStorageChange = (event) => {
      if (event.key !== "user") return;
      if (!event.newValue) {
        setUser(null);
        return;
      }
      try {
        setUser(JSON.parse(event.newValue));
      } catch (error) {
        console.error("Unable to read the updated user profile:", error);
        setUser(null);
      }
    };

    window.addEventListener("auth:session-expired", handleSessionExpired);
    window.addEventListener("storage", handleStorageChange);
    return () => {
      window.removeEventListener("auth:session-expired", handleSessionExpired);
      window.removeEventListener("storage", handleStorageChange);
    };
  }, [clearAuthentication]);

  useEffect(() => {
    let cancelled = false;

    const initializeSession = async () => {
      const initializationVersion = authActionVersion.current;
      try {
        localStorage.removeItem("token");
        const csrf = await requestCsrfToken();
        if (cancelled || initializationVersion !== authActionVersion.current) {
          return;
        }
        setCsrfToken(csrf.csrfToken);

        try {
          const response = await getCurrentUser();
          if (cancelled || initializationVersion !== authActionVersion.current) {
            return;
          }
          setUser(response.user);
          localStorage.setItem("user", JSON.stringify(response.user));
        } catch (error) {
          if (cancelled || initializationVersion !== authActionVersion.current) {
            return;
          }
          if (error.response?.status === 401 || error.response?.status === 403) {
            clearAuthentication();
          } else {
            console.error("Unable to verify the saved session:", error);
          }
        }
      } catch (error) {
        if (cancelled) {
          return;
        }
        console.error("Unable to initialize the secure session:", error);
        clearAuthentication();
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    initializeSession();

    return () => {
      cancelled = true;
    };
  }, [clearAuthentication]);

  const saveAuthentication = (data) => {
    setCsrfToken(data.csrfToken);
    localStorage.setItem("user", JSON.stringify(data.user));
    setUser(data.user);
  };

  const updateUser = (updatedUser) => {
    const nextUser = { ...user, ...updatedUser };
    localStorage.setItem("user", JSON.stringify(nextUser));
    setUser(nextUser);
  };

  const register = async (userData) => {
    authActionVersion.current += 1;
    const data = await registerUser(userData);
    if (!data.requiresEmailVerification) {
      saveAuthentication(data);
    }
    return data;
  };

  const login = async (credentials) => {
    authActionVersion.current += 1;
    const data = await loginUser(credentials);
    saveAuthentication(data);
    return data;
  };

  const resendVerification = (email) => resendVerificationEmail(email);

  const logout = async () => {
    try {
      if (user) await logoutUser();
    } catch (error) {
      console.error("Server-side session revocation failed during logout:", error);
    }
    clearAuthentication();
  };

  const value = {
    user,
    loading,
    isAuthenticated: Boolean(user),
    register,
    login,
    resendVerification,
    getAuthErrorMessage,
    updateUser,
    clearAuthentication,
    logout,
  };

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
};