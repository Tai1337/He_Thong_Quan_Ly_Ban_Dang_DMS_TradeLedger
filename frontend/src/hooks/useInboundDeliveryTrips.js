import { useState, useEffect, useCallback } from 'react';
import { getInboundDeliveryTrips } from '../services/api';

/**
 * Custom Hook quản lý nạp danh sách chuyến xe INBOUND (Hàng NCC về NPP)
 * Áp dụng Custom Hook Pattern theo quy tắc DMS-NPP
 */
export const useInboundDeliveryTrips = (filters) => {
  const [trips, setTrips] = useState([]);
  const [total, setTotal] = useState(0);
  const [summary, setSummary] = useState({ totalTrips: 0, dueCount: 0, completedCount: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const filterKey = JSON.stringify(filters);

  const fetchTrips = useCallback(async () => {
    const parsedFilters = JSON.parse(filterKey);
    setLoading(true);
    setError('');
    try {
      const res = await getInboundDeliveryTrips(parsedFilters);
      const list = res.data || [];
      setTrips(list);
      setTotal(res.total || 0);
      if (res.summary) {
        setSummary(res.summary);
      } else {
        setSummary({
          totalTrips: res.total || list.length,
          dueCount: list.filter((t) => t.isDueForReceiving && t.status !== 'COMPLETED').length,
          completedCount: list.filter((t) => t.status === 'COMPLETED').length,
        });
      }
    } catch (err) {
      setError(err.message || 'Lỗi khi tải danh sách chuyến xe hàng về');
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
