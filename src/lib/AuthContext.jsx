import React, { createContext, useState, useContext, useEffect, useCallback } from 'react';
import { base44, supabase } from '@/api/base44Client';

// Sign-in runs on Omega UI's own database. The app itself is public; pages that
// need a person ask for sign-in themselves.
const AuthContext = createContext();
const APP_SETTINGS = { public_settings: 'public_without_login' };

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [isLoadingAuth, setIsLoadingAuth] = useState(true);
  const [authChecked, setAuthChecked] = useState(false);

  const checkUserAuth = useCallback(async () => {
    try {
      const signedIn = await base44.auth.isAuthenticated();
      setUser(signedIn ? await base44.auth.me() : null);
      setIsAuthenticated(signedIn);
    } catch (error) {
      console.error('Could not load the signed-in user:', error);
      setUser(null);
      setIsAuthenticated(false);
    } finally {
      setIsLoadingAuth(false);
      setAuthChecked(true);
    }
  }, []);

  useEffect(() => {
    checkUserAuth();
    const { data } = supabase.auth.onAuthStateChange((event) => {
      // Not awaited here: the sign-in library must finish its own step first.
      if (event === 'SIGNED_IN' || event === 'SIGNED_OUT') setTimeout(checkUserAuth, 0);
    });
    return () => data?.subscription?.unsubscribe();
  }, [checkUserAuth]);

  const logout = (shouldRedirect = true) => {
    setUser(null);
    setIsAuthenticated(false);
    base44.auth.logout(shouldRedirect ? window.location.href : undefined);
  };

  return (
    <AuthContext.Provider value={{
      user,
      isAuthenticated,
      isLoadingAuth,
      isLoadingPublicSettings: false,
      authError: null,
      appPublicSettings: APP_SETTINGS,
      authChecked,
      logout,
      navigateToLogin: () => base44.auth.redirectToLogin(window.location.href),
      checkUserAuth,
      checkAppState: checkUserAuth,
    }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within an AuthProvider');
  return context;
};
