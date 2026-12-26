import { useState, useEffect, useCallback } from 'react';
import { getDeliveryTripsList } from '../services/api';

/**
 * Custom Hook quản lý nạp danh sách chuyến xe vận chuyển (DeliveryTrip)
 * Áp dụng Custom Hook Pattern theo quy tắc DMS-NPP
 */
export const useDeliveryTrips = (filters) => {
  const [trips, setTrips] = useState([]);
  const [total, setTotal] = useState(0);
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const filterKey = JSON.stringify(filters);

  const fetchTrips = useCallback(async () => {
    const parsedFilters = JSON.parse(filterKey);
    setLoading(true);
    setError('');
    try {
      const res = await getDeliveryTripsList(parsedFilters);
      setTrips(res.data || []);
      setTotal(res.total || 0);
      setSummary(res.summary || null);
    } catch (err) {
      setError(err.message || 'Lỗi khi tải danh sách chuyến xe');
    } finally {
      setLoading(false);
    }
  }, [filterKey]);

  useEffect(() => {
    Promise.resolve().then(() => fetchTrips());
  }, [fetchTrips]);

  return {
    trips,
    total,
    summary,
    loading,
    error,
    refetch: fetchTrips
  };
};
