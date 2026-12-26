import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Bell,
  Building2,
  CheckCircle2,
  Clock,
  HelpCircle,
  LogOut,
  PackageSearch,
  Search,
  ShoppingCart,
  Store,
  User,
  X,
  XCircle,
} from 'lucide-react';
import { useShopAuth } from '../../../hooks/useShopAuth';
import { useShopCart } from '../../../hooks/useShopCart';
import { useEscapeKey } from '../../../hooks/useEscapeKey';
import { getShopOrderDetail } from '../../../services/api';
import './ShopShell.css';

const formatCurrency = (val) => `${new Intl.NumberFormat('vi-VN').format(Math.round(val || 0))} đ`;

export default function ShopShell({
  children,
  searchTerm = '',
  onSearchChange,
  showSearch = false,
  popularKeywords = [],
}) {
  const navigate = useNavigate();
  const { customer, isAuthenticated, isStore, logout } = useShopAuth();
  const { totalCount } = useShopCart();

  const [localSearch, setLocalSearch] = useState('');
  const [lookupOpen, setLookupOpen] = useState(false);
  const [lookupCode, setLookupCode] = useState('');
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupError, setLookupError] = useState('');
  const [lookupResult, setLookupResult] = useState(null);

  useEscapeKey(lookupOpen, () => setLookupOpen(false));

  const effectiveSearch = showSearch ? searchTerm : localSearch;

  const handleSearchFormSubmit = (e) => {
    e.preventDefault();
    if (!showSearch) {
      navigate(`/shop${localSearch.trim() ? `?q=${encodeURIComponent(localSearch.trim())}` : ''}`);
    }
  };

  const handleLookupSubmit = async (e) => {
    e.preventDefault();
    if (!lookupCode.trim()) return;
    setLookupLoading(true);
    setLookupError('');
    setLookupResult(null);
    try {
      const res = await getShopOrderDetail(lookupCode.trim());
      setLookupResult(res.data);
    } catch (err) {
      setLookupError(err.message || 'Không tìm thấy đơn hàng');
    } finally {
      setLookupLoading(false);
    }
  };

  const renderStatusDot = () => {
    if (!customer) return null;
    if (customer.approvalStatus === 'APPROVED') {
      return (
        <span className="sh-status-pill approved">
          <CheckCircle2 size={12} /> Đã duyệt
        </span>
      );
    }
    if (customer.approvalStatus === 'REJECTED') {
      return (
        <Link to="/shop/account" className="sh-status-pill rejected">
          <XCircle size={12} /> Bị từ chối
        </Link>
      );
    }
    return (
      <Link to="/shop/account" className="sh-status-pill pending">
        <Clock size={12} /> Chờ Admin duyệt
      </Link>
    );
  };

  return (
    <div className="tl-shop-shell">
      {/* Shopee-inspired 2-tier TradeLedger Blue Gradient Header */}
      <header className="sh-header">
        {/* Tier 1: Micro Utility Bar */}
        <div className="sh-topbar">
          <div className="tl-shop-container sh-topbar-inner">
            <div className="sh-topbar-left">
              <Link to="/" className="sh-top-link">
                Kênh Quản Trị ERP
              </Link>
              <span className="sh-sep" />
              <Link to="/shop/auth?tab=register" className="sh-top-link">
                Trở thành Điểm bán B2B
              </Link>
              <span className="sh-sep" />
              <button
                type="button"
                className="sh-top-link"
                onClick={() => {
                  setLookupOpen(true);
                  setLookupError('');
                  setLookupResult(null);
                }}
              >
                <PackageSearch size={13} />
                <span>Tra cứu mã đơn</span>
              </button>
              {customer?.distributor?.name && (
                <>
                  <span className="sh-sep" />
                  <span className="sh-top-dist">
                    <Building2 size={12} /> NPP: <strong>{customer.distributor.name}</strong>
                  </span>
                </>
              )}
            </div>

            <div className="sh-topbar-right">
              <a href="#campaigns" className="sh-top-link">
                <Bell size={13} />
                <span>Chiến dịch KM</span>
              </a>
              <Link to="/shop/account" className="sh-top-link">
                <HelpCircle size={13} />
                <span>Đơn hàng của tôi</span>
              </Link>
              <span className="sh-sep" />

              {isAuthenticated ? (
                <div className="sh-top-user">
                  {renderStatusDot()}
                  <Link to="/shop/account" className="sh-top-user-link">
                    {isStore ? <Store size={13} /> : <User size={13} />}
                    <span>{customer.storeName || customer.fullName}</span>
                  </Link>
                  <button
                    type="button"
                    className="sh-top-logout"
                    title="Đăng xuất"
                    onClick={() => {
                      logout();
                      navigate('/shop');
                    }}
                  >
                    <LogOut size={13} />
                  </button>
                </div>
              ) : (
                <div className="sh-top-auth">
                  <Link to="/shop/auth?tab=register" className="sh-top-link bold">
                    Đăng Ký
                  </Link>
                  <span className="sh-sep" />
                  <Link to="/shop/auth" className="sh-top-link bold">
                    Đăng Nhập
                  </Link>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Tier 2: Logo + Big White Search Bar + Cart */}
        <div className="sh-mainbar">
          <div className="tl-shop-container sh-mainbar-inner">
            <Link to="/shop" className="sh-logo">
              <span className="sh-logo-badge">
                <img src="/logo.png" alt="Logo DMS-NPP TradeLedger" className="sh-logo-img" />
              </span>
              <span className="sh-logo-text">
                <strong>TradeLedger</strong>
                <small>DMS-NPP Shop</small>
              </span>
            </Link>

            <div className="sh-search-col">
              <form className="sh-search-box" onSubmit={handleSearchFormSubmit}>
                <input
                  type="text"
                  placeholder="Tìm kiếm sản phẩm, mã SKU, ngành hàng phân phối..."
                  value={effectiveSearch}
                  onChange={(e) => {
                    if (showSearch) {
                      onSearchChange?.(e.target.value);
                    } else {
                      setLocalSearch(e.target.value);
                    }
                  }}
                />
                {effectiveSearch && (
                  <button
                    type="button"
                    className="sh-search-clear"
                    onClick={() => {
                      if (showSearch) onSearchChange?.('');
                      else setLocalSearch('');
                    }}
                    aria-label="Xóa từ khóa"
                  >
                    <X size={14} />
                  </button>
                )}
                <button type="submit" className="sh-search-submit" aria-label="Tìm kiếm">
                  <Search size={17} />
                </button>
              </form>

              {popularKeywords.length > 0 && (
                <div className="sh-hot-keywords">
                  {popularKeywords.slice(0, 8).map((kw) => (
                    <button
                      key={kw}
                      type="button"
                      onClick={() => {
                        if (showSearch) {
                          onSearchChange?.(kw);
                          document.getElementById('catalog')?.scrollIntoView({ behavior: 'smooth' });
                        } else {
                          navigate(`/shop?q=${encodeURIComponent(kw)}`);
                        }
                      }}
                    >
                      {kw}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <Link to="/shop/checkout" className="sh-cart-trigger" title="Giỏ hàng & Thanh toán">
              <ShoppingCart size={26} />
              {totalCount > 0 && <span className="sh-cart-count">{totalCount}</span>}
            </Link>
          </div>
        </div>
      </header>

      <main className="tl-shop-main">{children}</main>

      <footer className="tl-shop-footer">
        <div className="tl-shop-container tl-footer-grid">
          <div>
            <div className="tl-footer-brand">
              <img src="/logo.png" alt="Logo DMS-NPP TradeLedger" className="tl-footer-logo-img" />
              <strong>DMS-NPP TradeLedger Shop</strong>
            </div>
            <p className="tl-footer-desc">
              Cổng đặt hàng trực tuyến chuẩn doanh nghiệp phân phối — quản lý tồn kho lô FEFO, định
              vị giao nhận GPS chính xác, thanh toán COD &amp; VietQR 24/7 tự động đối soát.
            </p>
          </div>
          <div>
            <h4>Chăm sóc khách hàng</h4>
            <ul>
              <li>Đăng ký Điểm bán B2B hưởng chiết khấu sỉ -12%</li>
              <li>Admin xác minh thông tin, địa chỉ &amp; tọa độ GPS</li>
              <li>Hỗ trợ thanh toán VietQR tự động &amp; COD khi nhận hàng</li>
            </ul>
          </div>
          <div>
            <h4>Liên kết nhanh</h4>
            <ul>
              <li>
                <Link to="/shop">Trang chủ Cửa hàng</Link>
              </li>
              <li>
                <Link to="/shop/auth?tab=register">Đăng ký mở tài khoản</Link>
              </li>
              <li>
                <Link to="/shop/account">Theo dõi hồ sơ &amp; Đơn hàng</Link>
              </li>
              <li>
                <Link to="/login">Đăng nhập ERP Nội bộ</Link>
              </li>
            </ul>
          </div>
        </div>
        <div className="tl-footer-bottom">
          <div className="tl-shop-container">
            <span>© {new Date().getFullYear()} DMS-NPP TradeLedger. All rights reserved.</span>
          </div>
        </div>
      </footer>

      {lookupOpen && (
        <div className="tl-modal-overlay" onClick={() => setLookupOpen(false)}>
          <div className="tl-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="tl-modal-head">
              <h3>Tra cứu nhanh đơn hàng</h3>
              <button type="button" className="tl-icon-btn" onClick={() => setLookupOpen(false)}>
                <X size={16} />
              </button>
            </div>
            <form className="tl-lookup-form" onSubmit={handleLookupSubmit}>
              <input
                type="text"
                placeholder="Nhập mã đơn hàng (VD: R-20261203-12345)"
                value={lookupCode}
                onChange={(e) => setLookupCode(e.target.value)}
                required
              />
              <button type="submit" className="tl-btn-primary" disabled={lookupLoading}>
                {lookupLoading ? 'Đang tìm...' : 'Tra cứu'}
              </button>
            </form>
            {lookupError && <div className="tl-alert error">{lookupError}</div>}
            {lookupResult && (
              <div className="tl-lookup-result">
                <div className="tl-lookup-row">
                  <span>Mã đơn:</span>
                  <strong>{lookupResult.orderCode}</strong>
                </div>
                <div className="tl-lookup-row">
                  <span>Trạng thái đơn:</span>
                  <strong>{lookupResult.status}</strong>
                </div>
                <div className="tl-lookup-row">
                  <span>Thanh toán:</span>
                  <strong>
                    {lookupResult.paymentMethod === 'VIETQR' ? 'VietQR' : 'COD'} •{' '}
                    {lookupResult.paymentStatus === 'PAID' ? 'Đã thanh toán' : 'Chưa thanh toán'}
                  </strong>
                </div>
                <div className="tl-lookup-row">
                  <span>Tổng tiền:</span>
                  <strong className="tl-price-blue">{formatCurrency(lookupResult.totalAmount)}</strong>
                </div>
                <div className="tl-lookup-actions">
                  <button
                    type="button"
                    className="tl-btn-primary"
                    onClick={() => {
                      setLookupOpen(false);
                      navigate(`/shop/payment/${encodeURIComponent(lookupResult.orderCode)}`);
                    }}
                  >
                    Xem chi tiết &amp; Thanh toán
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
