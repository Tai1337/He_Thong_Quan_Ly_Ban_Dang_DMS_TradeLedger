export const TRIP_STATUS_LABELS = {
  WAITING_CONFIRM: 'Chờ xác nhận',
  WAITING_SHIP: 'Chờ xuất bến',
  SHIPPING: 'Đang giao hàng',
  COMPLETED: 'Đã giao hoàn tất',
  CLOSED: 'Đã đóng chuyến',
  CANCELLED: 'Đã hủy',
};

export const ORDER_STATUS_LABELS = {
  DRAFT: 'Nháp',
  PENDING: 'Chờ duyệt',
  ALLOCATED: 'Chờ xếp xe',
  SHIPPED: 'Đang giao hàng',
  DELIVERED: 'Đã giao',
  DELIVERY_FAILED: 'Giao thất bại',
  COMPLETED: 'Hoàn tất',
  CANCELLED: 'Đã hủy',
  CLOSED: 'Đã đóng',
  PAID: 'Đã thanh toán',
};

export const getTripStatusLabel = (status) => {
  if (!status) return '—';
  const key = String(status).trim().toUpperCase();
  return TRIP_STATUS_LABELS[key] || status;
};

export const getOrderStatusLabel = (status) => {
  if (!status) return '—';
  const key = String(status).trim().toUpperCase();
  return ORDER_STATUS_LABELS[key] || status;
};

