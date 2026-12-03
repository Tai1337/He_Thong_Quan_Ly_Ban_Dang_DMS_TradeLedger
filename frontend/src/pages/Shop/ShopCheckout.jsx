import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  Banknote,
  Gift,
  Lock,
  MapPin,
  Minus,
  Package,
  Plus,
  QrCode,
  ShoppingCart,
  Trash2,
} from 'lucide-react';
import ShopShell from './components/ShopShell';
import LocationPickerMap from '../../components/Map/LocationPickerMap';
import { useShopAuth } from '../../hooks/useShopAuth';
import { useShopCart } from '../../hooks/useShopCart';
import { useNotification } from '../../components/Common/NotificationContext';
import { evaluateShopCart, placeShopOrder } from '../../services/api';
import { getCloudinaryImageUrl } from '../../utils/cloudinary';
import './ShopCheckout.css';

const formatCurrency = (val) => `${new Intl.NumberFormat('vi-VN').format(Math.round(val || 0))} đ`;

export default function ShopCheckout() {
  const navigate = useNavigate();
  const { notify } = useNotification();
  const { customer, isAuthenticated, isApproved, isStore } = useShopAuth();
  const { items, updateQty, removeItem, clearCart, getSubtotal } = useShopCart();

  const [shippingAddress, setShippingAddress] = useState(
    () => customer?.retailerAddress || customer?.address || '',
  );
  const [coords, setCoords] = useState(() => ({
    latitude: customer?.retailerLatitude ?? customer?.latitude ?? '',
    longitude: customer?.retailerLongitude ?? customer?.longitude ?? '',
  }));
  const [notes, setNotes] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('VIETQR'); // 'VIETQR' | 'COD'

  const [promoEval, setPromoEval] = useState(null);
  const [placing, setPlacing] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (!shippingAddress && (customer?.retailerAddress || customer?.address)) {
      Promise.resolve().then(() => {
        setShippingAddress(customer.retailerAddress || customer.address || '');
        setCoords({
          latitude: customer.retailerLatitude ?? customer.latitude ?? '',
          longitude: customer.retailerLongitude ?? customer.longitude ?? '',
        });
      });
    }
  }, [customer, shippingAddress]);

  useEffect(() => {
    if (items.length === 0) {
      Promise.resolve().then(() => setPromoEval(null));
      return undefined;
    }
    let active = true;
    evaluateShopCart({
      distributorId: customer?.distributor?.id || undefined,
      accountType: isStore ? 'STORE' : 'CONSUMER',
      items: items.map((it) => ({ productId: it.id, quantity: it.quantity })),
    })
      .then((res) => {
        if (active) setPromoEval(res.data);
      })
      .catch(() => {
        if (active) setPromoEval(null);
      });
    return () => {
      active = false;
    };
  }, [items, customer?.distributor?.id, isStore]);

  const subtotal = promoEval?.subtotal ?? getSubtotal(isStore);
  const totalDiscount = promoEval?.totalDiscount ?? 0;
  const finalTotal = promoEval?.finalTotal ?? Math.max(0, subtotal - totalDiscount);

  const handlePlaceOrder = async (e) => {
    e.preventDefault();
    setErrorMsg('');

    if (!isAuthenticated) {
      navigate('/shop/auth');
      return;
    }
    if (!isApproved) {
      setErrorMsg('Tài khoản của bạn chưa được Admin duyệt xác minh thông tin, địa chỉ và tọa độ GPS.');
      return;
    }
    if (items.length === 0) {
      setErrorMsg('Giỏ hàng của bạn đang trống.');
      return;
    }
    if (!shippingAddress.trim()) {
      setErrorMsg('Vui lòng nhập địa chỉ giao hàng.');
      return;
    }

    setPlacing(true);
    try {
      const res = await placeShopOrder({
        items: items.map((it) => ({ productId: it.id, quantity: it.quantity })),
        shippingAddress: shippingAddress.trim(),
        shippingLatitude: coords.latitude !== '' ? Number(coords.latitude) : undefined,
        shippingLongitude: coords.longitude !== '' ? Number(coords.longitude) : undefined,
        notes: notes.trim(),
        paymentMethod,
      });

      clearCart();
      notify.success(`Đặt đơn ${res.order.orderCode} thành công!`);
      navigate(`/shop/payment/${encodeURIComponent(res.order.orderCode)}`);
    } catch (err) {
      setErrorMsg(err.message || 'Không thể tạo đơn hàng');
    } finally {
      setPlacing(false);
    }
  };

  return (
    <ShopShell>
      <div className="tl-shop-container shop-checkout-page">
        <div className="checkout-page-head">
          <h1>Giỏ hàng &amp; Thanh toán</h1>
          <Link to="/shop" className="tl-btn-outline">
            Tiếp tục chọn hàng
          </Link>
        </div>

        {items.length === 0 ? (
          <div className="checkout-empty-card">
            <ShoppingCart size={42} color="#94a3b8" />
            <h2>Giỏ hàng đang trống</h2>
            <p>Hãy chọn sản phẩm từ danh mục để tiến hành đặt hàng trực tuyến.</p>
            <Link to="/shop" className="tl-btn-primary">
              Xem danh mục sản phẩm
            </Link>
          </div>
        ) : (
          <form className="checkout-layout-grid" onSubmit={handlePlaceOrder}>
            <div className="checkout-left-col">
              {/* Gate check banner */}
              {!isAuthenticated ? (
                <div className="checkout-gate-banner warn">
                  <Lock size={18} />
                  <div>
                    <strong>Vui lòng đăng nhập hoặc đăng ký tài khoản để đặt hàng</strong>
                    <p>Khách hàng mới cần hoàn tất hồ sơ địa chỉ &amp; tọa độ GPS để Admin phê duyệt.</p>
                  </div>
                  <Link to="/shop/auth" className="tl-btn-primary">
                    Đăng nhập / Đăng ký
                  </Link>
                </div>
              ) : !isApproved ? (
                <div className="checkout-gate-banner danger">
                  <AlertTriangle size={18} />
                  <div>
                    <strong>Tài khoản chưa được Admin phê duyệt</strong>
                    <p>
                      {customer.approvalStatus === 'REJECTED'
                        ? `Hồ sơ bị từ chối: ${customer.rejectionReason || 'Cần bổ sung thông tin'}`
                        : 'Admin đang xác minh thông tin đăng ký, địa chỉ và tọa độ GPS của bạn.'}
                    </p>
                  </div>
                  <Link to="/shop/account" className="tl-btn-outline">
                    Xem hồ sơ
                  </Link>
                </div>
              ) : null}

              {/* Cart Items */}
              <section className="checkout-card">
                <div className="checkout-card-title">
                  <Package size={17} />
                  <h3>Sản phẩm trong giỏ ({items.length} mặt hàng)</h3>
                </div>
                <div className="checkout-items-list">
                  {items.map((item) => {
                    const unitPrice = isStore
                      ? Number(item.wholesalePrice || item.activePrice || 0)
                      : Number(item.basePrice || item.activePrice || 0);
                    const thumb = getCloudinaryImageUrl(item.imageUrl || item.retailImageUrl, {
                      width: 140,
                      height: 110,
                      crop: 'fill',
                    });
                    return (
                      <div key={item.id} className="checkout-item-row">
                        <div className="c-item-thumb">
                          {thumb ? <img src={thumb} alt={item.name} /> : <Package size={20} />}
                        </div>
                        <div className="c-item-info">
                          <Link to={`/shop/product/${item.id}`} className="c-item-name">
                            {item.name}
                          </Link>
                          <small>
                            {item.sku} • {formatCurrency(unitPrice)} / {item.unit || 'THÙNG'}
                          </small>
                        </div>
                        <div className="c-item-qty">
                          <button
                            type="button"
                            onClick={() => updateQty(item.id, item.quantity - 1)}
                          >
                            <Minus size={13} />
                          </button>
                          <span>{item.quantity}</span>
                          <button
                            type="button"
                            onClick={() => updateQty(item.id, item.quantity + 1)}
                          >
                            <Plus size={13} />
                          </button>
                        </div>
                        <strong className="c-item-total">
                          {formatCurrency(unitPrice * item.quantity)}
                        </strong>
                        <button
                          type="button"
                          className="c-item-remove"
                          onClick={() => removeItem(item.id)}
                          aria-label="Xóa sản phẩm"
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    );
                  })}
                </div>

                {promoEval?.freeItems?.length > 0 && (
                  <div className="checkout-gifts-box">
                    <div className="gifts-head">
                      <Gift size={15} />
                      <strong>Quà tặng khuyến mãi đi kèm:</strong>
                    </div>
                    {promoEval.freeItems.map((g, idx) => (
                      <div key={idx} className="gift-row">
                        <span>
                          + Tặng {g.quantity} {g.productName || `SP #${g.productId}`}
                        </span>
                        <span className="gift-free-tag">0 đ</span>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {/* Delivery Address + Verified Coordinates */}
              <section className="checkout-card">
                <div className="checkout-card-title">
                  <MapPin size={17} />
                  <h3>Địa chỉ &amp; Tọa độ giao hàng</h3>
                </div>
                <div className="checkout-form-fields">
                  <div className="c-field">
                    <label>Địa chỉ nhận hàng *</label>
                    <input
                      type="text"
                      value={shippingAddress}
                      onChange={(e) => setShippingAddress(e.target.value)}
                      placeholder="Số nhà, đường, phường/xã, quận/huyện, tỉnh/thành"
                      required
                    />
                  </div>
                  <div className="c-field">
                    <label>Ghi chú giao hàng cho tài xế / kho</label>
                    <textarea
                      rows="2"
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="VD: Gọi trước 15 phút khi đến, giao giờ hành chính..."
                    />
                  </div>
                  {coords.latitude !== '' && coords.longitude !== '' && (
                    <LocationPickerMap
                      latitude={coords.latitude}
                      longitude={coords.longitude}
                      height="210px"
                      readOnly
                    />
                  )}
                </div>
              </section>

              {/* Payment Methods: COD & VietQR Dynamic */}
              <section className="checkout-card">
                <div className="checkout-card-title">
                  <QrCode size={17} />
                  <h3>Phương thức thanh toán</h3>
                </div>

                <div className="payment-methods-grid">
                  <button
                    type="button"
                    className={`pay-choice-card ${paymentMethod === 'VIETQR' ? 'selected' : ''}`}
                    onClick={() => setPaymentMethod('VIETQR')}
                  >
                    <div className="pay-choice-icon blue">
                      <QrCode size={22} />
                    </div>
                    <div>
                      <strong>Chuyển khoản VietQR 24/7 (Khuyên dùng)</strong>
                      <p>
                        Tự động sinh mã QR theo tài khoản NPP với đúng số tiền &amp; mã đơn. Xác nhận
                        tự động qua Webhook (PayOS/SePay), COD = 0 đ khi tài xế giao hàng.
                      </p>
                    </div>
                  </button>

                  <button
                    type="button"
                    className={`pay-choice-card ${paymentMethod === 'COD' ? 'selected' : ''}`}
                    onClick={() => setPaymentMethod('COD')}
                  >
                    <div className="pay-choice-icon slate">
                      <Banknote size={22} />
                    </div>
                    <div>
                      <strong>Thanh toán khi nhận hàng (COD)</strong>
                      <p>
                        Kiểm đếm hàng hóa cùng tài xế khi giao tới điểm bán rồi thanh toán tiền mặt
                        theo số lượng thực nhận.
                      </p>
                    </div>
                  </button>
                </div>
              </section>
            </div>

            {/* Right Summary Column */}
            <aside className="checkout-right-col">
              <div className="checkout-summary-card">
                <h3>Tóm tắt đơn hàng</h3>
                {customer && (
                  <div className="summary-customer-box">
                    <strong>{customer.storeName || customer.fullName}</strong>
                    <span>
                      {customer.phone} • {isStore ? 'Điểm bán B2B (Giá Sỉ)' : 'Khách lẻ B2C'}
                    </span>
                    {customer.distributor?.name && (
                      <span className="summary-dist">NPP: {customer.distributor.name}</span>
                    )}
                  </div>
                )}

                <div className="summary-lines">
                  <div className="summary-line">
                    <span>Tạm tính tiền hàng</span>
                    <strong>{formatCurrency(subtotal)}</strong>
                  </div>
                  {totalDiscount > 0 && (
                    <div className="summary-line discount">
                      <span>Khuyến mãi áp dụng</span>
                      <strong>-{formatCurrency(totalDiscount)}</strong>
                    </div>
                  )}
                  {promoEval?.appliedPromotions?.map((p, idx) => (
                    <div key={idx} className="summary-promo-note">
                      • {p.message || p.name}
                    </div>
                  ))}
                  <div className="summary-line">
                    <span>Phương thức thanh toán</span>
                    <strong>{paymentMethod === 'VIETQR' ? 'VietQR 24/7' : 'Tiền mặt COD'}</strong>
                  </div>
                  <div className="summary-total-line">
                    <span>Tổng thanh toán</span>
                    <strong>{formatCurrency(finalTotal)}</strong>
                  </div>
                </div>

                {errorMsg && <div className="checkout-error-box">{errorMsg}</div>}

                <button
                  type="submit"
                  className="checkout-submit-btn"
                  disabled={placing || !isAuthenticated || !isApproved}
                >
                  <span>
                    {placing
                      ? 'Đang khởi tạo đơn hàng...'
                      : paymentMethod === 'VIETQR'
                        ? 'Đặt hàng & Tạo mã VietQR'
                        : 'Xác nhận đặt hàng COD'}
                  </span>
                  <ArrowRight size={16} />
                </button>
              </div>
            </aside>
          </form>
        )}
      </div>
    </ShopShell>
  );
}
