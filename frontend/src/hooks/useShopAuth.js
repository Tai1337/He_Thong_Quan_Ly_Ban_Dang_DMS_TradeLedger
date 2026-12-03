import { useCallback, useEffect, useState } from 'react';
import {
  clearShopSession,
  getShopCustomerMe,
  getStoredShopToken,
  saveShopSession,
} from '../services/api';

const readStoredCustomer = () => {
  try {
    const raw = localStorage.getItem('shop_customer');
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};

export function useShopAuth() {
  const [customer, setCustomer] = useState(readStoredCustomer);
  const [refreshing, setRefreshing] = useState(false);

  const syncProfile = useCallback(async () => {
    const token = getStoredShopToken();
    if (!token) {
      setCustomer(null);
      return null;
    }
    setRefreshing(true);
    try {
      const res = await getShopCustomerMe();
      if (res?.customer) {
        saveShopSession(token, res.customer);
        setCustomer(res.customer);
        window.dispatchEvent(new CustomEvent('shop:auth-changed', { detail: res.customer }));
        return res.customer;
      }
      return null;
    } catch {
      clearShopSession();
      setCustomer(null);
      window.dispatchEvent(new CustomEvent('shop:auth-changed', { detail: null }));
      return null;
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    const onSync = () => {
      setCustomer(readStoredCustomer());
    };
    window.addEventListener('shop:auth-changed', onSync);
    window.addEventListener('storage', onSync);
    return () => {
      window.removeEventListener('shop:auth-changed', onSync);
      window.removeEventListener('storage', onSync);
    };
  }, []);

  useEffect(() => {
    if (getStoredShopToken()) {
      Promise.resolve().then(() => syncProfile());
    }
  }, [syncProfile]);

  const setSession = useCallback((token, customerData) => {
    saveShopSession(token, customerData);
    setCustomer(customerData);
    window.dispatchEvent(new CustomEvent('shop:auth-changed', { detail: customerData }));
  }, []);

  const logout = useCallback(() => {
    clearShopSession();
    setCustomer(null);
    window.dispatchEvent(new CustomEvent('shop:auth-changed', { detail: null }));
  }, []);

  return {
    customer,
    isAuthenticated: Boolean(customer && getStoredShopToken()),
    isApproved: customer?.approvalStatus === 'APPROVED',
    isStore: customer?.accountType === 'STORE',
    refreshing,
    syncProfile,
    setSession,
    logout,
  };
}
