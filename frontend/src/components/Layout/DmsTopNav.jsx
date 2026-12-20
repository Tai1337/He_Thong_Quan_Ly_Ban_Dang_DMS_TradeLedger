import { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { useLocation, useNavigate, Link } from 'react-router-dom';
import {
  Search,
  Bell,
  ChevronDown,
  ChevronRight,
  LogOut,
  User,
  Shield,
  Layers,
  ShoppingCart,
  TrendingUp,
  Truck,
  CheckSquare,
  BookOpen,
  Keyboard,
  PhoneCall,
  KeyRound,
  X,
  CheckCircle2,
  AlertCircle,
  Home,
  FileText,
  PlusCircle,
  ClipboardCheck,
  Gift,
  BarChart3,
  PieChart,
  FileSpreadsheet,
  Calendar,
  Settings,
  Building2,
  Receipt,
  UserCheck,
  Grid,
  CalendarClock,
  SlidersHorizontal,
  ArrowRightLeft,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import {
  changePassword,
  getDistributors,
  getNotifications,
  getUnreadNotificationCount,
  markNotificationRead,
  markAllNotificationsRead,
} from '../../services/api';
import { hasPermission } from '../../utils/authPermission';
import {
  getAdminSelectedDistributorId,
  isAdminUser,
  setAdminSelectedDistributorId,
} from '../../utils/activeDistributor';
import './DmsTopNav.css';

const TOP_NAV_GROUPS = [
  {
    id: 'home',
    label: 'Trang chủ',
    path: '/',
    items: [],
  },
  {
    id: 'warehouse',
    label: 'Thủ kho',
    requiredRole: 'WAREHOUSE_KEEPER',
    items: [
      { label: 'Dashboard Thủ kho', path: '/warehouse', icon: Home },
      { label: 'Phiếu kiểm kê của tôi', path: '/warehouse/stocktake', icon: ClipboardCheck },
      { label: 'Yêu cầu xuất kho', path: '/warehouse/delivery', icon: Truck },
      { label: 'Thông báo', path: '/warehouse/notifications', icon: Bell },
    ],
  },
  {
    id: 'system',
    label: 'Hệ thống',
    requiredPermission: 'users_roles:manage',
    items: [
      { label: 'Duyệt Khách hàng Web Shop', path: '/admin/customer-approvals', icon: UserCheck, requiredPermission: 'users_roles:manage' },
      { label: 'Cài đặt Quảng cáo & Chiến dịch Web', path: '/admin/customer-approvals?tab=banners', icon: Gift, requiredPermission: 'users_roles:manage' },
      { label: 'Quản lý NPP trực thuộc', path: '/admin/distributors', icon: Building2, requiredPermission: 'users_roles:manage' },
      { label: 'Quản lý Người dùng', path: '/admin/users', icon: Settings, requiredPermission: 'users_roles:manage' },
      { label: 'Ma trận Phân quyền (Roles)', path: '/admin/roles-permissions', icon: Shield, requiredPermission: 'users_roles:manage' },
    ],
  },
  {
    id: 'inventory',
    label: 'PH Kho hàng',
    requiredPermission: ['inventory:view', 'inventory_counts:view'],
    items: [
      { label: 'Kho bãi & 4 Kho Logic', path: '/inventory/warehouses', icon: Building2, requiredPermission: 'inventory:view' },
      { label: 'Sơ đồ Vị trí Kho (Zone & Pallet)', path: '/inventory/floor-map', icon: Grid, requiredPermission: 'inventory:view' },
      { label: 'Hạn sử dụng & Cảnh báo FEFO', path: '/inventory/expiry', icon: CalendarClock, requiredPermission: 'inventory:view' },
      { label: 'Điều chỉnh & Tách trạng thái lô', path: '/inventory/adjustments', icon: SlidersHorizontal, requiredPermission: 'inventory:view' },
      { label: 'Điều chuyển Kho / Vị trí Pallet', path: '/inventory/transfers', icon: ArrowRightLeft, requiredPermission: 'inventory:view' },
      { label: 'Kiểm kê kho (Định kỳ / Cycle / Mù)', path: '/inventory/counts', icon: ClipboardCheck, requiredPermission: 'inventory_counts:view' },
      { label: 'Đổi trả hàng điểm bán', path: '/inventory/sales-returns', icon: RotateCcw, requiredPermission: 'inventory:view' },
      { label: 'Đề xuất đặt hàng tự động (PO)', path: '/inventory/replenishment', icon: Sparkles, requiredPermission: 'inventory:view' },
      { label: 'Nhật ký giao dịch kho', path: '/inventory/transactions', icon: FileText, requiredPermission: 'inventory:view' },
      { label: 'RPT083 - Báo cáo tồn kho NPP', path: '/inventory/rpt083', icon: BarChart3, requiredPermission: 'inventory:view' },
    ],
  },
  {
    id: 'purchase',
    label: 'PH Đặt hàng',
    requiredPermission: 'purchase_orders:view',
    items: [
      { label: 'Đơn đặt hàng mua (PO)', path: '/purchase/purchase-orders', icon: FileText, requiredPermission: 'purchase_orders:view' },
      { label: 'Lập đơn đặt mua mới', path: '/purchase/purchase-orders/create', icon: PlusCircle, requiredPermission: 'purchase_orders:create' },
      { label: 'Nhập kho mua hàng (D+3)', path: '/purchase/receiving', icon: Truck, requiredPermission: 'purchase_orders:receive' },
    ],
  },
  {
    id: 'sales',
    label: 'PH Bán hàng',
    requiredPermission: ['sales_orders:view', 'delivery_trips:view'],
    items: [
      { label: 'Danh sách đơn bán (SO)', path: '/sales/sales-orders', icon: FileText, requiredPermission: 'sales_orders:view' },
      { label: 'Lập đơn bán hàng mới', path: '/sales/sales-orders?create=true', icon: PlusCircle, requiredPermission: 'sales_orders:create' },
      { label: 'Kiểm tra thiếu tồn (RPT005)', path: '/sales/sales-orders?rpt005=true', icon: CheckSquare, requiredPermission: 'inventory:view' },
      { label: 'Chuyến xe & Điều phối giao', path: '/logistics/delivery-trips', icon: Truck, requiredPermission: 'delivery_trips:view' },
    ],
  },
  {
    id: 'promotions',
    label: 'Khuyến mãi',
    requiredPermission: ['sales_orders:view', 'promotions:claim', 'promotions:manage'],
    path: '/promotions',
    items: [
      { label: 'Chương trình & Công văn KM', path: '/promotions', icon: Gift, requiredPermission: ['sales_orders:view', 'promotions:manage'] },
      { label: 'Thu hồi Khuyến mãi', path: '/promotions/claims', icon: Receipt, requiredPermission: ['promotions:claim', 'promotions:approve_claim', 'promotions:manage'] },
    ],
  },
  {
    id: 'routes',
    label: 'Tuyến bán hàng',
    requiredPermission: 'sales_orders:view',
    items: [
      { label: 'Lập tuyến bán hàng (MCP)', path: '/operations/calendar', icon: Calendar },
      { label: 'Biểu đồ tiến độ công việc', path: '/operations/gantt', icon: Layers },
    ],
  },
  {
    id: 'reports',
    label: 'Tài chính & Báo cáo',
    requiredPermission: ['reports_finance:view', 'inventory:view'],
    items: [
      { label: 'Báo cáo KQKD (Profit & Loss)', path: '/reports/profit-and-loss', icon: PieChart, requiredPermission: 'reports_finance:view' },
      { label: 'Dòng tiền & Chi phí (Cash Flow)', path: '/reports/cash-flow', icon: TrendingUp, requiredPermission: 'reports_finance:view' },
      { label: 'RPT084 - Công nợ & Tuổi nợ ĐL', path: '/reports/ar-aging', icon: Receipt, requiredPermission: 'reports_finance:view' },
      { label: 'Mua hàng (PO) & Bù trừ KM', path: '/reports/purchase-promo', icon: ShoppingCart, requiredPermission: 'reports_finance:view' },
      { label: 'Hiệu suất Hệ thống Đa NPP', path: '/reports/distributor-performance', icon: Building2, requiredPermission: 'distributors:manage' },
      { label: 'RPT057 - Doanh số & Sản lượng', path: '/reports/rpt057', icon: BarChart3, requiredPermission: 'reports_finance:view' },
      { label: 'RPT061 - Chi tiết dòng hàng bán', path: '/reports/rpt061', icon: FileSpreadsheet, requiredPermission: 'reports_finance:view' },
      { label: 'RPT083 - Báo cáo tồn kho NPP', path: '/inventory/rpt083', icon: BarChart3, requiredPermission: 'inventory:view' },
    ],
  },
];

const QUICK_LINKS = [
  { label: 'Trang chủ Điều hành', sub: 'Bàn làm việc DMS', path: '/', type: 'Tổng quan' },
  { label: 'Danh sách Đơn bán hàng (SO)', sub: 'Bán hàng • Đơn chốt giao', path: '/sales/sales-orders', type: 'Bán hàng', requiredPermission: 'sales_orders:view' },
  { label: 'Đơn đặt hàng mua (PO)', sub: 'Mua hàng • Đặt hàng NCC', path: '/purchase/purchase-orders', type: 'Đặt hàng', requiredPermission: 'purchase_orders:view' },
  { label: 'Chuyến xe & Điều phối giao', sub: 'Giao nhận • Đối soát COD', path: '/logistics/delivery-trips', type: 'Giao nhận', requiredPermission: 'delivery_trips:view' },
  { label: 'Chương trình & Công văn KM', sub: 'Khuyến mãi • Chiết khấu & Công văn in', path: '/promotions', type: 'Khuyến mãi', requiredPermission: ['sales_orders:view', 'promotions:manage'] },
  { label: 'Thu hồi Khuyến mãi', sub: 'Khuyến mãi • Bù trừ đơn PO ngày 1-10', path: '/promotions/claims', type: 'Khuyến mãi', allowedRoles: ['ADMIN', 'ACCOUNTANT'], requiredPermission: ['promotions:claim', 'promotions:approve_claim', 'promotions:manage'] },
  { label: 'Kho bãi & 4 Kho Logic', sub: 'Kho bãi • Available / Promo / Quarantine / Allocated', path: '/inventory/warehouses', type: 'Kho', requiredPermission: 'inventory:view' },
  { label: 'Sơ đồ Vị trí Kho (2D Pallet)', sub: 'Kho bãi • Khu vực • Hàng • Khối Pallet', path: '/inventory/floor-map', type: 'Kho', requiredPermission: 'inventory:view' },
  { label: 'Hạn sử dụng & Cảnh báo FEFO', sub: 'Kho bãi • Quét tự động hết hạn & Cận date', path: '/inventory/expiry', type: 'Kho', requiredPermission: 'inventory:view' },
  { label: 'Điều chỉnh & Tách trạng thái lô', sub: 'Kho bãi • Tách lẻ hỏng & Xuất hủy duyệt 2 cấp', path: '/inventory/adjustments', type: 'Kho', requiredPermission: 'inventory:view' },
  { label: 'Điều chuyển Kho / Vị trí Pallet', sub: 'Kho bãi • Chuyển kho nội bộ & Vị trí kệ', path: '/inventory/transfers', type: 'Kho', requiredPermission: 'inventory:view' },
  { label: 'Đổi trả hàng điểm bán', sub: 'Kho bãi • Bù trừ công nợ / Đổi ngang hàng mới', path: '/inventory/sales-returns', type: 'Kho', requiredPermission: 'inventory:view' },
  { label: 'Đề xuất đặt hàng tự động (PO)', sub: 'Kho bãi • Tính Lead time & Tạo PO nháp 1-click', path: '/inventory/replenishment', type: 'Kho', requiredPermission: 'inventory:view' },
  { label: 'Nhật ký giao dịch kho', sub: 'Kho bãi • Sổ giao dịch xuất nhập', path: '/inventory/transactions', type: 'Kho', requiredPermission: 'inventory:view' },
  { label: 'Kiểm kê kho hàng', sub: 'Kho bãi • Đếm tồn thực tế', path: '/inventory/counts', type: 'Kho', requiredPermission: 'inventory_counts:view' },
  { label: 'RPT083 - Báo cáo tồn kho NPP', sub: 'Tồn kho • Hạn dùng FEFO', path: '/inventory/rpt083', type: 'Báo cáo', requiredPermission: 'inventory:view' },
  { label: 'RPT057 - Doanh số & Sản lượng', sub: 'Báo cáo • Theo SKU / Đại lý / VNBH', path: '/reports/rpt057', type: 'Báo cáo', requiredPermission: 'reports_finance:view' },
  { label: 'RPT061 - Chi tiết dòng hàng bán', sub: 'Báo cáo • Bảng kê Line Item', path: '/reports/rpt061', type: 'Báo cáo', requiredPermission: 'reports_finance:view' },
  { label: 'Báo cáo KQKD (Profit & Loss)', sub: 'Tài chính • Doanh thu & Giá vốn', path: '/reports/profit-and-loss', type: 'Tài chính', requiredPermission: 'reports_finance:view' },
  { label: 'Báo cáo Dòng tiền & Chi phí', sub: 'Tài chính • Thu chi & OPEX', path: '/reports/cash-flow', type: 'Tài chính', allowedRoles: ['ADMIN', 'ACCOUNTANT'], requiredPermission: 'reports_finance:view' },
  { label: 'RPT084 - Công nợ & Tuổi nợ ĐL', sub: 'Tài chính • Hóa đơn quá hạn AR', path: '/reports/ar-aging', type: 'Tài chính', allowedRoles: ['ADMIN', 'ACCOUNTANT'], requiredPermission: 'reports_finance:view' },
  { label: 'Mua hàng PO & Bù trừ Khuyến mãi', sub: 'Tài chính • Đối soát PO & Thu hồi KM', path: '/reports/purchase-promo', type: 'Tài chính', allowedRoles: ['ADMIN', 'ACCOUNTANT'], requiredPermission: 'reports_finance:view' },
  { label: 'Hiệu suất Hệ thống Đa NPP', sub: 'Quản trị • So sánh doanh thu các NPP', path: '/reports/distributor-performance', type: 'Tài chính', allowedRoles: ['ADMIN'] },
  { label: 'Duyệt Khách hàng Web Shop', sub: 'Quản trị • Duyệt địa chỉ & tọa độ GPS', path: '/admin/customer-approvals', type: 'Hệ thống', allowedRoles: ['ADMIN'] },
  { label: 'Cài đặt Quảng cáo & Chiến dịch Web', sub: 'Quản trị • Banner, Chiến dịch & Ảnh Cloudinary', path: '/admin/customer-approvals?tab=banners', type: 'Hệ thống', allowedRoles: ['ADMIN'] },
  { label: 'Quản lý NPP trực thuộc', sub: 'Quản trị • Hệ thống đại lý NPP', path: '/admin/distributors', type: 'Hệ thống', allowedRoles: ['ADMIN'] },
  { label: 'Ma trận Phân quyền (Roles)', sub: 'Quản trị • Phân quyền vai trò', path: '/admin/roles-permissions', type: 'Hệ thống', allowedRoles: ['ADMIN'] },
  { label: 'Quản lý người dùng', sub: 'Quản trị • Cấp tài khoản theo NPP', path: '/admin/users', type: 'Hệ thống', allowedRoles: ['ADMIN'] },
];

const isSubItemActive = (subPath, currentPathname, currentSearch) => {
  const [subBasePath, subQuery] = subPath.split('?');
  if (currentPathname !== subBasePath) return false;
  const currentParams = new URLSearchParams(currentSearch);
  if (subQuery) {
    const subParams = new URLSearchParams(subQuery);
    return Array.from(subParams.entries()).every(([k, v]) => currentParams.get(k) === v);
  }
  return currentParams.get('create') !== 'true' && currentParams.get('rpt005') !== 'true';
};

export default function DmsTopNav({ user, onLogout }) {
  const location = useLocation();
  const navigate = useNavigate();

  const currentUser = useMemo(() => {
    if (user) return user;
    try {
      const saved = localStorage.getItem('current_user');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  }, [user]);

  const [openMenuId, setOpenMenuId] = useState(null);
  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);
  const [isNotifOpen, setIsNotifOpen] = useState(false);
  const [isHelpOpen, setIsHelpOpen] = useState(false);

  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [isChangePassOpen, setIsChangePassOpen] = useState(false);
  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passAlert, setPassAlert] = useState(null);
  const [passLoading, setPassLoading] = useState(false);

  const closeMenuTimeout = useRef(null);
  const navContainerRef = useRef(null);

  const [dbNotifications, setDbNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);

  const isAdmin = isAdminUser(currentUser);
  const [distributors, setDistributors] = useState([]);
  const [activeDistributorId, setActiveDistributorId] = useState(() => getAdminSelectedDistributorId());

  useEffect(() => {
    if (!isAdmin) return undefined;
    let mounted = true;
    const loadDistributors = async () => {
      try {
        const res = await getDistributors();
        if (mounted) {
          setDistributors(Array.isArray(res?.data) ? res.data : []);
        }
      } catch {
        // ignore switcher load error
      }
    };
    loadDistributors();
    const syncSwitcher = (e) => {
      setActiveDistributorId(String(e?.detail?.distributorId || getAdminSelectedDistributorId()));
    };
    window.addEventListener('dms:distributors-updated', loadDistributors);
    window.addEventListener('dms:distributor-changed', syncSwitcher);
    return () => {
      mounted = false;
      window.removeEventListener('dms:distributors-updated', loadDistributors);
      window.removeEventListener('dms:distributor-changed', syncSwitcher);
    };
  }, [isAdmin]);

  const visibleGroups = useMemo(() => {
    const isWarehouseStaff = currentUser?.roleCode === 'WAREHOUSE_KEEPER';
    return TOP_NAV_GROUPS
      .filter((group) => {
        if (group.id === 'home' && isWarehouseStaff) return false;
        if (group.requiredRole) {
          return currentUser?.roleCode === group.requiredRole;
        }
        if (group.requiredPermission) {
          return hasPermission(currentUser, group.requiredPermission);
        }
        return true;
      })
      .map((group) => ({
        ...group,
        visibleItems: (group.items || []).filter(
          (item) => !item.requiredPermission || hasPermission(currentUser, item.requiredPermission),
        ),
      }))
      .filter((group) => group.id === 'home' || group.visibleItems.length > 0);
  }, [currentUser]);

  const fetchTopNotifications = useCallback(async () => {
    if (!currentUser) return;
    try {
      const [listRes, countRes] = await Promise.all([
        getNotifications({ limit: 8 }),
        getUnreadNotificationCount(),
      ]);
      setDbNotifications(listRes?.data || []);
      setUnreadCount(countRes?.unreadCount ?? listRes?.unreadCount ?? 0);
    } catch {
      // ignore polling error
    }
  }, [currentUser]);

  useEffect(() => {
    if (!currentUser) return;
    Promise.resolve().then(() => fetchTopNotifications());
    const timer = setInterval(fetchTopNotifications, 30000);
    const onRealtimeNotif = (e) => {
      const incoming = e.detail;
      if (incoming) {
        setDbNotifications((prev) => [incoming, ...prev].slice(0, 8));
        setUnreadCount((prev) => prev + 1);
      } else {
        fetchTopNotifications();
      }
    };
    window.addEventListener('dms:notification', onRealtimeNotif);
    window.addEventListener('dms:notifications-updated', fetchTopNotifications);
    return () => {
      clearInterval(timer);
      window.removeEventListener('dms:notification', onRealtimeNotif);
      window.removeEventListener('dms:notifications-updated', fetchTopNotifications);
    };
  }, [currentUser, fetchTopNotifications]);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsSearchOpen((prev) => !prev);
      }
      if (e.key === 'Escape') {
        setOpenMenuId(null);
        setIsSearchOpen(false);
        setIsProfileOpen(false);
        setIsChangePassOpen(false);
        setIsNotifOpen(false);
        setIsHelpOpen(false);
        setIsUserMenuOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (navContainerRef.current && !navContainerRef.current.contains(e.target)) {
        setOpenMenuId(null);
        setIsNotifOpen(false);
        setIsHelpOpen(false);
        setIsUserMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleNotifClick = async (n) => {
    setIsNotifOpen(false);
    try {
      if (!n.isRead) {
        await markNotificationRead(n.id);
        setDbNotifications((prev) =>
          prev.map((item) => (item.id === n.id ? { ...item, isRead: true } : item)),
        );
        setUnreadCount((prev) => Math.max(0, prev - 1));
      }
    } catch {
      // ignore error
    }
    if (n.navigateTo) {
      navigate(n.navigateTo);
    }
  };

  const handleMarkAllTopRead = async () => {
    try {
      await markAllNotificationsRead();
      setDbNotifications((prev) => prev.map((item) => ({ ...item, isRead: true })));
      setUnreadCount(0);
    } catch {
      // ignore error
    }
  };

  const filteredQuickLinks = QUICK_LINKS.filter((item) => {
    const roleCode = currentUser?.roleCode;
    if (roleCode !== 'ADMIN') {
      if (item.allowedRoles && !item.allowedRoles.includes(roleCode)) return false;
      if (item.requiredPermission && !hasPermission(currentUser, item.requiredPermission)) return false;
    }
    return (
      item.label.toLowerCase().includes(searchQuery.toLowerCase()) ||
      item.sub.toLowerCase().includes(searchQuery.toLowerCase())
    );
  });

  const handleGroupMouseEnter = (id) => {
    if (closeMenuTimeout.current) {
      clearTimeout(closeMenuTimeout.current);
      closeMenuTimeout.current = null;
    }
    setOpenMenuId(id);
  };

  const handleNavBarLeave = () => {
    closeMenuTimeout.current = setTimeout(() => {
      setOpenMenuId(null);
    }, 180);
  };

  const handleSelectPath = (path) => {
    setOpenMenuId(null);
    setIsSearchOpen(false);
    setSearchQuery('');
    navigate(path);
  };

  const handleChangePasswordSubmit = async (e) => {
    e.preventDefault();
    if (newPassword !== confirmPassword) {
      setPassAlert({ type: 'error', message: 'Mật khẩu xác nhận không khớp' });
      return;
    }
    if (newPassword.length < 6) {
      setPassAlert({ type: 'error', message: 'Mật khẩu mới phải có ít nhất 6 ký tự' });
      return;
    }
    try {
      setPassLoading(true);
      setPassAlert(null);
      await changePassword(oldPassword, newPassword);
      setPassAlert({ type: 'success', message: 'Đổi mật khẩu thành công!' });
      setOldPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setTimeout(() => {
        setIsChangePassOpen(false);
        setPassAlert(null);
      }, 1800);
    } catch (err) {
      setPassAlert({ type: 'error', message: err.message || 'Lỗi khi đổi mật khẩu' });
    } finally {
      setPassLoading(false);
    }
  };

  return (
    <div className="dms-topnav-wrapper" ref={navContainerRef}>
      {/* TẦNG 1: TOP UTILITY BAR (TRẮNG SẠCH KIOTVIET STYLE) */}
      <header className="dms-utility-bar">
        <div className="dms-utility-left">
          <Link to="/" className="dms-brand-link" title="Trang chủ DMS-NPP TradeLedger">
            <img src="/logo.png" alt="Logo DMS TradeLedger" className="dms-brand-logo" />
            <span className="dms-operator-name">DMS-NPP TradeLedger</span>
          </Link>
          <span className="dms-role-chip">
            {currentUser?.roleName || currentUser?.roleCode || 'DMS-NPP'}
          </span>
          {isAdmin ? (
            <label className="dms-dist-switcher" title="Chuyển ngữ cảnh NPP làm việc">
              <Building2 size={13} />
              <select
                value={activeDistributorId}
                onChange={(e) => {
                  const nextVal = e.target.value;
                  setActiveDistributorId(nextVal);
                  setAdminSelectedDistributorId(nextVal);
                }}
              >
                <option value="ALL">Toàn hệ thống (Tất cả NPP)</option>
                {distributors.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.code} — {d.name}
                  </option>
                ))}
              </select>
            </label>
          ) : currentUser?.distributorName ? (
            <span className="dms-dist-badge" title="Nhà Phân Phối trực thuộc">
              <Building2 size={12} />
              <span>{currentUser.distributorName}</span>
            </span>
          ) : null}
        </div>

        <div className="dms-utility-right">
          <button
            type="button"
            className="dms-quick-search-btn"
            onClick={() => setIsSearchOpen(true)}
            title="Tìm nhanh chức năng (Ctrl + K)"
          >
            <Search size={13} />
            <span>Tìm nhanh chức năng…</span>
            <kbd>Ctrl+K</kbd>
          </button>

          {/* Notifications */}
          <div className="dms-util-dropdown-wrap">
            <button
              type="button"
              className="dms-util-icon-btn"
              title="Thông báo hệ thống"
              onClick={() => {
                setIsNotifOpen(!isNotifOpen);
                setIsHelpOpen(false);
                setIsUserMenuOpen(false);
              }}
            >
              <Bell size={15} />
              {unreadCount > 0 && <span className="dms-notif-dot" />}
            </button>

            {isNotifOpen && (
              <div className="dms-dropdown-panel dms-notif-panel">
                <div className="dms-panel-header">
                  <h4>Thông báo hệ thống</h4>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span className="dms-panel-badge">{unreadCount} mới</span>
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={handleMarkAllTopRead}
                        style={{
                          background: 'none',
                          border: 'none',
                          color: '#2563eb',
                          fontSize: 11,
                          fontWeight: 600,
                          cursor: 'pointer',
                        }}
                      >
                        Đọc hết
                      </button>
                    )}
                  </div>
                </div>
                <div className="dms-panel-list">
                  {dbNotifications.length === 0 ? (
                    <div style={{ padding: '16px', textAlign: 'center', fontSize: 12, color: '#64748b' }}>
                      Không có thông báo nào
                    </div>
                  ) : (
                    dbNotifications.map((n) => (
                      <div
                        key={n.id}
                        className="dms-notif-item"
                        style={!n.isRead ? { backgroundColor: '#eff6ff' } : undefined}
                        onClick={() => handleNotifClick(n)}
                      >
                        <div className="dms-notif-icon" style={{ backgroundColor: '#0066da18', color: '#0066da' }}>
                          <Bell size={15} />
                        </div>
                        <div className="dms-notif-content">
                          <span className="dms-notif-title">{n.title}</span>
                          <span className="dms-notif-desc">{n.body}</span>
                          <span className="dms-notif-time">
                            {new Date(n.createdAt).toLocaleString('vi-VN')}
                          </span>
                        </div>
                      </div>
                    ))
                  )}
                </div>
                <div className="dms-notif-footer">
                  <button
                    type="button"
                    className="dms-notif-view-all-btn"
                    onClick={() => {
                      setIsNotifOpen(false);
                      navigate(
                        currentUser?.roleCode === 'WAREHOUSE_KEEPER'
                          ? '/warehouse/notifications'
                          : '/notifications',
                      );
                    }}
                  >
                    <span>Xem tất cả thông báo</span>
                    <ChevronRight size={14} />
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Help */}
          <div className="dms-util-dropdown-wrap">
            <button
              type="button"
              className="dms-util-text-btn"
              onClick={() => {
                setIsHelpOpen(!isHelpOpen);
                setIsNotifOpen(false);
                setIsUserMenuOpen(false);
              }}
            >
              <span>Trợ giúp</span>
              <ChevronDown size={13} />
            </button>

            {isHelpOpen && (
              <div className="dms-dropdown-panel dms-help-panel">
                <div className="dms-panel-header">
                  <h4>Trung tâm Trợ giúp</h4>
                </div>
                <div
                  className="dms-drop-item"
                  onClick={() => {
                    setIsHelpOpen(false);
                    alert('Hệ thống DMS-NPP TradeLedger phiên bản Enterprise.\nĐồng bộ quy chuẩn phân phối DMS.');
                  }}
                >
                  <BookOpen size={14} style={{ color: '#0066da' }} />
                  <span>Hướng dẫn sử dụng</span>
                </div>
                <div
                  className="dms-drop-item"
                  onClick={() => {
                    setIsHelpOpen(false);
                    setIsSearchOpen(true);
                  }}
                >
                  <Keyboard size={14} style={{ color: '#0891b2' }} />
                  <span>Tìm kiếm nhanh (Ctrl+K)</span>
                </div>
                <div
                  className="dms-drop-item"
                  onClick={() => {
                    setIsHelpOpen(false);
                    alert('Tổng đài hỗ trợ kỹ thuật: 1900-8888 (Nhánh 2: Hỗ trợ Kế toán & Vận hành)');
                  }}
                >
                  <PhoneCall size={14} style={{ color: '#059669' }} />
                  <span>Hỗ trợ kỹ thuật</span>
                </div>
              </div>
            )}
          </div>

          {/* User Profile Menu */}
          <div className="dms-util-dropdown-wrap">
            <button
              type="button"
              className="dms-user-trigger"
              onClick={() => {
                setIsUserMenuOpen(!isUserMenuOpen);
                setIsNotifOpen(false);
                setIsHelpOpen(false);
              }}
              title={currentUser?.email || 'Tài khoản'}
            >
              <span className="dms-user-avatar">
                {(currentUser?.fullName || currentUser?.username || 'A').charAt(0).toUpperCase()}
              </span>
              <span className="dms-user-name">
                {currentUser?.fullName || currentUser?.username || 'Tài khoản'}
              </span>
              <ChevronDown size={13} />
            </button>

            {isUserMenuOpen && (
              <div className="dms-dropdown-panel dms-user-panel">
                <div className="dms-user-panel-head">
                  <strong>{currentUser?.fullName || currentUser?.username || 'Administrator'}</strong>
                  <span>{currentUser?.email || 'admin@dms.local'}</span>
                  <span className="dms-user-panel-role">
                    {currentUser?.roleName || currentUser?.roleCode || 'QUẢN TRỊ'}
                  </span>
                </div>
                <button
                  type="button"
                  className="dms-drop-item"
                  onClick={() => {
                    setIsUserMenuOpen(false);
                    setIsProfileOpen(true);
                  }}
                >
                  <User size={14} /> Hồ sơ cá nhân
                </button>
                <button
                  type="button"
                  className="dms-drop-item"
                  onClick={() => {
                    setIsUserMenuOpen(false);
                    setIsChangePassOpen(true);
                  }}
                >
                  <KeyRound size={14} /> Đổi mật khẩu
                </button>
                <button
                  type="button"
                  className="dms-drop-item"
                  onClick={() => {
                    setIsUserMenuOpen(false);
                    navigate('/admin/roles-permissions');
                  }}
                >
                  <Shield size={14} /> Phân quyền (Roles)
                </button>
                <div className="dms-drop-divider" />
                <button type="button" className="dms-drop-item is-danger" onClick={onLogout}>
                  <LogOut size={14} /> Đăng xuất
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* TẦNG 2: HORIZONTAL MODULE MENU BAR (GIỐNG ẢNH MẪU) */}
      <nav
        className="dms-module-menubar"
        aria-label="Phân hệ DMS"
        onMouseLeave={handleNavBarLeave}
      >
        <div className="dms-module-menubar-inner">
          {visibleGroups.map((group) => {
            const isGroupActive =
              group.id === 'home'
                ? location.pathname === '/'
                : group.visibleItems.some((sub) => location.pathname === sub.path.split('?')[0]);
            const isOpen = openMenuId === group.id;

            return (
              <div
                key={group.id}
                className="dms-menu-group"
                onMouseEnter={() => {
                  if (group.visibleItems.length > 0) handleGroupMouseEnter(group.id);
                  else setOpenMenuId(null);
                }}
              >
                <button
                  type="button"
                  className={`dms-menu-trigger ${isGroupActive ? 'active' : ''} ${isOpen ? 'open' : ''}`}
                  onClick={() => {
                    if (group.path && group.visibleItems.length === 0) {
                      handleSelectPath(group.path);
                    } else if (group.visibleItems.length === 1 && group.path) {
                      handleSelectPath(group.path);
                    } else {
                      setOpenMenuId(isOpen ? null : group.id);
                    }
                  }}
                >
                  {group.id === 'home' ? (
                    <Home size={13} />
                  ) : (
                    <ChevronRight size={12} className="dms-menu-caret" />
                  )}
                  <span>{group.label}</span>
                </button>

                {isOpen && group.visibleItems.length > 0 && (
                  <div className="dms-submenu-dropdown">
                    {group.visibleItems.map((sub) => {
                      const SubIcon = sub.icon || FileText;
                      const active = isSubItemActive(sub.path, location.pathname, location.search);
                      return (
                        <button
                          key={sub.path}
                          type="button"
                          className={`dms-submenu-item ${active ? 'active' : ''}`}
                          onClick={() => handleSelectPath(sub.path)}
                        >
                          <SubIcon size={14} />
                          <span>{sub.label}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <Link
          to="/shop"
          target="_blank"
          className="dms-shop-cta-white"
          title="Mở Cổng đặt hàng trực tuyến (/shop)"
        >
          <ShoppingCart size={14} />
          <span>Web Bán Hàng</span>
        </Link>
      </nav>

      {/* QUICK SEARCH MODAL (Ctrl + K) */}
      {isSearchOpen && (
        <div className="modal-backdrop" onClick={() => setIsSearchOpen(false)}>
          <div className="dms-modal-box dms-search-modal" onClick={(e) => e.stopPropagation()}>
            <div className="dms-search-modal-head">
              <Search size={17} style={{ color: '#0066da' }} />
              <input
                type="text"
                autoFocus
                placeholder="Tìm nhanh chứng từ, phân hệ, báo cáo..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="dms-search-modal-input"
              />
              <button type="button" className="dms-modal-x-btn" onClick={() => setIsSearchOpen(false)}>
                <X size={16} />
              </button>
            </div>

            <div className="dms-search-results">
              {filteredQuickLinks.map((item) => (
                <button
                  key={item.path}
                  type="button"
                  className="dms-search-result-row"
                  onClick={() => handleSelectPath(item.path)}
                >
                  <div className="dms-search-result-main">
                    <span className="dms-search-result-label">{item.label}</span>
                    <span className="dms-search-result-sub">• {item.sub}</span>
                  </div>
                  <span className="dms-search-result-type">{item.type}</span>
                </button>
              ))}
              {filteredQuickLinks.length === 0 && (
                <div className="dms-search-empty">
                  Không tìm thấy kết quả phù hợp với từ khóa "{searchQuery}"
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* MODAL HỒ SƠ CÁ NHÂN */}
      {isProfileOpen && (
        <div className="modal-backdrop" onClick={() => setIsProfileOpen(false)}>
          <div className="dms-modal-box dms-profile-modal" onClick={(e) => e.stopPropagation()}>
            <div className="dms-modal-navy-head">
              <span>HỒ SƠ TÀI KHOẢN</span>
              <button type="button" className="dms-modal-x-light" onClick={() => setIsProfileOpen(false)}>
                <X size={15} />
              </button>
            </div>
            <div className="dms-profile-body">
              <div className="dms-profile-top">
                <div className="dms-profile-avatar-lg">
                  {(currentUser?.fullName || currentUser?.username || 'A').charAt(0).toUpperCase()}
                </div>
                <div>
                  <div className="dms-profile-fullname">{currentUser?.fullName || currentUser?.username}</div>
                  <div className="dms-profile-email">{currentUser?.email || 'Chưa cập nhật email'}</div>
                </div>
              </div>
              <div className="dms-profile-grid">
                <span className="dms-profile-lbl">Vai trò:</span>
                <span className="dms-profile-val is-role">{currentUser?.roleName || currentUser?.roleCode || 'N/A'}</span>
                <span className="dms-profile-lbl">Tên đăng nhập:</span>
                <span className="dms-profile-val">{currentUser?.username}</span>
                <span className="dms-profile-lbl">Số điện thoại:</span>
                <span className="dms-profile-val">{currentUser?.phone || 'Chưa cập nhật'}</span>
                <span className="dms-profile-lbl">Nhà phân phối:</span>
                <span className="dms-profile-val">{currentUser?.distributor?.name || 'INK.AD.NPP-TEST.01'}</span>
              </div>
            </div>
            <div className="dms-modal-foot">
              <button
                type="button"
                className="dms-btn dms-btn-outline"
                onClick={() => {
                  setIsProfileOpen(false);
                  setIsChangePassOpen(true);
                }}
              >
                Đổi mật khẩu
              </button>
              <button
                type="button"
                className="dms-btn dms-btn-navy"
                onClick={() => setIsProfileOpen(false)}
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL ĐỔI MẬT KHẨU */}
      {isChangePassOpen && (
        <div className="modal-backdrop" onClick={() => setIsChangePassOpen(false)}>
          <div className="dms-modal-box dms-profile-modal" onClick={(e) => e.stopPropagation()}>
            <div className="dms-modal-navy-head">
              <span>ĐỔI MẬT KHẨU CÁ NHÂN</span>
              <button type="button" className="dms-modal-x-light" onClick={() => setIsChangePassOpen(false)}>
                <X size={15} />
              </button>
            </div>
            <form onSubmit={handleChangePasswordSubmit}>
              <div className="dms-profile-body">
                {passAlert && (
                  <div className={`dms-pass-alert ${passAlert.type}`}>
                    {passAlert.type === 'success' ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}
                    <span>{passAlert.message}</span>
                  </div>
                )}
                <div className="dms-form-field">
                  <label>Mật khẩu hiện tại *</label>
                  <input
                    type="password"
                    required
                    value={oldPassword}
                    onChange={(e) => setOldPassword(e.target.value)}
                    className="dms-input"
                  />
                </div>
                <div className="dms-form-field">
                  <label>Mật khẩu mới *</label>
                  <input
                    type="password"
                    required
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    className="dms-input"
                  />
                </div>
                <div className="dms-form-field">
                  <label>Xác nhận mật khẩu mới *</label>
                  <input
                    type="password"
                    required
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className="dms-input"
                  />
                </div>
              </div>
              <div className="dms-modal-foot">
                <button
                  type="button"
                  className="dms-btn dms-btn-outline"
                  onClick={() => setIsChangePassOpen(false)}
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={passLoading}
                  className="dms-btn dms-btn-steel"
                >
                  {passLoading ? 'Đang lưu...' : 'Cập nhật mật khẩu'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
