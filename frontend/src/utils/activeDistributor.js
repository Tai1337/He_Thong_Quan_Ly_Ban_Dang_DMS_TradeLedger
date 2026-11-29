const ADMIN_ACTIVE_DIST_KEY = 'admin_active_distributor_id';

export const getCurrentUser = () => {
  try {
    const raw = localStorage.getItem('current_user') || localStorage.getItem('user');
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};

export const isAdminUser = (user = getCurrentUser()) => {
  const roleCode = String(user?.roleCode || user?.role || '').toUpperCase();
  return roleCode === 'ADMIN';
};

export const getAdminSelectedDistributorId = () => {
  return localStorage.getItem(ADMIN_ACTIVE_DIST_KEY) || 'ALL';
};

export const setAdminSelectedDistributorId = (distributorId) => {
  const value = distributorId ? String(distributorId) : 'ALL';
  localStorage.setItem(ADMIN_ACTIVE_DIST_KEY, value);
  window.dispatchEvent(
    new CustomEvent('dms:distributor-changed', {
      detail: { distributorId: value },
    }),
  );
  return value;
};

/**
 * Lấy distributorId đang hoạt động:
 * - Nếu explicitId được truyền vào -> dùng trực tiếp (trừ khi allowAll=false & explicitId='ALL').
 * - Nếu user là ADMIN -> trả về NPP đang chọn trên thanh điều hướng ('ALL' hoặc ID NPP cụ thể).
 * - Nếu user là nhân viên NPP -> luôn trả về user.distributorId của user đó.
 * - Fallback '1' cho cổng khách lẻ /shop hoặc chưa đăng nhập.
 */
export const getActiveDistributorId = (explicitId, { allowAll = true } = {}) => {
  if (explicitId !== undefined && explicitId !== null && String(explicitId).trim() !== '') {
    const str = String(explicitId).trim();
    if (allowAll || str.toUpperCase() !== 'ALL') {
      return str;
    }
  }

  const user = getCurrentUser();
  if (isAdminUser(user)) {
    const selected = getAdminSelectedDistributorId();
    if (allowAll) return selected || 'ALL';
    return selected && selected.toUpperCase() !== 'ALL' ? selected : '';
  }

  if (user?.distributorId) {
    return String(user.distributorId);
  }

  return '1';
};

export const buildDistributorParams = (params = {}, { allowAll = true } = {}) => {
  const clean = {};
  Object.keys(params || {}).forEach((k) => {
    if (params[k] !== undefined && params[k] !== null && params[k] !== '') {
      clean[k] = params[k];
    }
  });
  if (!clean.distributorId) {
    const distId = getActiveDistributorId(undefined, { allowAll });
    if (distId) {
      clean.distributorId = distId;
    }
  }
  return clean;
};
