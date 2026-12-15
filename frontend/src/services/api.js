import { buildDistributorParams, getActiveDistributorId } from '../utils/activeDistributor';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3001/api';

const getAuthHeaders = (extra = {}) => {
  const token = localStorage.getItem('access_token');
  return {
    ...extra,
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
};

// Kiểm tra endpoint công khai / Web Shop khách hàng (không gắn DMS staff token hoặc ép logout DMS)
const isPublicOrCustomerUrl = (url) => {
  const path = String(url || '');
  if (path.includes('/shop/admin/')) return false;
  if (path.includes('/media/admin-')) return false;
  if (path.includes('/payments/admin/')) return false;
  return (
    /\/(auth\/)?login(\?|$)/.test(path) ||
    /\/(auth\/)?refresh(\?|$)/.test(path) ||
    path.includes('/shop/') ||
    path.includes('/media/cloudinary-config') ||
    path.includes('/media/registration-') ||
    path.includes('/payments/orders/') ||
    path.includes('/payments/sandbox/') ||
    /\/api\/health(\?|$)/.test(path)
  );
};

let pendingRefreshPromise = null;

const refreshDmsAccessToken = async () => {
  if (pendingRefreshPromise) return pendingRefreshPromise;
  pendingRefreshPromise = (async () => {
    try {
      const res = await globalThis.fetch(`${API_URL}/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({}),
      });
      if (!res.ok) return null;
      const data = await res.json();
      if (data?.accessToken) {
        localStorage.setItem('access_token', data.accessToken);
        return data.accessToken;
      }
      return null;
    } catch {
      return null;
    } finally {
      pendingRefreshPromise = null;
    }
  })();
  return pendingRefreshPromise;
};

const apiFetch = async (url, options = {}) => {
  if (isPublicOrCustomerUrl(url)) {
    return globalThis.fetch(url, options);
  }

  const buildReqOptions = (overrideToken) => {
    const token = overrideToken || localStorage.getItem('access_token');
    const existingHeaders = options.headers || {};
    const headers =
      existingHeaders instanceof Headers
        ? Object.fromEntries(existingHeaders.entries())
        : { ...existingHeaders };
    if (token && !headers.Authorization && !headers.authorization) {
      headers.Authorization = `Bearer ${token}`;
    }
    return {
      ...options,
      credentials: 'include',
      headers,
    };
  };

  let response = await globalThis.fetch(url, buildReqOptions());

  if (response.status === 401 && !options.__retried && !String(url).includes('/change-password')) {
    const newToken = await refreshDmsAccessToken();
    if (newToken) {
      response = await globalThis.fetch(url, {
        ...buildReqOptions(newToken),
        __retried: true,
      });
    } else {
      localStorage.removeItem('current_user');
      localStorage.removeItem('access_token');
      window.dispatchEvent(new CustomEvent('dms:unauthorized'));
    }
  }

  return response;
};

// Mọi lệnh fetch() trong api.js tự động đi qua apiFetch để gắn JWT + cookie + auto refresh/logout 401
const fetch = apiFetch;

export const downloadAuthenticatedFile = async (url, fallbackName = 'export.xlsx') => {
  const response = await apiFetch(url);
  if (!response.ok) {
    let errMsg = 'Không thể tải tệp xuất báo cáo';
    try {
      const errData = await response.json();
      errMsg = errData.message || errData.error || errMsg;
    } catch {
      // ignore json parse error
    }
    throw new Error(errMsg);
  }
  const blob = await response.blob();
  const disposition = response.headers.get('content-disposition') || '';
  const match = disposition.match(/filename\*?=(?:UTF-8'')?"?([^";\n]+)"?/i);
  const fileName = match?.[1] ? decodeURIComponent(match[1]) : fallbackName;

  const blobUrl = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = blobUrl;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(blobUrl), 1500);
};

const getCurrentUserId = () => {
  try {
    const saved = localStorage.getItem('current_user');
    const parsed = saved ? JSON.parse(saved) : null;
    return parsed?.id || undefined;
  } catch {
    return undefined;
  }
};

export const login = async (email, password) => {
  const response = await globalThis.fetch(`${API_URL}/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ email, password })
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || data.message || 'Đăng nhập thất bại');
  }
  return data;
};

export const getCurrentUserProfile = async () => {
  const response = await apiFetch(`${API_URL}/auth/me`);
  if (!response.ok) {
    throw new Error('Phiên đăng nhập không hợp lệ hoặc đã hết hạn');
  }
  return response.json();
};

export const logoutSession = async () => {
  try {
    await apiFetch(`${API_URL}/auth/logout`, { method: 'POST' });
  } catch {
    // ignore logout network error
  }
};

// --- SALES ORDERS ---

export const getSalesOrders = async (filters = {}) => {
  const cleanFilters = buildDistributorParams(filters);

  const queryParams = new URLSearchParams(cleanFilters).toString();
  const response = await fetch(`${API_URL}/sales-orders?${queryParams}`);
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || 'Lỗi khi tải danh sách đơn hàng');
  }
  return data;
};

export const getSalesOrderById = async (id, distributorId = getActiveDistributorId()) => {
  const response = await fetch(`${API_URL}/sales-orders/${id}?distributorId=${distributorId}`);
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || 'Lỗi khi tải chi tiết đơn hàng');
  }
  return data;
};

export const createSalesOrder = async (payload) => {
  const distId = payload?.distributorId || getActiveDistributorId(undefined, { allowAll: false });
  const response = await fetch(`${API_URL}/sales-orders`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...payload, ...(distId ? { distributorId: distId } : {}) })
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || 'Lỗi khi tạo đơn hàng mới');
  }
  return data;
};


export const confirmSalesOrder = async (id, payload = {}) => {
  const distId = payload?.distributorId || getActiveDistributorId(undefined, { allowAll: false });
  const changedById = payload?.changedById || getCurrentUserId();
  const response = await fetch(`${API_URL}/sales-orders/${id}/confirm`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      ...payload,
      ...(distId ? { distributorId: distId } : {}),
      ...(changedById ? { changedById } : {}),
    })
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || 'Lỗi khi xác nhận đơn hàng');
  }
  return data;
};

export const bulkConfirmSalesOrders = async (payload) => {
  const distId = payload?.distributorId || getActiveDistributorId(undefined, { allowAll: false });
  const changedById = payload?.changedById || getCurrentUserId();
  const response = await fetch(`${API_URL}/sales-orders/bulk-confirm`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      ...payload,
      ...(distId ? { distributorId: distId } : {}),
      ...(changedById ? { changedById } : {}),
    })
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || 'Lỗi khi xác nhận hàng loạt');
  }
  return data;
};

export const cancelSalesOrder = async (id, payload) => {
  const response = await fetch(`${API_URL}/sales-orders/${id}/cancel`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || 'Lỗi khi huỷ đơn hàng');
  }
  return data;
};

export const assignTripSalesOrder = async (id, payload) => {
  const response = await fetch(`${API_URL}/sales-orders/${id}/assign-trip`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || 'Lỗi khi gán chuyến xe');
  }
  return data;
};

export const confirmDeliverySalesOrder = async (id, payload) => {
  const response = await fetch(`${API_URL}/sales-orders/${id}/confirm-delivery`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || 'Lỗi khi xác nhận giao hàng');
  }
  return data;
};

export const closeSalesOrder = async (id, payload = {}) => {
  const response = await fetch(`${API_URL}/sales-orders/${id}/close`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || 'Lỗi khi đóng đơn hàng');
  }
  return data;
};

export const updateSalesOrderItemQty = async (orderId, itemId, payload) => {
  const distId = payload?.distributorId || getActiveDistributorId(undefined, { allowAll: false });
  const changedById = payload?.changedById || getCurrentUserId();
  const response = await fetch(`${API_URL}/sales-orders/${orderId}/items/${itemId}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      ...payload,
      ...(distId ? { distributorId: distId } : {}),
      ...(changedById ? { changedById } : {}),
    })
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || 'Lỗi khi cập nhật số lượng mặt hàng');
  }
  return data;
};

export const addSalesOrderItem = async (orderId, payload) => {
  const distId = payload?.distributorId || getActiveDistributorId(undefined, { allowAll: false });
  const changedById = payload?.changedById || getCurrentUserId();
  const response = await fetch(`${API_URL}/sales-orders/${orderId}/items`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      ...payload,
      ...(distId ? { distributorId: distId } : {}),
      ...(changedById ? { changedById } : {}),
    })
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || 'Lỗi khi thêm sản phẩm vào đơn hàng');
  }
  return data;
};

export const removeSalesOrderItem = async (orderId, itemId, payload = {}) => {
  const distId = payload?.distributorId || getActiveDistributorId(undefined, { allowAll: false });
  const changedById = payload?.changedById || getCurrentUserId();
  const response = await fetch(`${API_URL}/sales-orders/${orderId}/items/${itemId}`, {
    method: 'DELETE',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      ...payload,
      ...(distId ? { distributorId: distId } : {}),
      ...(changedById ? { changedById } : {}),
    })
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || 'Lỗi khi xoá sản phẩm khỏi đơn hàng');
  }
  return data;
};

export const syncSalesOrderItems = async (orderId, payload = {}) => {
  const distId = payload?.distributorId || getActiveDistributorId(undefined, { allowAll: false });
  const changedById = payload?.changedById || getCurrentUserId();
  const response = await fetch(`${API_URL}/sales-orders/${orderId}/sync-items`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      ...payload,
      ...(distId ? { distributorId: distId } : {}),
      ...(changedById ? { changedById } : {}),
    })
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || data.message || 'Lỗi khi lưu thay đổi đơn hàng');
  }
  return data;
};

// --- MASTER DATA ---

export const getWarehouses = async (distributorId) => {
  const resolved = getActiveDistributorId(distributorId);
  const query = resolved ? `?distributorId=${resolved}` : '';
  const response = await fetch(`${API_URL}/master/warehouses${query}`);
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || 'Lỗi khi tải danh sách kho');
  }
  return data;
};

export const getRetailers = async (params = {}) => {
  const query = new URLSearchParams(buildDistributorParams(params)).toString();
  const response = await fetch(`${API_URL}/master/retailers?${query}`);
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || 'Lỗi khi tải danh sách đại lý');
  }
  return data;
};

export const getDeliveryTrips = async (params = {}) => {
  const query = new URLSearchParams(buildDistributorParams(params)).toString();
  const response = await fetch(`${API_URL}/master/delivery-trips?${query}`);
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || 'Lỗi khi tải danh sách chuyến xe');
  }
  return data;
};

export const getSalesReps = async (params = {}) => {
  const query = new URLSearchParams(buildDistributorParams(params)).toString();
  const response = await fetch(`${API_URL}/master/sales-reps?${query}`);
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || 'Lỗi khi tải danh sách VNBH');
  }
  return data;
};

export const getProducts = async (params = {}) => {
  const query = new URLSearchParams(params).toString();
  const response = await fetch(`${API_URL}/master/products?${query}`);
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || 'Lỗi khi tải danh sách sản phẩm');
  }
  return data;
};

export const getSuppliers = async (params = {}) => {
  const query = new URLSearchParams(params).toString();
  const response = await fetch(`${API_URL}/master/suppliers?${query}`);
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || 'Lỗi khi tải danh sách nhà cung cấp');
  }
  return data;
};

// --- PURCHASE ORDERS ---

export const getPurchaseOrders = async (filters = {}) => {
  const cleanFilters = buildDistributorParams(filters);

  const queryParams = new URLSearchParams(cleanFilters).toString();
  const response = await fetch(`${API_URL}/purchase-orders?${queryParams}`);
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || data.message || 'Lỗi khi tải danh sách đơn đặt hàng mua');
  }
  return data;
};

export const getPurchaseOrderById = async (id, distributorId = getActiveDistributorId()) => {
  const response = await fetch(`${API_URL}/purchase-orders/${id}?distributorId=${distributorId}`);
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || data.message || 'Lỗi khi tải chi tiết đơn đặt hàng mua');
  }
  return data;
};

export const getReplenishmentSuggestions = async (warehouseId, distributorId = getActiveDistributorId()) => {
  const params = new URLSearchParams({ distributorId });
  if (warehouseId) params.set('warehouseId', warehouseId);
  const response = await fetch(`${API_URL}/purchase-orders/replenishment-suggestions?${params.toString()}`);
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || data.message || 'Lỗi khi tải tồn kho gợi ý đặt hàng');
  }
  return data;
};

export const createPurchaseOrder = async (payload) => {
  const distId = payload?.distributorId || getActiveDistributorId(undefined, { allowAll: false });
  const response = await fetch(`${API_URL}/purchase-orders`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...payload, ...(distId ? { distributorId: distId } : {}) })
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || data.message || 'Lỗi khi tạo đơn đặt hàng mua mới');
  }
  return data;
};

export const updatePurchaseOrder = async (id, payload) => {
  const response = await fetch(`${API_URL}/purchase-orders/${id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || data.message || 'Lỗi khi cập nhật đơn hàng');
  }
  return data;
};

export const sendPurchaseOrderToSupplier = async (id, payload = {}) => {
  const response = await fetch(`${API_URL}/purchase-orders/${id}/send`, {
    method: 'PATCH',
    headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload)
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || data.message || 'Lỗi khi gửi đơn đặt hàng chờ Admin duyệt');
  }
  return data;
};

export const approvePurchaseOrder = async (id, payload = {}) => {
  const response = await fetch(`${API_URL}/purchase-orders/${id}/approve`, {
    method: 'PATCH',
    headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload)
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || data.message || 'Lỗi khi phê duyệt đơn đặt hàng mua');
  }
  return data;
};

export const rejectPurchaseOrder = async (id, payload) => {
  const response = await fetch(`${API_URL}/purchase-orders/${id}/reject`, {
    method: 'PATCH',
    headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload)
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || data.message || 'Lỗi khi từ chối đơn đặt hàng mua');
  }
  return data;
};

export const cancelPurchaseOrder = async (id, payload) => {
  const response = await fetch(`${API_URL}/purchase-orders/${id}/cancel`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || data.message || 'Lỗi khi huỷ đơn hàng');
  }
  return data;
};

export const receiveGoodsPurchaseOrder = async (id, payload) => {
  const response = await fetch(`${API_URL}/purchase-orders/${id}/receive`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || data.message || 'Lỗi khi nhận hàng nhập kho');
  }
  return data;
};

export const closePartialPurchaseOrder = async (id, payload) => {
  const response = await fetch(`${API_URL}/purchase-orders/${id}/close-partial`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || data.message || 'Lỗi khi đóng đơn thiếu hàng');
  }
  return data;
};

export const getPurchaseOrderDiscrepancies = async (filters = {}) => {
  const cleanFilters = buildDistributorParams(filters);

  const queryParams = new URLSearchParams(cleanFilters).toString();
  const response = await fetch(`${API_URL}/purchase-orders/discrepancies?${queryParams}`);
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || 'Lỗi khi tải báo cáo chênh lệch nhận hàng');
  }
  return data;
};

export const exportPurchaseOrdersExcel = (filters = {}) => {
  const cleanFilters = buildDistributorParams(filters);
  const queryParams = new URLSearchParams(cleanFilters).toString();
  return downloadAuthenticatedFile(`${API_URL}/purchase-orders/export?${queryParams}`, 'Danh_Sach_PO.xlsx');
};


// --- REPORTS & EXPORT ---

export const getReportRpt005 = async (filters = {}) => {
  const query = new URLSearchParams(buildDistributorParams(filters)).toString();
  const response = await fetch(`${API_URL}/reports/rpt005?${query}`);
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || 'Lỗi tải dữ liệu RPT005');
  }
  return data;
};

export const getReportRpt057 = async (filters = {}) => {
  const cleanFilters = buildDistributorParams(filters);
  const query = new URLSearchParams(cleanFilters).toString();
  const response = await fetch(`${API_URL}/reports/rpt057?${query}`);
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || data.message || 'Lỗi tải dữ liệu RPT057');
  }
  return data;
};

export const exportReportRpt057 = (filters = {}) => {
  const cleanFilters = { ...buildDistributorParams(filters), export: 'excel' };
  const query = new URLSearchParams(cleanFilters).toString();
  return downloadAuthenticatedFile(`${API_URL}/reports/rpt057?${query}`, 'RPT057_Doanh_So.xlsx');
};

export const getReportRpt061 = async (filters = {}) => {
  const cleanFilters = buildDistributorParams(filters);
  const query = new URLSearchParams(cleanFilters).toString();
  const response = await fetch(`${API_URL}/reports/rpt061?${query}`);
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || data.message || 'Lỗi tải dữ liệu RPT061');
  }
  return data;
};

export const exportReportRpt061 = (filters = {}) => {
  const cleanFilters = { ...buildDistributorParams(filters), export: 'excel' };
  const query = new URLSearchParams(cleanFilters).toString();
  return downloadAuthenticatedFile(`${API_URL}/reports/rpt061?${query}`, 'RPT061_Bao_Cao_Line_Item.xlsx');
};

export const exportReportExcel = (reportType, filters = {}) => {
  const resolvedFilters = buildDistributorParams(filters);
  const cleanFilters = { ...resolvedFilters, export: 'excel', _t: String(Date.now()) };
  const query = new URLSearchParams(cleanFilters).toString();

  let endpoint = `${API_URL}/reports/${reportType}?${query}`;
  if (reportType === 'sales-orders') {
    endpoint = `${API_URL}/sales-orders/export?${new URLSearchParams({ ...resolvedFilters, _t: String(Date.now()) }).toString()}`;
  } else if (reportType === 'purchase-orders') {
    endpoint = `${API_URL}/purchase-orders/export?${new URLSearchParams({ ...resolvedFilters, _t: String(Date.now()) }).toString()}`;
  }
  return downloadAuthenticatedFile(endpoint, `${reportType}.xlsx`);
};

export const getProfitLossStatement = async (filters = {}, signal) => {
  const queryParams = new URLSearchParams(buildDistributorParams(filters)).toString();
  const response = await fetch(`${API_URL}/reports/profit-and-loss?${queryParams}`, { signal });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.message || 'Lỗi khi tải báo cáo lãi lỗ');
  }
  return data;
};

export const exportProfitLossExcel = (filters = {}) => {
  const queryParams = new URLSearchParams(buildDistributorParams(filters)).toString();
  return downloadAuthenticatedFile(`${API_URL}/reports/profit-and-loss/export?${queryParams}`, 'Bao_Cao_KQKD_PnL.xlsx');
};

export const getOperationsGantt = async (filters = {}, signal) => {
  const cleanFilters = buildDistributorParams(filters);
  const queryParams = new URLSearchParams(cleanFilters).toString();
  const response = await fetch(`${API_URL}/reports/operations-gantt?${queryParams}`, { signal });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.message || data.error || 'Lỗi khi tải biểu đồ tiến độ vận hành');
  }
  return data;
};

const fetchFinanceReport = async (endpoint, filters = {}, signal) => {
  const cleanFilters = buildDistributorParams(filters);
  const queryParams = new URLSearchParams(cleanFilters).toString();
  const response = await fetch(`${API_URL}/reports/${endpoint}?${queryParams}`, { signal });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.message || data.error || `Lỗi khi tải báo cáo ${endpoint}`);
  }
  return data;
};

export const exportFinanceReportExcel = (endpoint, filters = {}) => {
  const cleanFilters = { ...buildDistributorParams(filters), export: 'excel' };
  const queryParams = new URLSearchParams(cleanFilters).toString();
  return downloadAuthenticatedFile(`${API_URL}/reports/${endpoint}?${queryParams}`, `${endpoint}.xlsx`);
};

export const getArAgingReport = (filters = {}, signal) =>
  fetchFinanceReport('ar-aging', filters, signal);

export const getCashFlowReport = (filters = {}, signal) =>
  fetchFinanceReport('cash-flow', filters, signal);

export const createOperatingExpense = async (payload) => {
  const distId = payload?.distributorId || getActiveDistributorId(undefined, { allowAll: false });
  const response = await fetch(`${API_URL}/reports/expenses`, {
    method: 'POST',
    headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ ...payload, ...(distId ? { distributorId: distId } : {}) }),
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.message || data.error || 'Lỗi khi ghi nhận chi phí vận hành');
  }
  return data;
};

export const deleteOperatingExpense = async (id) => {
  const distId = getActiveDistributorId();
  const response = await fetch(`${API_URL}/reports/expenses/${id}?distributorId=${distId}`, {
    method: 'DELETE',
    headers: getAuthHeaders(),
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.message || data.error || 'Lỗi khi xóa khoản chi phí');
  }
  return data;
};

export const getPurchasePromoReport = (filters = {}, signal) =>
  fetchFinanceReport('purchase-promo', filters, signal);

export const getDistributorPerformanceReport = (filters = {}, signal) =>
  fetchFinanceReport('distributor-performance', filters, signal);

// --- PHÂN LUỒNG BÁN HÀNG (SALES ROUTES) ---

export const getSalesRoutes = async (filters = {}) => {
  const query = new URLSearchParams(buildDistributorParams(filters)).toString();
  const response = await fetch(`${API_URL}/sales-routes?${query}`);
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.message || 'Lỗi khi tải tuyến bán hàng');
  }
  return data;
};

export const getSalesRoutesWeekly = async (filters = {}) => {
  const query = new URLSearchParams(buildDistributorParams(filters)).toString();
  const response = await fetch(`${API_URL}/sales-routes/weekly?${query}`);
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.message || 'Lỗi khi tải lịch phân luồng tuần');
  }
  return data;
};

export const createSalesRoute = async (payload) => {
  const response = await fetch(`${API_URL}/sales-routes`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.message || 'Lỗi khi tạo tuyến bán hàng');
  }
  return data;
};

export const updateSalesRoute = async (id, payload) => {
  const response = await fetch(`${API_URL}/sales-routes/${id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.message || 'Lỗi khi cập nhật tuyến bán hàng');
  }
  return data;
};

export const deleteSalesRoute = async (id) => {
  const response = await fetch(`${API_URL}/sales-routes/${id}`, { method: 'DELETE' });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.message || 'Lỗi khi xóa tuyến bán hàng');
  }
  return data;
};

export const getInventoryRpt083 = async (filters = {}) => {
  const queryParams = new URLSearchParams(buildDistributorParams(filters)).toString();
  const response = await fetch(`${API_URL}/inventory/rpt083?${queryParams}`);
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || 'Lỗi khi tải báo cáo tồn kho');
  }
  return data;
};

// --- SỔ NHẬT KÝ GIAO DỊCH KHO (INVENTORY TRANSACTIONS) ---

export const getInventoryTransactions = async (filters = {}) => {
  const cleanFilters = buildDistributorParams(filters);
  const queryParams = new URLSearchParams(cleanFilters).toString();
  const response = await fetch(`${API_URL}/inventory/transactions?${queryParams}`);
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || 'Lỗi khi tải nhật ký giao dịch kho');
  }
  return data;
};

export const exportInventoryTransactions = (filters = {}) => {
  const cleanFilters = buildDistributorParams(filters);
  const queryParams = new URLSearchParams(cleanFilters).toString();
  return downloadAuthenticatedFile(`${API_URL}/inventory/transactions/export?${queryParams}`, 'Nhat_Ky_Kho.xlsx');
};

export const exportInventoryRpt083Excel = (filters = {}) => {
  const cleanFilters = buildDistributorParams(filters);
  const queryParams = new URLSearchParams(cleanFilters).toString();
  return downloadAuthenticatedFile(`${API_URL}/inventory/rpt083/export?${queryParams}`, 'RPT083_Ton_Kho_NPP.xlsx');
};

// --- NHẬP KHO ĐẶT HÀNG THEO CHUYẾN XE (INBOUND GOODS RECEIVING) ---

export const getInboundDeliveryTrips = async (filters = {}) => {
  const cleanFilters = buildDistributorParams(filters);

  const queryParams = new URLSearchParams(cleanFilters).toString();
  const response = await fetch(`${API_URL}/purchase/receiving/trips?${queryParams}`);
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || 'Lỗi khi tải danh sách chuyến xe hàng về');
  }
  return data;
};

export const getInboundTripDetail = async (tripId, distributorId = getActiveDistributorId()) => {
  const response = await fetch(`${API_URL}/purchase/receiving/trips/${tripId}?distributorId=${distributorId}`);
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || 'Lỗi khi tải chi tiết chuyến xe');
  }
  return data;
};

export const receiveTripGoods = async (tripId, payload) => {
  const response = await fetch(`${API_URL}/purchase/receiving/trips/${tripId}/receive`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || data.message || 'Lỗi khi thực hiện nhập kho');
  }
  return data;
};

// --- WEB BÁN HÀNG MỚI (TRADELEDGER STOREFRONT, VIETQR/COD, CLOUDINARY, ADMIN APPROVAL) ---

const SHOP_TOKEN_KEY = 'shop_access_token';
const SHOP_CUSTOMER_KEY = 'shop_customer';

const getShopAuthHeaders = (extra = {}) => {
  const token = localStorage.getItem(SHOP_TOKEN_KEY);
  return {
    ...extra,
    ...(token ? { Authorization: `Bearer ${token}`, 'x-shop-token': token } : {}),
  };
};

const parseJsonOrThrow = async (response, fallbackMessage) => {
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const err = new Error(data.message || data.error || fallbackMessage);
    if (data.fieldErrors) err.fieldErrors = data.fieldErrors;
    if (data.errorStep) err.errorStep = data.errorStep;
    throw err;
  }
  return data;
};

export const getStoredShopToken = () => localStorage.getItem(SHOP_TOKEN_KEY);

export const saveShopSession = (token, customer) => {
  if (token) localStorage.setItem(SHOP_TOKEN_KEY, token);
  if (customer) localStorage.setItem(SHOP_CUSTOMER_KEY, JSON.stringify(customer));
};

export const clearShopSession = () => {
  localStorage.removeItem(SHOP_TOKEN_KEY);
  localStorage.removeItem(SHOP_CUSTOMER_KEY);
};

export const checkShopRegistrationAvailability = async (payload) => {
  const response = await fetch(`${API_URL}/shop/auth/check-availability`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJsonOrThrow(response, 'Không thể kiểm tra dữ liệu đăng ký');
};

export const registerShopCustomer = async (payload) => {
  const response = await fetch(`${API_URL}/shop/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJsonOrThrow(response, 'Đăng ký tài khoản thất bại');
};

export const loginShopCustomer = async (phone, password) => {
  const response = await fetch(`${API_URL}/shop/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ phone, password }),
  });
  return parseJsonOrThrow(response, 'Đăng nhập thất bại');
};

export const getShopCustomerMe = async () => {
  const response = await fetch(`${API_URL}/shop/auth/me`, {
    headers: getShopAuthHeaders(),
  });
  return parseJsonOrThrow(response, 'Không thể tải hồ sơ khách hàng');
};

export const resubmitShopRegistration = async (payload) => {
  const response = await fetch(`${API_URL}/shop/auth/resubmit`, {
    method: 'PATCH',
    headers: getShopAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  return parseJsonOrThrow(response, 'Không thể gửi lại hồ sơ duyệt');
};

export const getShopDistributors = async () => {
  const response = await fetch(`${API_URL}/shop/distributors`);
  return parseJsonOrThrow(response, 'Lỗi khi tải danh sách Nhà Phân Phối');
};

export const getShopBanners = async () => {
  const response = await fetch(`${API_URL}/shop/banners`);
  return parseJsonOrThrow(response, 'Lỗi khi tải banner cửa hàng');
};

export const getShopPromotions = async (distributorId) => {
  const query = distributorId ? `?distributorId=${encodeURIComponent(distributorId)}` : '';
  const response = await fetch(`${API_URL}/shop/promotions${query}`);
  return parseJsonOrThrow(response, 'Lỗi khi tải chương trình khuyến mãi');
};

export const getShopCategories = async () => {
  const response = await fetch(`${API_URL}/shop/categories`);
  return parseJsonOrThrow(response, 'Lỗi khi tải danh mục sản phẩm');
};

export const getShopProducts = async (params = {}) => {
  const clean = {};
  Object.keys(params).forEach((k) => {
    if (params[k] !== undefined && params[k] !== null && params[k] !== '') {
      clean[k] = params[k];
    }
  });
  const query = new URLSearchParams(clean).toString();
  const response = await fetch(`${API_URL}/shop/products${query ? `?${query}` : ''}`);
  return parseJsonOrThrow(response, 'Lỗi khi tải danh sách sản phẩm');
};

export const getShopProductDetail = async (id, params = {}) => {
  const clean = {};
  Object.keys(params).forEach((k) => {
    if (params[k] !== undefined && params[k] !== null && params[k] !== '') {
      clean[k] = params[k];
    }
  });
  const query = new URLSearchParams(clean).toString();
  const response = await fetch(`${API_URL}/shop/products/${id}${query ? `?${query}` : ''}`);
  return parseJsonOrThrow(response, 'Lỗi khi tải chi tiết sản phẩm');
};

export const evaluateShopCart = async (payload) => {
  const response = await fetch(`${API_URL}/shop/cart/evaluate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJsonOrThrow(response, 'Lỗi khi tính khuyến mãi giỏ hàng');
};

export const placeShopOrder = async (payload) => {
  const response = await fetch(`${API_URL}/shop/orders`, {
    method: 'POST',
    headers: getShopAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  return parseJsonOrThrow(response, 'Đặt hàng thất bại');
};

export const getShopMyOrders = async () => {
  const response = await fetch(`${API_URL}/shop/my-orders`, {
    headers: getShopAuthHeaders(),
  });
  return parseJsonOrThrow(response, 'Lỗi khi tải lịch sử đơn hàng');
};

export const getShopOrderDetail = async (orderCode) => {
  const response = await fetch(`${API_URL}/shop/orders/${encodeURIComponent(orderCode)}`);
  return parseJsonOrThrow(response, 'Không tìm thấy đơn hàng');
};

// --- THANH TOÁN VIETQR & COD ---

export const getOrderPaymentInfo = async (orderCode) => {
  const response = await fetch(`${API_URL}/payments/orders/${encodeURIComponent(orderCode)}`);
  return parseJsonOrThrow(response, 'Không thể tải thông tin thanh toán đơn hàng');
};

export const regenerateOrderVietQr = async (orderCode) => {
  const response = await fetch(
    `${API_URL}/payments/orders/${encodeURIComponent(orderCode)}/regenerate-vietqr`,
    { method: 'POST' },
  );
  return parseJsonOrThrow(response, 'Không thể tạo lại mã VietQR');
};

export const simulateVietQrSandboxPaid = async (orderCode) => {
  const response = await fetch(
    `${API_URL}/payments/sandbox/confirm/${encodeURIComponent(orderCode)}`,
    { method: 'POST' },
  );
  return parseJsonOrThrow(response, 'Giả lập webhook VietQR thất bại');
};

export const adminConfirmVietQrPayment = async (orderCode, note = '') => {
  const response = await fetch(
    `${API_URL}/payments/admin/confirm/${encodeURIComponent(orderCode)}`,
    {
      method: 'POST',
      headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
      credentials: 'include',
      body: JSON.stringify({ note }),
    },
  );
  return parseJsonOrThrow(response, 'Xác nhận chuyển khoản thất bại');
};

// --- CLOUDINARY MEDIA UPLOAD ---

export const getCloudinaryPublicConfig = async () => {
  const response = await fetch(`${API_URL}/media/cloudinary-config`);
  return parseJsonOrThrow(response, 'Không thể đọc cấu hình Cloudinary');
};

export const getRegistrationUploadSignature = async () => {
  const response = await fetch(`${API_URL}/media/registration-signature`, {
    method: 'POST',
  });
  return parseJsonOrThrow(response, 'Không thể lấy chữ ký tải ảnh Cloudinary');
};

export const getAdminUploadSignature = async (folder = 'storefront') => {
  const response = await fetch(`${API_URL}/media/admin-signature`, {
    method: 'POST',
    headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
    credentials: 'include',
    body: JSON.stringify({ folder }),
  });
  return parseJsonOrThrow(response, 'Không thể lấy chữ ký tải ảnh Cloudinary');
};

export const uploadRegistrationPhotoViaApi = async (imageData) => {
  const response = await fetch(`${API_URL}/media/registration-upload`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ imageData }),
  });
  return parseJsonOrThrow(response, 'Tải ảnh cửa hàng lên Cloudinary thất bại');
};

export const uploadAdminMediaViaApi = async (imageData, folder = 'storefront') => {
  const response = await fetch(`${API_URL}/media/admin-upload`, {
    method: 'POST',
    headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
    credentials: 'include',
    body: JSON.stringify({ imageData, folder }),
  });
  return parseJsonOrThrow(response, 'Tải ảnh lên Cloudinary thất bại');
};

// --- ADMIN DUYỆT ĐĂNG KÝ KHÁCH HÀNG & QUẢN LÝ MEDIA WEB SHOP ---

export const getAdminShopRegistrations = async (params = {}) => {
  const clean = {};
  Object.keys(params).forEach((k) => {
    if (params[k] !== undefined && params[k] !== null && params[k] !== '') {
      clean[k] = params[k];
    }
  });
  const query = new URLSearchParams(clean).toString();
  const response = await fetch(
    `${API_URL}/shop/admin/registrations${query ? `?${query}` : ''}`,
    { headers: getAuthHeaders(), credentials: 'include' },
  );
  return parseJsonOrThrow(response, 'Lỗi khi tải danh sách hồ sơ đăng ký');
};

export const getAdminShopRegistrationDetail = async (id) => {
  const response = await fetch(`${API_URL}/shop/admin/registrations/${id}`, {
    headers: getAuthHeaders(),
    credentials: 'include',
  });
  return parseJsonOrThrow(response, 'Lỗi khi tải chi tiết hồ sơ đăng ký');
};

export const approveAdminShopRegistration = async (id, payload) => {
  const response = await fetch(`${API_URL}/shop/admin/registrations/${id}/approve`, {
    method: 'PATCH',
    headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
    credentials: 'include',
    body: JSON.stringify(payload),
  });
  return parseJsonOrThrow(response, 'Phê duyệt hồ sơ thất bại');
};

export const rejectAdminShopRegistration = async (id, reason) => {
  const response = await fetch(`${API_URL}/shop/admin/registrations/${id}/reject`, {
    method: 'PATCH',
    headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
    credentials: 'include',
    body: JSON.stringify({ reason }),
  });
  return parseJsonOrThrow(response, 'Từ chối hồ sơ thất bại');
};

export const getAdminShopBanners = async () => {
  const response = await fetch(`${API_URL}/shop/admin/banners`, {
    headers: getAuthHeaders(),
    credentials: 'include',
  });
  return parseJsonOrThrow(response, 'Lỗi khi tải danh sách banner');
};

export const createAdminShopBanner = async (payload) => {
  const response = await fetch(`${API_URL}/shop/admin/banners`, {
    method: 'POST',
    headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
    credentials: 'include',
    body: JSON.stringify(payload),
  });
  return parseJsonOrThrow(response, 'Lỗi khi tạo banner');
};

export const updateAdminShopBanner = async (id, payload) => {
  const response = await fetch(`${API_URL}/shop/admin/banners/${id}`, {
    method: 'PATCH',
    headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
    credentials: 'include',
    body: JSON.stringify(payload),
  });
  return parseJsonOrThrow(response, 'Lỗi khi cập nhật banner');
};

export const deleteAdminShopBanner = async (id) => {
  const response = await fetch(`${API_URL}/shop/admin/banners/${id}`, {
    method: 'DELETE',
    headers: getAuthHeaders(),
    credentials: 'include',
  });
  return parseJsonOrThrow(response, 'Lỗi khi xóa banner');
};

export const getAdminProductsMedia = async (search = '') => {
  const query = search ? `?search=${encodeURIComponent(search)}` : '';
  const response = await fetch(`${API_URL}/shop/admin/products-media${query}`, {
    headers: getAuthHeaders(),
    credentials: 'include',
  });
  return parseJsonOrThrow(response, 'Lỗi khi tải danh sách ảnh sản phẩm');
};

export const updateAdminProductImages = async (productId, payload) => {
  const response = await fetch(`${API_URL}/shop/admin/products/${productId}/images`, {
    method: 'PATCH',
    headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
    credentials: 'include',
    body: JSON.stringify(payload),
  });
  return parseJsonOrThrow(response, 'Lỗi khi cập nhật ảnh sản phẩm');
};

export const getAdminCategoriesMedia = async () => {
  const response = await fetch(`${API_URL}/shop/admin/categories-media`, {
    headers: getAuthHeaders(),
    credentials: 'include',
  });
  return parseJsonOrThrow(response, 'Lỗi khi tải danh mục ảnh');
};

export const updateAdminCategoryImage = async (categoryId, imageUrl) => {
  const response = await fetch(`${API_URL}/shop/admin/categories/${categoryId}/image`, {
    method: 'PATCH',
    headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
    credentials: 'include',
    body: JSON.stringify({ imageUrl }),
  });
  return parseJsonOrThrow(response, 'Lỗi khi cập nhật ảnh danh mục');
};

export const updateAdminDistributorBank = async (distributorId, payload) => {
  const response = await fetch(`${API_URL}/shop/admin/distributors/${distributorId}/bank`, {
    method: 'PATCH',
    headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
    credentials: 'include',
    body: JSON.stringify(payload),
  });
  return parseJsonOrThrow(response, 'Lỗi khi cập nhật tài khoản ngân hàng NPP');
};

// --- LOGISTICS & DELIVERY TRIPS ---

export const getDeliveryTripsList = async (params = {}) => {
  const query = new URLSearchParams(buildDistributorParams(params)).toString();
  const response = await fetch(`${API_URL}/delivery-trips?${query}`);
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || 'Lỗi khi tải danh sách chuyến xe');
  }
  return data;
};

export const getDeliveryTripDetail = async (id, distributorId = getActiveDistributorId()) => {
  const response = await fetch(`${API_URL}/delivery-trips/${id}?distributorId=${distributorId}`);
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || 'Lỗi khi tải chi tiết chuyến xe');
  }
  return data;
};

export const getBatchDeliveryTrips = async (tripIds = [], distributorId = getActiveDistributorId()) => {
  const idsStr = Array.isArray(tripIds) ? tripIds.join(',') : tripIds;
  const response = await fetch(`${API_URL}/delivery-trips/batch?ids=${idsStr}&distributorId=${distributorId}`);
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || 'Lỗi khi tải thông tin nhiều chuyến xe');
  }
  return data.data || [];
};

export const getDispatchableOrders = async (warehouseId = '', distributorId = getActiveDistributorId()) => {
  const params = new URLSearchParams({ distributorId });
  if (warehouseId) params.append('warehouseId', warehouseId);
  const response = await fetch(`${API_URL}/delivery-trips/dispatchable-orders?${params.toString()}`);
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || 'Lỗi khi tải danh sách đơn chờ xếp xe');
  }
  return data.data || [];
};

export const getDriverAvailability = async (distributorId = getActiveDistributorId(), date = '') => {
  const params = new URLSearchParams({ distributorId });
  if (date) params.append('date', date);
  const response = await fetch(`${API_URL}/delivery-trips/drivers/availability?${params.toString()}`);
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || data.message || 'Lỗi khi tải trạng thái tài xế');
  }
  return data.data || [];
};

export const createDeliveryTrip = async (payload) => {
  const response = await fetch(`${API_URL}/delivery-trips`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || 'Lỗi khi tạo chuyến xe mới');
  }
  return data;
};

export const dispatchOrdersToTrip = async (tripId, orderIds, changedById = 1, distributorId) => {
  const distId = distributorId || getActiveDistributorId(undefined, { allowAll: false });
  const response = await fetch(`${API_URL}/delivery-trips/${tripId}/dispatch-orders`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ orderIds, changedById, ...(distId ? { distributorId: distId } : {}) })
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || 'Lỗi khi xếp đơn hàng lên xe');
  }
  return data;
};

export const removeOrderFromTrip = async (tripId, orderId, reason = '', distributorId) => {
  const distId = distributorId || getActiveDistributorId(undefined, { allowAll: false });
  const response = await fetch(`${API_URL}/delivery-trips/${tripId}/remove-order`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ orderId, reason, ...(distId ? { distributorId: distId } : {}) })
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || 'Lỗi khi gỡ đơn hàng khỏi chuyến xe');
  }
  return data;
};

export const updateDeliveryTripStatus = async (tripId, toStatus, notes = '', distributorId) => {
  const distId = distributorId || getActiveDistributorId(undefined, { allowAll: false });
  const response = await fetch(`${API_URL}/delivery-trips/${tripId}/status`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ status: toStatus, toStatus, notes, ...(distId ? { distributorId: distId } : {}) })
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.message || data.error || 'Lỗi khi cập nhật trạng thái chuyến xe');
  }
  return data;
};

export const getTripCargoManifest = async (tripId, distributorId = getActiveDistributorId()) => {
  const response = await fetch(`${API_URL}/delivery-trips/${tripId}/manifest?distributorId=${distributorId}`);
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || 'Lỗi khi tải bảng kê hàng hóa số lô');
  }
  return data;
};

export const getTripMapData = async (tripId, distributorId = getActiveDistributorId()) => {
  const response = await fetch(`${API_URL}/delivery-trips/${tripId}/map?distributorId=${distributorId}`);
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || 'Lỗi khi tải dữ liệu bản đồ chuyến xe');
  }
  return data;
};

// --- EXTERNAL VRP OPTIMIZATION ENGINE (GOOGLE OR-TOOLS) ---

export const getRouteOptimizerHealth = async () => {
  const response = await fetch(`${API_URL}/delivery-trips/optimizer/health`);
  return response.json();
};

export const optimizeTripRoute = async (tripId, payload = {}) => {
  const distId = payload?.distributorId || getActiveDistributorId();
  const response = await fetch(`${API_URL}/delivery-trips/${tripId}/optimize-route`, {
    method: 'POST',
    headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
    credentials: 'include',
    body: JSON.stringify({ ...payload, distributorId: distId }),
  });
  return parseJsonOrThrow(response, 'Không thể tối ưu lộ trình chuyến xe');
};

export const previewAutoDispatchCvrp = async (payload = {}) => {
  const distId = payload?.distributorId || getActiveDistributorId(undefined, { allowAll: false });
  const response = await fetch(`${API_URL}/delivery-trips/auto-dispatch/preview`, {
    method: 'POST',
    headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
    credentials: 'include',
    body: JSON.stringify({ ...payload, distributorId: distId }),
  });
  return parseJsonOrThrow(response, 'Không thể chạy tối ưu điều phối tự động (CVRP)');
};

export const applyAutoDispatchCvrp = async (payload = {}) => {
  const distId = payload?.distributorId || getActiveDistributorId(undefined, { allowAll: false });
  const response = await fetch(`${API_URL}/delivery-trips/auto-dispatch/apply`, {
    method: 'POST',
    headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
    credentials: 'include',
    body: JSON.stringify({ ...payload, distributorId: distId }),
  });
  return parseJsonOrThrow(response, 'Không thể áp dụng phương án điều phối tự động');
};



export const confirmStopDelivery = async (tripId, payload) => {
  const distId = payload?.distributorId || getActiveDistributorId(undefined, { allowAll: false });
  const response = await fetch(`${API_URL}/delivery-trips/${tripId}/confirm-delivery`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...payload, ...(distId ? { distributorId: distId } : {}) })
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.message || data.error || 'Lỗi khi xác nhận kết quả giao hàng');
  }
  return data;
};

export const getTripReturnSummary = async (tripId, distributorId = getActiveDistributorId()) => {
  const response = await fetch(`${API_URL}/delivery-trips/${tripId}/return-summary?distributorId=${distributorId}`);
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.message || data.error || 'Lỗi khi tải bảng kê hàng rớt & quyết toán COD');
  }
  return data;
};

export const closeDeliveryTrip = async (tripId, payload) => {
  const distId = payload?.distributorId || getActiveDistributorId(undefined, { allowAll: false });
  const response = await fetch(`${API_URL}/delivery-trips/${tripId}/close-trip`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...payload, ...(distId ? { distributorId: distId } : {}) })
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.message || data.error || 'Lỗi khi làm thủ tục đóng chuyến xe');
  }
  return data;
};

// --- KIỂM KÊ KHO (INVENTORY COUNT) ---

export const getWarehouseSkus = async (warehouseId, distributorId = getActiveDistributorId()) => {
  const response = await fetch(`${API_URL}/inventory/counts/warehouse-skus?warehouseId=${warehouseId}&distributorId=${distributorId}`, {
    headers: getAuthHeaders(),
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || data.message || 'Lỗi khi tải danh sách sản phẩm trong kho');
  }
  return data;
};

export const getInventoryCounts = async (filters = {}) => {
  const cleanFilters = buildDistributorParams(filters);
  const queryParams = new URLSearchParams(cleanFilters).toString();
  const response = await fetch(`${API_URL}/inventory/counts?${queryParams}`, {
    headers: getAuthHeaders(),
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || data.message || 'Lỗi khi tải danh sách phiếu kiểm kê');
  }
  return data;
};

export const getInventoryCountById = async (id, distributorId = getActiveDistributorId()) => {
  const response = await fetch(`${API_URL}/inventory/counts/${id}?distributorId=${distributorId}`, {
    headers: getAuthHeaders(),
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || data.message || 'Lỗi khi tải chi tiết phiếu kiểm kê');
  }
  return data;
};

export const createInventoryCount = async (payload, distributorId = getActiveDistributorId(undefined, { allowAll: false })) => {
  const response = await fetch(`${API_URL}/inventory/counts?distributorId=${distributorId}`, {
    method: 'POST',
    headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload)
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || data.message || 'Lỗi khi tạo phiếu kiểm kê mới');
  }
  return data;
};

export const updateInventoryCountItems = async (id, payload, distributorId = getActiveDistributorId()) => {
  const response = await fetch(`${API_URL}/inventory/counts/${id}/items?distributorId=${distributorId}`, {
    method: 'PUT',
    headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload)
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || data.message || 'Lỗi khi lưu kết quả kiểm kê');
  }
  return data;
};

export const submitInventoryCount = async (id, distributorId = getActiveDistributorId()) => {
  const response = await fetch(`${API_URL}/inventory/counts/${id}/submit?distributorId=${distributorId}`, {
    method: 'PATCH',
    headers: getAuthHeaders({ 'Content-Type': 'application/json' })
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || data.message || 'Lỗi khi gửi duyệt phiếu kiểm kê');
  }
  return data;
};

export const approveInventoryCount = async (id, payload = {}, distributorId = getActiveDistributorId()) => {
  const response = await fetch(`${API_URL}/inventory/counts/${id}/approve?distributorId=${distributorId}`, {
    method: 'PATCH',
    headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload)
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || data.message || 'Lỗi khi phê duyệt & cân kho');
  }
  return data;
};

export const rejectInventoryCount = async (id, reason = '', distributorId = getActiveDistributorId()) => {
  const response = await fetch(`${API_URL}/inventory/counts/${id}/reject?distributorId=${distributorId}`, {
    method: 'PATCH',
    headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ reason })
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || data.message || 'Lỗi khi từ chối duyệt phiếu kiểm kê');
  }
  return data;
};

export const cancelInventoryCount = async (id, distributorId = getActiveDistributorId()) => {
  const response = await fetch(`${API_URL}/inventory/counts/${id}/cancel?distributorId=${distributorId}`, {
    method: 'PATCH',
    headers: getAuthHeaders({ 'Content-Type': 'application/json' })
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || data.message || 'Lỗi khi hủy phiếu kiểm kê');
  }
  return data;
};

export const exportInventoryCountExcel = async (id, distributorId = getActiveDistributorId()) => {
  const response = await fetch(`${API_URL}/inventory/counts/${id}/export?distributorId=${distributorId}`, {
    headers: getAuthHeaders(),
  });
  if (!response.ok) {
    throw new Error('Không thể xuất file Excel phiếu kiểm kê');
  }
  const blob = await response.blob();
  const url = window.URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `BienBanKiemKe_${id}.xlsx`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.URL.revokeObjectURL(url);
};

// --- ROLES & PERMISSIONS RBAC ---

export const getRoles = async () => {
  const token = localStorage.getItem('access_token');
  const response = await fetch(`${API_URL}/auth/roles`, {
    headers: {
      'Content-Type': 'application/json',
      ...(token && { Authorization: `Bearer ${token}` }),
    },
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || 'Lỗi khi lấy danh sách vai trò');
  }
  return data;
};

export const getPermissions = async () => {
  const token = localStorage.getItem('access_token');
  const response = await fetch(`${API_URL}/auth/permissions`, {
    headers: {
      'Content-Type': 'application/json',
      ...(token && { Authorization: `Bearer ${token}` }),
    },
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || 'Lỗi khi lấy danh mục quyền');
  }
  return data;
};

export const getRolePermissions = async (roleId) => {
  const token = localStorage.getItem('access_token');
  const response = await fetch(`${API_URL}/auth/roles/${roleId}/permissions`, {
    headers: {
      'Content-Type': 'application/json',
      ...(token && { Authorization: `Bearer ${token}` }),
    },
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || 'Lỗi khi lấy quyền của vai trò');
  }
  return data;
};

export const updateRolePermissions = async (roleId, permissionIds) => {
  const token = localStorage.getItem('access_token');
  const response = await fetch(`${API_URL}/auth/roles/${roleId}/permissions`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      ...(token && { Authorization: `Bearer ${token}` }),
    },
    body: JSON.stringify({ permissionIds }),
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || 'Lỗi khi cập nhật quyền vai trò');
  }
  return data;
};

// --- DISTRIBUTOR (NPP) & USER MANAGEMENT ---

export const getDistributors = async (filters = {}) => {
  const clean = {};
  Object.keys(filters).forEach((k) => {
    if (filters[k] !== undefined && filters[k] !== null && filters[k] !== '') {
      clean[k] = filters[k];
    }
  });
  const query = new URLSearchParams(clean).toString();
  const response = await fetch(`${API_URL}/distributors?${query}`, {
    headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || data.message || 'Lỗi khi tải danh sách Nhà Phân Phối');
  }
  return data;
};

export const getDistributorOverview = async () => {
  const response = await fetch(`${API_URL}/distributors/overview`, {
    headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || data.message || 'Lỗi khi tải tổng quan hệ thống NPP');
  }
  return data;
};

export const createDistributor = async (payload) => {
  const response = await fetch(`${API_URL}/distributors`, {
    method: 'POST',
    headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || data.message || 'Lỗi khi tạo Nhà Phân Phối');
  }
  return data;
};

export const updateDistributor = async (id, payload) => {
  const response = await fetch(`${API_URL}/distributors/${id}`, {
    method: 'PUT',
    headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || data.message || 'Lỗi khi cập nhật Nhà Phân Phối');
  }
  return data;
};

export const toggleDistributorStatus = async (id) => {
  const response = await fetch(`${API_URL}/distributors/${id}/toggle-status`, {
    method: 'PATCH',
    headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || data.message || 'Lỗi khi thay đổi trạng thái NPP');
  }
  return data;
};

export const getUsers = async (filters = {}) => {
  const clean = {};
  Object.keys(filters).forEach((k) => {
    if (filters[k] !== undefined && filters[k] !== null && filters[k] !== '') {
      clean[k] = filters[k];
    }
  });
  const query = new URLSearchParams(clean).toString();
  const response = await fetch(`${API_URL}/auth/users${query ? `?${query}` : ''}`, {
    headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || 'Lỗi khi tải danh sách người dùng');
  }
  return data;
};

export const createUser = async (payload) => {
  const response = await fetch(`${API_URL}/auth/users`, {
    method: 'POST',
    headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || 'Lỗi khi tạo người dùng mới');
  }
  return data;
};

export const updateUser = async (userId, payload) => {
  const response = await fetch(`${API_URL}/auth/users/${userId}`, {
    method: 'PUT',
    headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || 'Lỗi khi cập nhật thông tin tài khoản');
  }
  return data;
};

export const toggleUserStatus = async (userId) => {
  const token = localStorage.getItem('access_token');
  const response = await fetch(`${API_URL}/auth/users/${userId}/toggle-status`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      ...(token && { Authorization: `Bearer ${token}` }),
    },
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || 'Lỗi khi thay đổi trạng thái tài khoản');
  }
  return data;
};

export const changePassword = async (oldPassword, newPassword) => {
  const token = localStorage.getItem('access_token');
  const response = await fetch(`${API_URL}/auth/change-password`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token && { Authorization: `Bearer ${token}` }),
    },
    body: JSON.stringify({ oldPassword, newPassword }),
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || 'Lỗi khi đổi mật khẩu');
  }
  return data;
};

// --- PROMOTIONS (TRADE MARKETING, CIRCULAR & CLAIMS) ---

export const getPromotions = async (filters = {}) => {
  const cleanFilters = buildDistributorParams(filters);

  const queryParams = new URLSearchParams(cleanFilters).toString();
  const response = await fetch(`${API_URL}/promotions?${queryParams}`);
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || data.message || 'Lỗi khi tải danh sách chương trình khuyến mãi');
  }
  return data;
};

export const getPromotionById = async (id, distributorId = getActiveDistributorId()) => {
  const response = await fetch(`${API_URL}/promotions/${id}?distributorId=${distributorId}`);
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || data.message || 'Lỗi khi tải thông tin khuyến mãi');
  }
  return data;
};

export const createPromotion = async (payload) => {
  const response = await fetch(`${API_URL}/promotions`, {
    method: 'POST',
    headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || data.message || 'Lỗi khi tạo chương trình khuyến mãi');
  }
  return data;
};

export const updatePromotion = async (id, payload) => {
  const response = await fetch(`${API_URL}/promotions/${id}`, {
    method: 'PATCH',
    headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || data.message || 'Lỗi khi cập nhật khuyến mãi');
  }
  return data;
};

export const deletePromotion = async (id, distributorId = getActiveDistributorId()) => {
  const response = await fetch(`${API_URL}/promotions/${id}?distributorId=${distributorId}`, {
    method: 'DELETE',
    headers: getAuthHeaders(),
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || data.message || 'Lỗi khi xóa chương trình khuyến mãi');
  }
  return data;
};

export const sendPromotionCircular = async (id, senderUserId) => {
  const response = await fetch(`${API_URL}/promotions/${id}/send-circular`, {
    method: 'POST',
    headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ senderUserId }),
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || data.message || 'Lỗi khi gửi công văn khuyến mãi');
  }
  return data;
};

export const previewPromotionClaim = async (distributorId, claimMonth) => {
  const distId = distributorId || getActiveDistributorId(undefined, { allowAll: false });
  const params = new URLSearchParams({ distributorId: distId, claimMonth }).toString();
  const response = await fetch(`${API_URL}/promotions/claims/preview?${params}`, {
    headers: getAuthHeaders(),
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || data.message || 'Lỗi khi xem trước dữ liệu thu hồi khuyến mãi');
  }
  return data;
};

export const getPromotionClaims = async (filters = {}) => {
  const cleanFilters = buildDistributorParams(filters);
  const query = new URLSearchParams(cleanFilters).toString();
  const response = await fetch(`${API_URL}/promotions/claims?${query}`, {
    headers: getAuthHeaders(),
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || data.message || 'Lỗi khi tải danh sách phiếu thu hồi khuyến mãi');
  }
  return data;
};

export const getAvailablePromotionRecovery = async (distributorId) => {
  const distId = distributorId || getActiveDistributorId(undefined, { allowAll: false });
  if (!distId) {
    return { totalRemainingCash: 0, freeItemsBalance: [], claimsCount: 0, claims: [] };
  }
  const response = await fetch(`${API_URL}/promotions/claims/available-balance?distributorId=${distId}`, {
    headers: getAuthHeaders(),
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || data.message || 'Lỗi khi tải số dư thu hồi khuyến mãi');
  }
  return data;
};

export const createPromotionClaim = async (payload) => {
  const response = await fetch(`${API_URL}/promotions/claims`, {
    method: 'POST',
    headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || data.message || 'Lỗi khi tạo phiếu thu hồi khuyến mãi');
  }
  return data;
};

export const approvePromotionClaim = async (id, user) => {
  const response = await fetch(`${API_URL}/promotions/claims/${id}/approve`, {
    method: 'PATCH',
    headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ user }),
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || data.message || 'Lỗi khi duyệt phiếu thu hồi khuyến mãi');
  }
  return data;
};

export const rejectPromotionClaim = async (id, reason, user) => {
  const response = await fetch(`${API_URL}/promotions/claims/${id}/reject`, {
    method: 'PATCH',
    headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ reason, user }),
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || data.message || 'Lỗi khi từ chối phiếu thu hồi khuyến mãi');
  }
  return data;
};

export const getClearanceCandidates = async () => {
  const response = await fetch(`${API_URL}/promotions/clearance-candidates`);
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || data.message || 'Lỗi khi tải danh sách hàng tồn kho');
  }
  return data;
};

export const autoGeneratePromotion = async (payload) => {
  const response = await fetch(`${API_URL}/promotions/auto-generate`, {
    method: 'POST',
    headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || data.message || 'Lỗi khi tự động sinh khuyến mãi');
  }
  return data;
};

export const evaluateCartPromotions = async (cartData) => {
  const response = await fetch(`${API_URL}/promotions/evaluate-cart`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(cartData),
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || data.message || 'Lỗi khi tính toán khuyến mãi giỏ hàng');
  }
  return data;
};

export const evaluateOrderPromotions = async (payload) => {
  const response = await fetch(`${API_URL}/promotions/evaluate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || data.message || 'Lỗi khi tính toán khuyến mãi');
  }
  return data;
};

// ==========================================
// --- NOTIFICATIONS (THÔNG BÁO HỆ THỐNG) ---
// ==========================================

export const getNotifications = async (params = {}) => {
  const clean = {};
  Object.keys(params).forEach((k) => {
    if (params[k] !== undefined && params[k] !== null && params[k] !== '') {
      clean[k] = params[k];
    }
  });
  const query = new URLSearchParams(clean).toString();
  const response = await fetch(`${API_URL}/notifications?${query}`, {
    headers: getAuthHeaders(),
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || data.message || 'Lỗi khi tải thông báo');
  }
  return data;
};

export const getUnreadNotificationCount = async () => {
  const response = await fetch(`${API_URL}/notifications/unread-count`, {
    headers: getAuthHeaders(),
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || data.message || 'Lỗi khi tải số thông báo chưa đọc');
  }
  return data;
};

export const markNotificationRead = async (id) => {
  const response = await fetch(`${API_URL}/notifications/${id}/read`, {
    method: 'PATCH',
    headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || data.message || 'Lỗi khi đánh dấu đã đọc');
  }
  return data;
};

export const markAllNotificationsRead = async () => {
  const response = await fetch(`${API_URL}/notifications/read-all`, {
    method: 'PATCH',
    headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || data.message || 'Lỗi khi đánh dấu tất cả đã đọc');
  }
  return data;
};

// ============================================================
// ENTERPRISE WMS: 4 KHO LOGIC, SƠ ĐỒ PALLET 2D, HSD FEFO,
// ĐIỀU CHỈNH, ĐIỀU CHUYỂN, ĐỔI TRẢ, CÔNG NỢ VỎ, ĐỀ XUẤT PO
// ============================================================

const buildCleanQuery = (params = {}) => {
  const clean = {};
  Object.keys(params).forEach((k) => {
    if (params[k] !== undefined && params[k] !== null && params[k] !== '') {
      clean[k] = params[k];
    }
  });
  return new URLSearchParams(clean).toString();
};

export const getWmsWarehouses = async (params = {}) => {
  const distId = params.distributorId || getActiveDistributorId();
  const query = buildCleanQuery({ ...params, distributorId: distId });
  const response = await fetch(`${API_URL}/inventory/warehouses?${query}`, {
    headers: getAuthHeaders(),
    credentials: 'include',
  });
  return parseJsonOrThrow(response, 'Không thể tải danh sách kho hàng');
};

export const createWmsWarehouse = async (payload) => {
  const distId = payload.distributorId || getActiveDistributorId(undefined, { allowAll: false });
  const response = await fetch(`${API_URL}/inventory/warehouses`, {
    method: 'POST',
    headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
    credentials: 'include',
    body: JSON.stringify({ ...payload, distributorId: distId }),
  });
  return parseJsonOrThrow(response, 'Không thể tạo kho hàng mới');
};

export const updateWmsWarehouse = async (id, payload) => {
  const response = await fetch(`${API_URL}/inventory/warehouses/${id}`, {
    method: 'PATCH',
    headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
    credentials: 'include',
    body: JSON.stringify(payload),
  });
  return parseJsonOrThrow(response, 'Không thể cập nhật kho hàng');
};

export const getLogicalStockOverview = async (params = {}) => {
  const distId = params.distributorId || getActiveDistributorId();
  const query = buildCleanQuery({ ...params, distributorId: distId });
  const response = await fetch(`${API_URL}/inventory/logical-overview?${query}`, {
    headers: getAuthHeaders(),
    credentials: 'include',
  });
  return parseJsonOrThrow(response, 'Không thể tải tổng quan 4 kho logic');
};

export const getWarehouseFloorMap = async (warehouseId) => {
  const response = await fetch(`${API_URL}/inventory/warehouses/${warehouseId}/floor-map`, {
    headers: getAuthHeaders(),
    credentials: 'include',
  });
  return parseJsonOrThrow(response, 'Không thể tải sơ đồ vị trí kho 2D');
};

export const getWarehousePickList = async (warehouseId, params = {}) => {
  const query = buildCleanQuery(params);
  const qs = query ? `?${query}` : '';
  const response = await fetch(`${API_URL}/inventory/warehouses/${warehouseId}/floor-map/pick-list${qs}`, {
    headers: getAuthHeaders(),
    credentials: 'include',
  });
  return parseJsonOrThrow(response, 'Không thể tải bản đồ soạn hàng (Pick-List)');
};

export const initWarehouseStandardZones = async (warehouseId) => {
  const response = await fetch(`${API_URL}/inventory/warehouses/${warehouseId}/init-standard-zones`, {
    method: 'POST',
    headers: getAuthHeaders(),
    credentials: 'include',
  });
  return parseJsonOrThrow(response, 'Không thể khởi tạo mặt bằng chuẩn 5 khu');
};

export const createWarehouseZone = async (warehouseId, payload) => {
  const response = await fetch(`${API_URL}/inventory/warehouses/${warehouseId}/zones`, {
    method: 'POST',
    headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
    credentials: 'include',
    body: JSON.stringify(payload),
  });
  return parseJsonOrThrow(response, 'Không thể tạo khu vực kho mới');
};

export const updateWarehouseZone = async (zoneId, payload) => {
  const response = await fetch(`${API_URL}/inventory/zones/${zoneId}`, {
    method: 'PATCH',
    headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
    credentials: 'include',
    body: JSON.stringify(payload),
  });
  return parseJsonOrThrow(response, 'Không thể cập nhật khu vực kho');
};

export const deleteWarehouseZone = async (zoneId) => {
  const response = await fetch(`${API_URL}/inventory/zones/${zoneId}`, {
    method: 'DELETE',
    headers: getAuthHeaders(),
    credentials: 'include',
  });
  return parseJsonOrThrow(response, 'Không thể xóa khu vực kho');
};

export const updatePalletSlot = async (slotId, payload) => {
  const response = await fetch(`${API_URL}/inventory/pallet-slots/${slotId}`, {
    method: 'PATCH',
    headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
    credentials: 'include',
    body: JSON.stringify(payload),
  });
  return parseJsonOrThrow(response, 'Không thể cập nhật khối pallet');
};

export const placeOrMoveLotToPallet = async (payload) => {
  const response = await fetch(`${API_URL}/inventory/floor-map/place-lot`, {
    method: 'POST',
    headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
    credentials: 'include',
    body: JSON.stringify(payload),
  });
  return parseJsonOrThrow(response, 'Không thể xếp / di chuyển lô vào khối pallet');
};

export const unplaceLotFromPallet = async (payload) => {
  const response = await fetch(`${API_URL}/inventory/floor-map/unplace-lot`, {
    method: 'POST',
    headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
    credentials: 'include',
    body: JSON.stringify(payload),
  });
  return parseJsonOrThrow(response, 'Không thể rút hàng khỏi pallet');
};

export const autoPutAwayWarehouse = async (warehouseId, payload = {}) => {
  const response = await fetch(`${API_URL}/inventory/warehouses/${warehouseId}/floor-map/auto-putaway`, {
    method: 'POST',
    headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
    credentials: 'include',
    body: JSON.stringify(payload),
  });
  return parseJsonOrThrow(response, 'Không thể tự động xếp hàng lên pallet');
};

export const getExpiryMonitor = async (params = {}) => {
  const distId = params.distributorId || getActiveDistributorId();
  const query = buildCleanQuery({ ...params, distributorId: distId });
  const response = await fetch(`${API_URL}/inventory/expiry/monitor?${query}`, {
    headers: getAuthHeaders(),
    credentials: 'include',
  });
  return parseJsonOrThrow(response, 'Không thể tải dữ liệu giám sát hạn sử dụng');
};

export const triggerExpiryScan = async (distributorId = getActiveDistributorId()) => {
  const response = await fetch(`${API_URL}/inventory/expiry/scan`, {
    method: 'POST',
    headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
    credentials: 'include',
    body: JSON.stringify({ distributorId }),
  });
  return parseJsonOrThrow(response, 'Không thể quét hàng hết hạn');
};

export const getInventoryAdjustments = async (params = {}) => {
  const distId = params.distributorId || getActiveDistributorId();
  const query = buildCleanQuery({ ...params, distributorId: distId });
  const response = await fetch(`${API_URL}/inventory/adjustments?${query}`, {
    headers: getAuthHeaders(),
    credentials: 'include',
  });
  return parseJsonOrThrow(response, 'Không thể tải danh sách phiếu điều chỉnh kho');
};

export const createInventoryAdjustment = async (payload) => {
  const response = await fetch(`${API_URL}/inventory/adjustments`, {
    method: 'POST',
    headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
    credentials: 'include',
    body: JSON.stringify(payload),
  });
  return parseJsonOrThrow(response, 'Không thể tạo phiếu điều chỉnh kho');
};

export const approveInventoryAdjustment = async (id) => {
  const response = await fetch(`${API_URL}/inventory/adjustments/${id}/approve`, {
    method: 'POST',
    headers: getAuthHeaders(),
    credentials: 'include',
  });
  return parseJsonOrThrow(response, 'Không thể phê duyệt phiếu điều chỉnh');
};

export const rejectInventoryAdjustment = async (id, reason) => {
  const response = await fetch(`${API_URL}/inventory/adjustments/${id}/reject`, {
    method: 'POST',
    headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
    credentials: 'include',
    body: JSON.stringify({ reason }),
  });
  return parseJsonOrThrow(response, 'Không thể từ chối phiếu điều chỉnh');
};

export const getStockTransfers = async (params = {}) => {
  const distId = params.distributorId || getActiveDistributorId();
  const query = buildCleanQuery({ ...params, distributorId: distId });
  const response = await fetch(`${API_URL}/inventory/transfers?${query}`, {
    headers: getAuthHeaders(),
    credentials: 'include',
  });
  return parseJsonOrThrow(response, 'Không thể tải danh sách phiếu điều chuyển kho');
};

export const createStockTransfer = async (payload) => {
  const response = await fetch(`${API_URL}/inventory/transfers`, {
    method: 'POST',
    headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
    credentials: 'include',
    body: JSON.stringify(payload),
  });
  return parseJsonOrThrow(response, 'Không thể tạo phiếu điều chuyển kho');
};

export const approveStockTransfer = async (id) => {
  const response = await fetch(`${API_URL}/inventory/transfers/${id}/approve`, {
    method: 'POST',
    headers: getAuthHeaders(),
    credentials: 'include',
  });
  return parseJsonOrThrow(response, 'Không thể phê duyệt phiếu điều chuyển');
};

export const rejectStockTransfer = async (id, reason) => {
  const response = await fetch(`${API_URL}/inventory/transfers/${id}/reject`, {
    method: 'POST',
    headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
    credentials: 'include',
    body: JSON.stringify({ reason }),
  });
  return parseJsonOrThrow(response, 'Không thể từ chối phiếu điều chuyển');
};

export const getSalesReturns = async (params = {}) => {
  const distId = params.distributorId || getActiveDistributorId();
  const query = buildCleanQuery({ ...params, distributorId: distId });
  const response = await fetch(`${API_URL}/inventory/sales-returns?${query}`, {
    headers: getAuthHeaders(),
    credentials: 'include',
  });
  return parseJsonOrThrow(response, 'Không thể tải danh sách phiếu đổi trả điểm bán');
};

export const createSalesReturn = async (payload) => {
  const distId = payload.distributorId || getActiveDistributorId(undefined, { allowAll: false });
  const response = await fetch(`${API_URL}/inventory/sales-returns`, {
    method: 'POST',
    headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
    credentials: 'include',
    body: JSON.stringify({ ...payload, distributorId: distId }),
  });
  return parseJsonOrThrow(response, 'Không thể tạo phiếu đổi trả điểm bán');
};

export const approveSalesReturn = async (id) => {
  const response = await fetch(`${API_URL}/inventory/sales-returns/${id}/approve`, {
    method: 'POST',
    headers: getAuthHeaders(),
    credentials: 'include',
  });
  return parseJsonOrThrow(response, 'Không thể duyệt phiếu đổi trả');
};

export const rejectSalesReturn = async (id, reason) => {
  const response = await fetch(`${API_URL}/inventory/sales-returns/${id}/reject`, {
    method: 'POST',
    headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
    credentials: 'include',
    body: JSON.stringify({ reason }),
  });
  return parseJsonOrThrow(response, 'Không thể từ chối phiếu đổi trả');
};

export const getReorderSuggestions = async (params = {}) => {
  const distId = params.distributorId || getActiveDistributorId();
  const query = buildCleanQuery({ ...params, distributorId: distId });
  const response = await fetch(`${API_URL}/inventory/replenishment?${query}`, {
    headers: getAuthHeaders(),
    credentials: 'include',
  });
  return parseJsonOrThrow(response, 'Không thể tải đề xuất đặt hàng tự động');
};

export const upsertReorderRule = async (payload) => {
  const distId = payload.distributorId || getActiveDistributorId(undefined, { allowAll: false });
  const response = await fetch(`${API_URL}/inventory/replenishment/rules`, {
    method: 'POST',
    headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
    credentials: 'include',
    body: JSON.stringify({ ...payload, distributorId: distId }),
  });
  return parseJsonOrThrow(response, 'Không thể lưu định mức đặt hàng');
};

export const createDraftPoFromReplenishment = async (payload) => {
  const distId = payload.distributorId || getActiveDistributorId(undefined, { allowAll: false });
  const response = await fetch(`${API_URL}/inventory/replenishment/create-po`, {
    method: 'POST',
    headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
    credentials: 'include',
    body: JSON.stringify({ ...payload, distributorId: distId }),
  });
  return parseJsonOrThrow(response, 'Không thể tạo PO nháp từ đề xuất đặt hàng');
};








