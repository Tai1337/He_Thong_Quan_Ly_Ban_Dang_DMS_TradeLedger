import { buildDistributorParams, getActiveDistributorId } from '../utils/activeDistributor';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3001/api';

const getAuthHeaders = (extra = {}) => {
  const token = localStorage.getItem('access_token');
  return {
    ...extra,
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
};

export const login = async (email, password) => {
  const response = await fetch(`${API_URL}/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password })
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || 'Đăng nhập thất bại');
  }
  return data;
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
  const response = await fetch(`${API_URL}/sales-orders/${id}/confirm`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || 'Lỗi khi xác nhận đơn hàng');
  }
  return data;
};

export const bulkConfirmSalesOrders = async (payload) => {
  const response = await fetch(`${API_URL}/sales-orders/bulk-confirm`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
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
  const response = await fetch(`${API_URL}/sales-orders/${orderId}/items/${itemId}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || 'Lỗi khi cập nhật số lượng mặt hàng');
  }
  return data;
};

export const addSalesOrderItem = async (orderId, payload) => {
  const response = await fetch(`${API_URL}/sales-orders/${orderId}/items`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || 'Lỗi khi thêm sản phẩm vào đơn hàng');
  }
  return data;
};

export const removeSalesOrderItem = async (orderId, itemId, payload = {}) => {
  const response = await fetch(`${API_URL}/sales-orders/${orderId}/items/${itemId}`, {
    method: 'DELETE',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || 'Lỗi khi xoá sản phẩm khỏi đơn hàng');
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
  window.open(`${API_URL}/purchase-orders/export?${queryParams}`, '_blank');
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
  window.open(`${API_URL}/reports/rpt057?${query}`, '_blank');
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
  window.open(`${API_URL}/reports/rpt061?${query}`, '_blank');
};

export const exportReportExcel = (reportType, filters = {}) => {
  const resolvedFilters = buildDistributorParams(filters);
  const cleanFilters = { ...resolvedFilters, export: 'excel' };
  const query = new URLSearchParams(cleanFilters).toString();
  
  let endpoint = `${API_URL}/reports/${reportType}?${query}`;
  if (reportType === 'sales-orders') {
    endpoint = `${API_URL}/sales-orders/export?${new URLSearchParams(resolvedFilters).toString()}`;
  } else if (reportType === 'purchase-orders') {
    endpoint = `${API_URL}/purchase-orders/export?${new URLSearchParams(resolvedFilters).toString()}`;
  }
  window.open(endpoint, '_blank');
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
  window.open(`${API_URL}/reports/profit-and-loss/export?${queryParams}`, '_blank');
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
  window.open(`${API_URL}/reports/${endpoint}?${queryParams}`, '_blank');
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
  window.open(`${API_URL}/inventory/transactions/export?${queryParams}`, '_blank');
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

// --- WEB BÁN HÀNG (ORDERING PORTAL - R- ORDERS) ---

export const registerShopCustomer = async (payload) => {
  const response = await fetch(`${API_URL}/shop/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || 'Đăng ký tài khoản thất bại');
  }
  return data;
};

export const loginShopCustomer = async (phone, password) => {
  const response = await fetch(`${API_URL}/shop/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ phone, password })
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || 'Đăng nhập thất bại');
  }
  return data;
};

export const getShopProducts = async (params = {}) => {
  const clean = {};
  Object.keys(params).forEach(k => {
    if (params[k] !== undefined && params[k] !== null && params[k] !== '') {
      clean[k] = params[k];
    }
  });
  const query = new URLSearchParams(clean).toString();
  const response = await fetch(`${API_URL}/shop/products?${query}`);
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || 'Lỗi khi tải danh sách sản phẩm bán hàng');
  }
  return data;
};

export const getShopCategories = async () => {
  const response = await fetch(`${API_URL}/shop/categories`);
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || 'Lỗi khi tải danh mục sản phẩm');
  }
  return data;
};

export const getShopProductDetail = async (id, params = {}) => {
  const clean = {};
  Object.keys(params).forEach(k => {
    if (params[k] !== undefined && params[k] !== null && params[k] !== '') {
      clean[k] = params[k];
    }
  });
  const query = new URLSearchParams(clean).toString();
  const url = `${API_URL}/shop/products/${id}${query ? `?${query}` : ''}`;
  const response = await fetch(url);
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || 'Lỗi khi tải chi tiết sản phẩm');
  }
  return data;
};

export const placeShopOrder = async (payload) => {
  const response = await fetch(`${API_URL}/shop/orders`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || 'Lỗi khi đặt hàng');
  }
  return data;
};

export const getCustomerOrders = async (customerId) => {
  const response = await fetch(`${API_URL}/shop/my-orders/${customerId}`);
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || 'Lỗi khi tải lịch sử đơn hàng');
  }
  return data;
};

export const getShopOrderDetail = async (orderCode) => {
  const response = await fetch(`${API_URL}/shop/orders/${encodeURIComponent(orderCode)}`);
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || 'Không tìm thấy đơn hàng');
  }
  return data;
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

// ==========================================
// --- ADMIN CATALOG & SAMPLING WORKFLOW ---
// ==========================================

export const getAdminProducts = async (filters = {}) => {
  const clean = {};
  Object.keys(filters).forEach((k) => {
    if (filters[k] !== undefined && filters[k] !== null && filters[k] !== '') {
      clean[k] = filters[k];
    }
  });
  const query = new URLSearchParams(clean).toString();
  const response = await fetch(`${API_URL}/catalog/admin/products?${query}`);
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || 'Lỗi khi tải danh sách sản phẩm');
  }
  return data;
};

export const getCatalogCategories = async () => {
  const response = await fetch(`${API_URL}/catalog/categories`);
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || 'Lỗi khi tải danh mục sản phẩm');
  }
  return data;
};

export const getCatalogRetailers = async (distributorId = getActiveDistributorId(), search = '') => {
  const params = new URLSearchParams();
  if (distributorId) params.append('distributorId', distributorId);
  if (search) params.append('search', search);
  const response = await fetch(`${API_URL}/catalog/retailers?${params.toString()}`);
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || 'Lỗi khi tải danh sách cửa hàng');
  }
  return data;
};

export const createAdminProduct = async (payload) => {
  const response = await fetch(`${API_URL}/catalog/admin/products`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await response.json();
  if (!response.ok || !data.success) {
    throw new Error(data.error || 'Lỗi khi tạo sản phẩm mới');
  }
  return data;
};

export const allocateSampleToStores = async (productId, allocations) => {
  const response = await fetch(`${API_URL}/catalog/admin/products/${productId}/sample-allocations`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ allocations }),
  });
  const data = await response.json();
  if (!response.ok || !data.success) {
    throw new Error(data.error || 'Lỗi khi phân bổ hàng mẫu về cửa hàng');
  }
  return data;
};

export const updateSampleFeedback = async (allocationId, payload) => {
  const response = await fetch(
    `${API_URL}/catalog/admin/products/sample-allocations/${allocationId}/feedback`,
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
  );
  const data = await response.json();
  if (!response.ok || !data.success) {
    throw new Error(data.error || 'Lỗi khi cập nhật phản hồi dùng thử');
  }
  return data;
};

export const approveSampleToCommercial = async (productId) => {
  const response = await fetch(`${API_URL}/catalog/admin/products/${productId}/approve-commercial`, {
    method: 'PATCH',
    headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
  });
  const data = await response.json();
  if (!response.ok || !data.success) {
    throw new Error(data.error || data.message || 'Lỗi khi duyệt mở bán chính thức');
  }
  return data;
};

export const rejectSample = async (productId, reason = '') => {
  const response = await fetch(`${API_URL}/catalog/admin/products/${productId}/reject-sample`, {
    method: 'PATCH',
    headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ reason }),
  });
  const data = await response.json();
  if (!response.ok || !data.success) {
    throw new Error(data.error || data.message || 'Lỗi khi từ chối mẫu');
  }
  return data;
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








