import { Link, Navigate, useLocation } from 'react-router-dom';
import { Loader2, ShieldAlert } from 'lucide-react';
import { hasPermission } from '../../utils/authPermission';
import './ProtectedRoute.css';

const ProtectedRoute = ({
  user,
  authChecking = false,
  allowedRoles,
  requiredPermission,
  children,
}) => {
  const location = useLocation();

  if (authChecking) {
    return (
      <div className="pr-gate-wrap">
        <div className="pr-gate-card">
          <div className="pr-gate-icon loading">
            <Loader2 size={26} className="pr-spin" />
          </div>
          <h3>Đang xác thực phiên đăng nhập...</h3>
          <p>Hệ thống đang kiểm tra chứng thực tài khoản và quyền truy cập của bạn.</p>
        </div>
      </div>
    );
  }

  if (!user) {
    const returnTo = `${location.pathname}${location.search}`;
    return <Navigate to="/login" state={{ from: returnTo }} replace />;
  }

  const roleCode = user?.roleCode || user?.role?.code || user?.role;
  const isAdmin = roleCode === 'ADMIN';

  const roleDenied =
    !isAdmin &&
    Array.isArray(allowedRoles) &&
    allowedRoles.length > 0 &&
    !allowedRoles.includes(roleCode);

  const permDenied =
    !isAdmin &&
    requiredPermission &&
    !hasPermission(user, requiredPermission);

  if (roleDenied || permDenied) {
    const fallbackHome = roleCode === 'WAREHOUSE_KEEPER' ? '/warehouse' : '/';
    return (
      <div className="pr-gate-wrap">
        <div className="pr-gate-card">
          <div className="pr-gate-icon forbidden">
            <ShieldAlert size={28} />
          </div>
          <h3>403 — Không có quyền truy cập</h3>
          <p>
            Tài khoản của bạn không được cấp quyền truy cập đường dẫn{' '}
            <code>{location.pathname}</code>. Vui lòng liên hệ Quản trị viên nếu bạn cần được cấp quyền.
          </p>
          <div className="pr-gate-role">
            Vai trò hiện tại: <strong>{user.roleName || roleCode || 'Chưa xác định'}</strong>
          </div>
          <div className="pr-gate-actions">
            <Link to={fallbackHome} className="dms-btn dms-btn-steel">
              Quay về trang chủ của bạn
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return children;
};

export default ProtectedRoute;
