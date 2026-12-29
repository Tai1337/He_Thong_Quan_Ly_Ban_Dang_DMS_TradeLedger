import { useState, useEffect, useCallback, useRef } from 'react';
import { 
  getSalesOrders, 
  confirmSalesOrder, 
  bulkConfirmSalesOrders, 
  cancelSalesOrder, 
  assignTripSalesOrder, 
  confirmDeliverySalesOrder, 
  closeSalesOrder 
} from '../services/api';

export const useSalesOrders = (initialFilters = {}) => {
  const [data, setData] = useState([]);
  const [kpis, setKpis] = useState({
    totalOrders: 0,
    totalAmount: 0,
    totalDiscount: 0,
    totalOrderValue: 0,
    totalTons: '0.0000',
    totalCbm: '0.0000'
  });
  const [pagination, setPagination] = useState({
    page: 1,
    limit: 10,
    total: 0
  });
  
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [error, setError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const [selectedIds, setSelectedIds] = useState([]);
  const [sortBy, setSortBy] = useState('createdAt');
  const [sortOrder, setSortOrder] = useState('desc');

  // Trạng thái lưu trữ các giá trị lọc hiện tại
  const [appliedFilters, setAppliedFilters] = useState(initialFilters);
  const requestIdRef = useRef(0);

  const fetchOrders = useCallback(async (filtersToApply, page = pagination.page, limit = pagination.limit) => {
    const reqId = ++requestIdRef.current;
    setLoading(true);
    setError('');
    try {
      const result = await getSalesOrders({
        ...filtersToApply,
        page,
        limit,
        sortBy,
        sortOrder
      });
      if (reqId !== requestIdRef.current) return;

      setData(result.data || []);
      setKpis(result.kpis || {});
      if (result.pagination) {
        setPagination((prev) => {
          if (
            prev.page === result.pagination.page &&
            prev.limit === result.pagination.limit &&
            prev.total === result.pagination.total
          ) {
            return prev;
          }
          return result.pagination;
        });
      }
    } catch (err) {
      if (reqId !== requestIdRef.current) return;
      setError(err.message);
    } finally {
      if (reqId === requestIdRef.current) {
        setLoading(false);
      }
    }
  }, [pagination.page, pagination.limit, sortBy, sortOrder]);

  // Fetch khi appliedFilters, page, limit hoặc sort thay đổi
  useEffect(() => {
    Promise.resolve().then(() => fetchOrders(appliedFilters, pagination.page, pagination.limit));
  }, [fetchOrders, appliedFilters, pagination.page, pagination.limit, sortBy, sortOrder]);

  // Auto clear message sau 4s
  useEffect(() => {
    if (successMessage) {
      const timer = setTimeout(() => setSuccessMessage(''), 4000);
      return () => clearTimeout(timer);
    }
  }, [successMessage]);

  const applyFilters = (newFilters) => {
    setPagination(prev => ({ ...prev, page: 1 }));
    setSelectedIds([]);
    setAppliedFilters(newFilters);
  };
  
  const setPage = (newPage) => {
    setPagination(prev => ({ ...prev, page: newPage }));
  };

  const setLimit = (newLimit) => {
    setPagination(prev => ({ ...prev, limit: parseInt(newLimit, 10), page: 1 }));
  };

  const toggleSort = (field) => {
    if (sortBy === field) {
      setSortOrder(prev => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(field);
      setSortOrder('desc');
    }
  };

  // Selection handlers
  const toggleSelectAll = (checked) => {
    if (checked) {
      setSelectedIds(data.map(o => o.id));
    } else {
      setSelectedIds([]);
    }
  };

  const toggleSelectOne = (id) => {
    setSelectedIds(prev => 
      prev.includes(id) ? prev.filter(item => item !== id) : [...prev, id]
    );
  };

  const clearSelection = () => setSelectedIds([]);

  // Action handlers
  const handleConfirm = async (orderId) => {
    setActionLoading(true);
    setError('');
    try {
      const res = await confirmSalesOrder(orderId);
      setSuccessMessage(res.message || 'Xác nhận đơn hàng thành công');
      await fetchOrders(appliedFilters, pagination.page, pagination.limit);
      return true;
    } catch (err) {
      setError(err.message);
      return false;
    } finally {
      setActionLoading(false);
    }
  };

  const handleBulkConfirm = async () => {
    if (selectedIds.length === 0) return;

    const selectedRows = data.filter((o) => selectedIds.includes(o.id));
    const shortageRows = selectedRows.filter((o) => o.isShortage);
    if (shortageRows.length > 0) {
      setError(
        `Không thể xác nhận đơn hàng đang thiếu tồn kho: ${shortageRows.map((o) => o.orderCode).join(', ')}. Vui lòng kiểm tra RPT005 hoặc sửa số lượng trước khi xác nhận.`,
      );
      return false;
    }

    const nonPendingRows = selectedRows.filter(
      (o) => o.status !== 'PENDING' && o.status !== 'SUBMITTED',
    );
    if (nonPendingRows.length > 0) {
      setError(
        `Chỉ có thể xác nhận đơn ở trạng thái Chờ duyệt (PENDING/SUBMITTED). Vui lòng bỏ chọn: ${nonPendingRows.map((o) => o.orderCode).join(', ')}.`,
      );
      return false;
    }

    setActionLoading(true);
    setError('');
    try {
      const res = await bulkConfirmSalesOrders({ orderIds: selectedIds });
      if (res.failedCount > 0) {
        const failedMsg = (res.results?.failed || [])
          .map((f) => f.error || `Đơn #${f.id} lỗi`)
          .join(' | ');
        setError(`Xác nhận thất bại ${res.failedCount}/${res.total} đơn: ${failedMsg}`);
      }
      if (res.successCount > 0) {
        setSuccessMessage(`Đã xác nhận thành công ${res.successCount}/${res.total} đơn hàng`);
      }
      clearSelection();
      await fetchOrders(appliedFilters, pagination.page, pagination.limit);
      return res.failedCount === 0;
    } catch (err) {
      setError(err.message);
      return false;
    } finally {
      setActionLoading(false);
    }
  };

  const handleCancel = async (orderId, reason) => {
    setActionLoading(true);
    setError('');
    try {
      const res = await cancelSalesOrder(orderId, { reason });
      setSuccessMessage(res.message || 'Huỷ đơn hàng thành công');
      await fetchOrders(appliedFilters, pagination.page, pagination.limit);
      return true;
    } catch (err) {
      setError(err.message);
      return false;
    } finally {
      setActionLoading(false);
    }
  };

  const handleAssignTrip = async (orderId, tripId) => {
    setActionLoading(true);
    setError('');
    try {
      const res = await assignTripSalesOrder(orderId, { tripId });
      setSuccessMessage(res.message || 'Gán chuyến xe thành công');
      await fetchOrders(appliedFilters, pagination.page, pagination.limit);
      return true;
    } catch (err) {
      setError(err.message);
      return false;
    } finally {
      setActionLoading(false);
    }
  };

  const handleConfirmDelivery = async (orderId, isSuccess, note) => {
    setActionLoading(true);
    setError('');
    try {
      const res = await confirmDeliverySalesOrder(orderId, { isSuccess, note });
      setSuccessMessage(res.message || 'Xác nhận giao hàng thành công');
      await fetchOrders(appliedFilters, pagination.page, pagination.limit);
      return true;
    } catch (err) {
      setError(err.message);
      return false;
    } finally {
      setActionLoading(false);
    }
  };

  const handleClose = async (orderId) => {
    setActionLoading(true);
    setError('');
    try {
      const res = await closeSalesOrder(orderId);
      setSuccessMessage(res.message || 'Đóng đơn hàng thành công');
      await fetchOrders(appliedFilters, pagination.page, pagination.limit);
      return true;
    } catch (err) {
      setError(err.message);
      return false;
    } finally {
      setActionLoading(false);
    }
  };

  return {
    data,
    kpis,
    pagination,
    loading,
    actionLoading,
    error,
    successMessage,
    selectedIds,
    appliedFilters,
    sortBy,
    sortOrder,
    toggleSort,
    toggleSelectAll,
    toggleSelectOne,
    clearSelection,
    applyFilters,
    setPage,
    setLimit,
    handleConfirm,
    handleBulkConfirm,
    handleCancel,
    handleAssignTrip,
    handleConfirmDelivery,
    handleClose,
    refresh: () => fetchOrders(appliedFilters, pagination.page, pagination.limit)
  };
};
