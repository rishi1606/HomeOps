import React, { createContext, useContext, useState, useEffect } from 'react';
import { authApi, householdApi } from '../services/api.js';

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [households, setHouseholds] = useState([]);
  const [currentHousehold, setCurrentHousehold] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Initialize and check current authentication state
  const loadUser = async (preferredHouseholdId = null) => {
    try {
      setLoading(true);
      setError(null);
      const res = await authApi.getMe();
      if (res.success && res.data) {
        setUser(res.data.user);
        const fetchedHouseholds = res.data.households || [];
        setHouseholds(fetchedHouseholds);
        
        if (fetchedHouseholds.length > 0) {
          const targetId = preferredHouseholdId 
            || sessionStorage.getItem('homeops_selected_household');
          
          const matched = fetchedHouseholds.find(h => String(h.id) === String(targetId));
          const selected = matched || fetchedHouseholds[0];
          setCurrentHousehold(selected);
          sessionStorage.setItem('homeops_selected_household', selected.id);
        } else {
          setCurrentHousehold(null);
          sessionStorage.removeItem('homeops_selected_household');
        }
      }
    } catch (err) {
      setUser(null);
      setHouseholds([]);
      setCurrentHousehold(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadUser();
  }, []);

  const login = async (email, password) => {
    setError(null);
    const res = await authApi.login({ email, password });
    if (res.success) {
      await loadUser();
      return res;
    }
  };

  const register = async (name, email, password) => {
    setError(null);
    const res = await authApi.register({ name, email, password });
    if (res.success) {
      await loadUser();
      return res;
    }
  };

  const logout = async () => {
    try {
      await authApi.logout();
    } finally {
      setUser(null);
      setHouseholds([]);
      setCurrentHousehold(null);
      sessionStorage.removeItem('homeops_selected_household');
    }
  };

  const logoutAll = async () => {
    try {
      await authApi.logoutAll();
    } finally {
      setUser(null);
      setHouseholds([]);
      setCurrentHousehold(null);
      sessionStorage.removeItem('homeops_selected_household');
    }
  };

  const selectHousehold = (householdId) => {
    const selected = households.find(h => String(h.id) === String(householdId));
    if (selected) {
      setCurrentHousehold(selected);
      sessionStorage.setItem('homeops_selected_household', selected.id);
    }
  };

  const createHousehold = async (data) => {
    const res = await householdApi.create(data);
    if (res.success && res.data) {
      await loadUser(res.data.id);
    }
    return res;
  };

  const updateHousehold = async (data) => {
    if (!currentHousehold) return;
    const res = await householdApi.update(currentHousehold.id, data);
    if (res.success) {
      await loadUser(currentHousehold.id);
    }
    return res;
  };

  const deleteHousehold = async (householdId) => {
    const res = await householdApi.delete(householdId);
    if (res.success) {
      sessionStorage.removeItem('homeops_selected_household');
      await loadUser();
    }
    return res;
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        households,
        currentHousehold,
        loading,
        error,
        login,
        register,
        logout,
        logoutAll,
        selectHousehold,
        createHousehold,
        updateHousehold,
        deleteHousehold,
        refreshHouseholds: loadUser,
        refreshUser: loadUser
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
