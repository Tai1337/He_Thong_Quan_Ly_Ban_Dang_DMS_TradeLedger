import { useState, useEffect, useRef, useCallback } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { io } from 'socket.io-client';
import Login from './pages/Login/Login';
import Home from './pages/Home/Home';
import RPT057 from './pages/Reports/RPT057/RPT057';
import RPT061 from './pages/Reports/RPT061/RPT061';
import ArAgingReport from './pages/Reports/ArAgingReport/ArAgingReport';
import CashFlowReport from './pages/Reports/CashFlowReport/CashFlowReport';
import PurchasePromoReport from './pages/Reports/PurchasePromoReport/PurchasePromoReport';
import DistributorPerformanceReport from './pages/Reports/DistributorPerformanceReport/DistributorPerformanceReport';
import RPT083 from './pages/Inventory/RPT083/RPT083';
import InventoryCountList from './pages/Inventory/InventoryCount/InventoryCountList';
import InventoryCountDetail from './pages/Inventory/InventoryCount/InventoryCountDetail';
import InventoryTransactions from './pages/Inventory/InventoryTransactions/InventoryTransactions';
import WarehouseManagement from './pages/Inventory/WarehouseManagement/WarehouseManagement';
import WarehouseFloorMap from './pages/Inventory/WarehouseFloorMap/WarehouseFloorMap';
import ExpiryManagement from './pages/Inventory/ExpiryManagement/ExpiryManagement';
import InventoryAdjustmentList from './pages/Inventory/InventoryAdjustment/InventoryAdjustmentList';
import StockTransferList from './pages/Inventory/StockTransfer/StockTransferList';
import SalesReturnList from './pages/Inventory/SalesReturn/SalesReturnList';
import AutoReplenishment from './pages/Inventory/AutoReplenishment/AutoReplenishment';
import SalesOrderList from './pages/Sales/SalesOrderList/SalesOrderList';
import SalesOrderDetail from './pages/Sales/SalesOrderList/SalesOrderDetail';
import PurchaseOrderList from './pages/Purchase/PurchaseOrderList/PurchaseOrderList';
import PurchaseOrderDetail from './pages/Purchase/PurchaseOrderDetail/PurchaseOrderDetail';
import PurchaseOrderFormPage from './pages/Purchase/PurchaseOrderForm/PurchaseOrderFormPage';
import PurchaseOrderReceivePage from './pages/Purchase/PurchaseOrderReceive/PurchaseOrderReceivePage';
import PurchaseReceivingList from './pages/Purchase/PurchaseReceiving/PurchaseReceivingList';
import PurchaseTripReceivePage from './pages/Purchase/PurchaseReceiving/PurchaseTripReceivePage';
import ProfitLossStatement from './pages/Accounting/ProfitLossStatement/ProfitLossStatement';
import JobCardCalendar from './pages/Operations/JobCardCalendar/JobCardCalendar';
import TaskGantt from './pages/Operations/TaskGantt/TaskGantt';
import ThemeReview from './pages/ThemeReview/ThemeReview';
import DeliveryTripList from './pages/Logistics/DeliveryTripList';
import DeliveryTripDetail from './pages/Logistics/DeliveryTripDetail';
import ShopHome from './pages/Shop/ShopHome';
import ShopProductDetail from './pages/Shop/ShopProductDetail';
import ShopAuth from './pages/Shop/ShopAuth';
import ShopCheckout from './pages/Shop/ShopCheckout';
import ShopPayment from './pages/Shop/ShopPayment';
import ShopAccount from './pages/Shop/ShopAccount';
import RolesPermissions from './pages/Admin/RolesPermissions/RolesPermissions';
import UserManagement from './pages/Admin/UserManagement/UserManagement';
import DistributorManagement from './pages/Admin/DistributorManagement/DistributorManagement';
import CustomerApprovals from './pages/Admin/CustomerApprovals/CustomerApprovals';
import PromotionList from './pages/Promotions/PromotionList';
import PromotionClaimList from './pages/Promotions/PromotionClaimList';
import Layout from './components/Layout/Layout';
import ErrorBoundary from './components/Common/ErrorBoundary';
import ProtectedRoute from './components/Common/ProtectedRoute';
import { NotificationProvider } from './components/Common/NotificationProvider';
import { useNotification } from './components/Common/NotificationContext';
import { getCurrentUserProfile, logoutSession } from './services/api';
import WarehouseDashboard from './pages/Warehouse/WarehouseDashboard';
import WarehouseStocktakeList from './pages/Warehouse/Stocktake/WarehouseStocktakeList';
import WarehouseStocktakeDetail from './pages/Warehouse/Stocktake/WarehouseStocktakeDetail';
import WarehouseDeliveryList from './pages/Warehouse/Delivery/WarehouseDeliveryList';
import WarehouseDeliveryDetail from './pages/Warehouse/Delivery/WarehouseDeliveryDetail';
import WarehouseNotifications from './pages/Warehouse/WarehouseNotifications';
import './index.css';

function RealtimeSocketBridge({ user, onForceLogout }) {
  const { notify } = useNotification();
  const onForceLogoutRef = useRef(onForceLogout);
  const notifyRef = useRef(notify);

  useEffect(() => {
    onForceLogoutRef.current = onForceLogout;
    notifyRef.current = notify;
  }, [onForceLogout, notify]);

  useEffect(() => {
    let socket;
    if (user) {
      socket = io(import.meta.env.VITE_SOCKET_URL || 'http://localhost:3001');
      const registerSocket = () => {
        socket.emit('register', {
          username: user.username || user.email,
          userId: user.id,
        });
      };
      registerSocket();
      socket.on('connect', registerSocket);

      socket.on('FORCE_LOGOUT', (data) => {
        notifyRef.current.warning(
          data?.reason || 'Tài khoản của bạn vừa đăng nhập trên một thiết bị khác. Phiên hiện tại đã kết thúc.',
          'Phiên đăng nhập kết thúc',
        );
        onForceLogoutRef.current();
      });

      socket.on('notification', (data) => {
        window.dispatchEvent(new CustomEvent('dms:notification', { detail: data }));
        if (data?.title) {
          notifyRef.current.info(`${data.title}: ${data.body || ''}`);
        }
      });
    }
    return () => {
      if (socket) socket.disconnect();
    };
  }, [user]);

  return null;
}

const getInitialStoredUser = () => {
  try {
    const token = localStorage.getItem('access_token');
    const savedUser = localStorage.getItem('current_user');
    if (!token || !savedUser) return null;
    return JSON.parse(savedUser);
  } catch {
    return null;
  }
};

function App() {
  const [user, setUser] = useState(getInitialStoredUser);
  const [authChecking, setAuthChecking] = useState(() => Boolean(getInitialStoredUser()));

  const clearClientSession = useCallback(() => {
    setUser(null);
    localStorage.removeItem('current_user');
    localStorage.removeItem('access_token');
  }, []);

  // Xác thực lại phiên đăng nhập thật với Backend (/api/auth/me) khi tải trang / dán link trực tiếp
  // Ngăn chặn trường hợp token hết hạn, tài khoản bị khóa hoặc sửa giả mạo localStorage
  useEffect(() => {
    let mounted = true;
    const token = localStorage.getItem('access_token');
    const savedUser = localStorage.getItem('current_user');

    if (!token && !savedUser) {
      return undefined;
    }

    if (!token && savedUser) {
      localStorage.removeItem('current_user');
      Promise.resolve().then(() => {
        if (mounted) {
          setUser(null);
          setAuthChecking(false);
        }
      });
      return () => {
        mounted = false;
      };
    }

    getCurrentUserProfile()
      .then((verifiedUser) => {
        if (!mounted) return;
        setUser(verifiedUser);
        localStorage.setItem('current_user', JSON.stringify(verifiedUser));
      })
      .catch(() => {
        if (!mounted) return;
        clearClientSession();
      })
      .finally(() => {
        if (mounted) setAuthChecking(false);
      });

    return () => {
      mounted = false;
    };
  }, [clearClientSession]);

  // Lắng nghe tín hiệu 401 Unauthorized từ apiFetch để đăng xuất tức thì
  useEffect(() => {
    const onUnauthorized = () => {
      clearClientSession();
      setAuthChecking(false);
    };
    window.addEventListener('dms:unauthorized', onUnauthorized);
    return () => window.removeEventListener('dms:unauthorized', onUnauthorized);
  }, [clearClientSession]);

  const handleLogin = (userData) => {
    setUser(userData);
    setAuthChecking(false);
    localStorage.setItem('current_user', JSON.stringify(userData));
  };

  const handleLogout = async () => {
    await logoutSession();
    clearClientSession();
  };

  const guard = (element, { allowedRoles, requiredPermission } = {}) => (
    <ProtectedRoute
      user={user}
      authChecking={authChecking}
      allowedRoles={allowedRoles}
      requiredPermission={requiredPermission}
    >
      <Layout user={user} onLogout={handleLogout}>
        {element}
      </Layout>
    </ProtectedRoute>
  );

  return (
    <NotificationProvider>
      <RealtimeSocketBridge user={user} onForceLogout={handleLogout} />
      <BrowserRouter>
        <ErrorBoundary>
          <Routes>
            {/* Cổng Đặt Hàng Trực Tuyến (Web Bán Hàng Công Khai DMS-NPP TradeLedger) */}
            <Route path="/shop" element={<ShopHome />} />
            <Route path="/shop/product/:id" element={<ShopProductDetail />} />
            <Route path="/shop/auth" element={<ShopAuth />} />
            <Route path="/shop/checkout" element={<ShopCheckout />} />
            <Route path="/shop/payment/:orderCode" element={<ShopPayment />} />
            <Route path="/shop/account" element={<ShopAccount />} />

            <Route
              path="/login"
              element={
                !authChecking && user ? (
                  <Navigate
                    to={user.roleCode === 'WAREHOUSE_KEEPER' ? '/warehouse' : '/'}
                    replace
                  />
                ) : (
                  <Login onLogin={handleLogin} />
                )
              }
            />

            <Route
              path="/"
              element={
                <ProtectedRoute user={user} authChecking={authChecking}>
                  {user?.roleCode === 'WAREHOUSE_KEEPER' ? (
                    <Navigate to="/warehouse" replace />
                  ) : (
                    <Layout user={user} onLogout={handleLogout}>
                      <Home user={user} />
                    </Layout>
                  )}
                </ProtectedRoute>
              }
            />

            <Route path="/catalog/promotions" element={<Navigate to="/promotions" replace />} />

            {/* PH Bán hàng */}
            <Route
              path="/sales/sales-orders"
              element={guard(<SalesOrderList />, { requiredPermission: 'sales_orders:view' })}
            />
            <Route
              path="/sales/sales-orders/:id"
              element={guard(<SalesOrderDetail />, { requiredPermission: 'sales_orders:view' })}
            />

            {/* Khuyến mãi */}
            <Route
              path="/promotions"
              element={guard(<PromotionList />, {
                requiredPermission: ['sales_orders:view', 'promotions:manage'],
              })}
            />
            <Route
              path="/promotions/claims"
              element={guard(<PromotionClaimList />, {
                allowedRoles: ['ADMIN', 'ACCOUNTANT'],
                requiredPermission: ['promotions:claim', 'promotions:approve_claim', 'promotions:manage'],
              })}
            />

            {/* Giao nhận & Chuyến xe */}
            <Route
              path="/logistics/delivery-trips"
              element={guard(<DeliveryTripList />, { requiredPermission: 'delivery_trips:view' })}
            />
            <Route
              path="/logistics/delivery-trips/:id"
              element={guard(<DeliveryTripDetail />, { requiredPermission: 'delivery_trips:view' })}
            />
            <Route
              path="/logistics/trips"
              element={guard(<DeliveryTripList />, { requiredPermission: 'delivery_trips:view' })}
            />
            <Route
              path="/sales/delivery-trips"
              element={<Navigate to="/logistics/delivery-trips" replace />}
            />

            {/* PH Đặt hàng (PO) */}
            <Route
              path="/purchase/purchase-orders"
              element={guard(<PurchaseOrderList />, { requiredPermission: 'purchase_orders:view' })}
            />
            <Route
              path="/purchase/purchase-orders/create"
              element={guard(<PurchaseOrderFormPage mode="create" />, {
                requiredPermission: 'purchase_orders:create',
              })}
            />
            <Route
              path="/purchase/purchase-orders/:id/edit"
              element={guard(<PurchaseOrderFormPage mode="edit" />, {
                requiredPermission: 'purchase_orders:create',
              })}
            />
            <Route
              path="/purchase/purchase-orders/:id/receive"
              element={guard(<PurchaseOrderReceivePage />, {
                requiredPermission: 'purchase_orders:receive',
              })}
            />
            <Route
              path="/purchase/purchase-orders/:id"
              element={guard(<PurchaseOrderDetail />, { requiredPermission: 'purchase_orders:view' })}
            />
            <Route
              path="/purchase/receiving/:tripId"
              element={guard(<PurchaseTripReceivePage />, {
                requiredPermission: 'purchase_orders:receive',
              })}
            />
            <Route
              path="/purchase/receiving"
              element={guard(<PurchaseReceivingList />, {
                requiredPermission: 'purchase_orders:receive',
              })}
            />

            {/* PH Kho hàng (WMS) */}
            <Route
              path="/inventory/rpt083"
              element={guard(<RPT083 user={user} />, { requiredPermission: 'inventory:view' })}
            />
            <Route
              path="/inventory/transactions"
              element={guard(<InventoryTransactions />, { requiredPermission: 'inventory:view' })}
            />
            <Route
              path="/inventory/counts"
              element={guard(<InventoryCountList />, { requiredPermission: 'inventory_counts:view' })}
            />
            <Route
              path="/inventory/counts/:id"
              element={guard(<InventoryCountDetail />, { requiredPermission: 'inventory_counts:view' })}
            />
            <Route
              path="/inventory/warehouses"
              element={guard(<WarehouseManagement user={user} />, {
                requiredPermission: 'inventory:view',
              })}
            />
            <Route
              path="/inventory/floor-map"
              element={guard(<WarehouseFloorMap user={user} />, {
                requiredPermission: 'inventory:view',
              })}
            />
            <Route
              path="/inventory/expiry"
              element={guard(<ExpiryManagement user={user} />, {
                requiredPermission: 'inventory:view',
              })}
            />
            <Route
              path="/inventory/adjustments"
              element={guard(<InventoryAdjustmentList user={user} />, {
                requiredPermission: 'inventory:view',
              })}
            />
            <Route
              path="/inventory/transfers"
              element={guard(<StockTransferList user={user} />, {
                requiredPermission: 'inventory:view',
              })}
            />
            <Route
              path="/inventory/sales-returns"
              element={guard(<SalesReturnList user={user} />, {
                requiredPermission: 'inventory:view',
              })}
            />
            <Route
              path="/inventory/replenishment"
              element={guard(<AutoReplenishment user={user} />, {
                requiredPermission: 'inventory:view',
              })}
            />

            {/* Tài chính & Báo cáo */}
            <Route
              path="/reports/rpt057"
              element={guard(<RPT057 />, { requiredPermission: 'reports_finance:view' })}
            />
            <Route
              path="/reports/rpt061"
              element={guard(<RPT061 />, { requiredPermission: 'reports_finance:view' })}
            />
            <Route
              path="/accounting/pnl"
              element={<Navigate to="/reports/profit-and-loss" replace />}
            />
            <Route
              path="/reports/profit-and-loss"
              element={guard(<ProfitLossStatement />, { requiredPermission: 'reports_finance:view' })}
            />
            <Route
              path="/reports/ar-aging"
              element={guard(<ArAgingReport />, {
                allowedRoles: ['ADMIN', 'ACCOUNTANT'],
                requiredPermission: 'reports_finance:view',
              })}
            />
            <Route
              path="/reports/cash-flow"
              element={guard(<CashFlowReport />, {
                allowedRoles: ['ADMIN', 'ACCOUNTANT'],
                requiredPermission: 'reports_finance:view',
              })}
            />
            <Route
              path="/reports/purchase-promo"
              element={guard(<PurchasePromoReport />, {
                allowedRoles: ['ADMIN', 'ACCOUNTANT'],
                requiredPermission: 'reports_finance:view',
              })}
            />
            <Route
              path="/reports/distributor-performance"
              element={guard(<DistributorPerformanceReport />, { allowedRoles: ['ADMIN'] })}
            />

            {/* Tuyến bán hàng & Vận hành */}
            <Route
              path="/operations/calendar"
              element={guard(<JobCardCalendar />, { requiredPermission: 'sales_orders:view' })}
            />
            <Route
              path="/operations/gantt"
              element={guard(<TaskGantt />, { requiredPermission: 'sales_orders:view' })}
            />
            <Route
              path="/theme-review"
              element={guard(<ThemeReview />, { allowedRoles: ['ADMIN'] })}
            />

            {/* Quản trị hệ thống (ADMIN only) */}
            <Route
              path="/admin/distributors"
              element={guard(<DistributorManagement />, { allowedRoles: ['ADMIN'] })}
            />
            <Route
              path="/admin/roles-permissions"
              element={guard(<RolesPermissions />, { allowedRoles: ['ADMIN'] })}
            />
            <Route
              path="/admin/users"
              element={guard(<UserManagement />, { allowedRoles: ['ADMIN'] })}
            />
            <Route
              path="/admin/customer-approvals"
              element={guard(<CustomerApprovals />, { allowedRoles: ['ADMIN'] })}
            />

            {/* Trung tâm Thông báo dùng chung cho mọi tài khoản đã đăng nhập */}
            <Route
              path="/notifications"
              element={guard(<WarehouseNotifications user={user} />)}
            />

            {/* Không gian Thủ kho (WAREHOUSE_KEEPER & ADMIN) */}
            <Route
              path="/warehouse"
              element={guard(<WarehouseDashboard user={user} />, {
                allowedRoles: ['WAREHOUSE_KEEPER', 'ADMIN'],
              })}
            />
            <Route
              path="/warehouse/stocktake"
              element={guard(<WarehouseStocktakeList user={user} />, {
                allowedRoles: ['WAREHOUSE_KEEPER', 'ADMIN'],
              })}
            />
            <Route
              path="/warehouse/stocktake/:id"
              element={guard(<WarehouseStocktakeDetail user={user} />, {
                allowedRoles: ['WAREHOUSE_KEEPER', 'ADMIN'],
              })}
            />
            <Route
              path="/warehouse/delivery"
              element={guard(<WarehouseDeliveryList user={user} />, {
                allowedRoles: ['WAREHOUSE_KEEPER', 'ADMIN'],
              })}
            />
            <Route
              path="/warehouse/delivery/:id"
              element={guard(<WarehouseDeliveryDetail user={user} />, {
                allowedRoles: ['WAREHOUSE_KEEPER', 'ADMIN'],
              })}
            />
            <Route
              path="/warehouse/notifications"
              element={guard(<WarehouseNotifications user={user} />, {
                allowedRoles: ['WAREHOUSE_KEEPER', 'ADMIN'],
              })}
            />

            {/* Catch-all: điều hướng về trang chủ (sẽ qua ProtectedRoute kiểm tra đăng nhập) */}
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </ErrorBoundary>
      </BrowserRouter>
    </NotificationProvider>
  );
}

export default App;
