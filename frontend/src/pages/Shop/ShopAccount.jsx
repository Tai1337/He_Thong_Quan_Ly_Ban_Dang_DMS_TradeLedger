import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Clock,
  Edit3,
  Loader2,
  MapPin,
  Package,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Store,
  Truck,
  Upload,
  User,
} from 'lucide-react';
import ShopShell from './components/ShopShell';
import LocationPickerMap from '../../components/Map/LocationPickerMap';
import { useShopAuth } from '../../hooks/useShopAuth';
import { useNotification } from '../../components/Common/NotificationContext';
import { STORE_CATEGORIES, VIETNAM_LOCATIONS } from '../../data/vietnamLocations';
import { getShopMyOrders, resubmitShopRegistration } from '../../services/api';
import { getCloudinaryImageUrl, uploadImageToCloudinary } from '../../utils/cloudinary';
import './ShopAccount.css';

const formatCurrency = (val) => `${new Intl.NumberFormat('vi-VN').format(Math.round(val || 0))} đ`;

const ORDER_STATUS_LABEL = {
  PENDING: 'Chờ NPP duyệt',
  SUBMITTED: 'Đã tiếp nhận',
  ALLOCATED: 'Đã giữ tồn FEFO',
  SHIPPED: 'Đang giao hàng',
  DELIVERED: 'Đã giao hàng',
  DELIVERY_FAILED: 'Giao thất bại',
  INVOICED: 'Đã xuất hóa đơn',
  PAID: 'Hoàn tất',
  CANCELLED: 'Đã hủy',
};

export default function ShopAccount() {
  const navigate = useNavigate();
  const { notify } = useNotification();
  const { customer, isAuthenticated, isStore, refreshing, syncProfile } = useShopAuth();

  const [orders, setOrders] = useState([]);
  const [ordersLoading, setOrdersLoading] = useState(false);

  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [editForm, setEditForm] = useState(null);

  const loadOrders = useCallback(async () => {
    if (!isAuthenticated) return;
    setOrdersLoading(true);
    try {
      const res = await getShopMyOrders();
      setOrders(res?.data || []);
    } catch {
      setOrders([]);
    } finally {
      setOrdersLoading(false);
    }
  }, [isAuthenticated]);

  useEffect(() => {
    if (isAuthenticated) {
      Promise.resolve().then(() => loadOrders());
    }
  }, [isAuthenticated, loadOrders]);

  const startResubmitEdit = () => {
    if (!customer) return;
    setEditForm({
      fullName: customer.fullName || '',
      email: customer.email || '',
      idCardNumber: customer.idCardNumber || '',
      storeName: customer.storeName || '',
      storeCategory: customer.storeCategory || 'TAP_HOA',
      taxCode: customer.taxCode || '',
      contactPhone: customer.contactPhone || '',
      province: customer.province || 'TP. Hồ Chí Minh',
      district: customer.district || 'Quận 1',
      ward: customer.ward || '',
      streetAddress: customer.streetAddress || '',
      latitude: customer.latitude ?? '',
      longitude: customer.longitude ?? '',
      storePhotoUrl: customer.storePhotoUrl || '',
      registrationNotes: customer.registrationNotes || '',
    });
    setEditing(true);
  };

  const selectedProvince = useMemo(
    () =>
      VIETNAM_LOCATIONS.find((p) => p.name === editForm?.province) || VIETNAM_LOCATIONS[0],
    [editForm?.province],
  );
  const selectedDistrict = useMemo(
    () =>
      selectedProvince?.districts.find((d) => d.name === editForm?.district) ||
      selectedProvince?.districts[0],
    [selectedProvince, editForm?.district],
  );

  const handleUploadPhoto = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingPhoto(true);
    try {
      const res = await uploadImageToCloudinary(file, {
        mode: 'registration',
        folder: 'registrations',
      });
      setEditForm((prev) => ({ ...prev, storePhotoUrl: res.secureUrl || res.url }));
      notify.success('Đã tải ảnh mới lên Cloudinary');
    } catch (err) {
      notify.error(err.message || 'Tải ảnh thất bại');
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleResubmitSubmit = async (e) => {
    e.preventDefault();
    if (!editForm) return;
    setSaving(true);
    try {
      await resubmitShopRegistration({
        ...editForm,
        latitude: Number(editForm.latitude),
        longitude: Number(editForm.longitude),
      });
      await syncProfile();
      setEditing(false);
      notify.success('Đã gửi lại hồ sơ cho Admin kiểm duyệt!');
    } catch (err) {
      notify.error(err.message || 'Gửi lại hồ sơ thất bại');
    } finally {
      setSaving(false);
    }
  };

  if (!isAuthenticated || !customer) {
    return (
      <ShopShell>
        <div className="tl-shop-container shop-account-page">
          <div className="account-guest-card">
            <h2>Bạn chưa đăng nhập tài khoản khách hàng</h2>
            <p>Đăng nhập để xem trạng thái kiểm duyệt hồ sơ và theo dõi đơn hàng.</p>
            <div className="guest-actions">
              <Link to="/shop/auth" className="tl-btn-primary">
                Đăng nhập
              </Link>
              <Link to="/shop/auth?tab=register" className="tl-btn-outline">
                Đăng ký tài khoản mới
              </Link>
            </div>
          </div>
        </div>
      </ShopShell>
    );
  }

  return (
    <ShopShell>
      <div className="tl-shop-container shop-account-page">
        <div className="account-head-row">
          <div>
            <h1>Trung tâm Khách hàng</h1>
            <p>Theo dõi trạng thái xác minh hồ sơ, địa chỉ GPS và lịch sử đặt hàng trực tuyến.</p>
          </div>
          <button
            type="button"
            className="tl-btn-outline"
            onClick={() => {
              syncProfile();
              loadOrders();
            }}
            disabled={refreshing}
          >
            <RefreshCw size={14} className={refreshing ? 'loc-spin' : ''} />
            <span>Làm mới trạng thái</span>
          </button>
        </div>

        {/* Verification Status Banner */}
        {customer.approvalStatus === 'PENDING_APPROVAL' && (
          <div className="acc-status-banner pending">
            <Clock size={22} />
            <div className="acc-status-text">
              <strong>Hồ sơ đang chờ Admin xác minh thông tin, địa chỉ và tọa độ GPS</strong>
              <p>
                Thông tin đăng ký của bạn đã được gửi tới bộ phận quản trị DMS. Ngay khi Admin xác
                nhận địa chỉ &amp; tọa độ giao hàng và gán Nhà Phân Phối phụ trách, bạn sẽ đặt được
                đơn hàng ngay lập tức.
              </p>
            </div>
            <button type="button" className="tl-btn-outline" onClick={startResubmitEdit}>
              <Edit3 size={14} />
              <span>Bổ sung hồ sơ</span>
            </button>
          </div>
        )}

        {customer.approvalStatus === 'REJECTED' && (
          <div className="acc-status-banner rejected">
            <AlertTriangle size={22} />
            <div className="acc-status-text">
              <strong>Hồ sơ đăng ký cần chỉnh sửa (Admin từ chối)</strong>
              <p>
                Lý do từ Admin: <strong>{customer.rejectionReason || 'Chưa đạt yêu cầu xác minh'}</strong>
              </p>
            </div>
            <button type="button" className="tl-btn-primary" onClick={startResubmitEdit}>
              <Edit3 size={14} />
              <span>Chỉnh sửa &amp; Gửi duyệt lại</span>
            </button>
          </div>
        )}

        {customer.approvalStatus === 'APPROVED' && (
          <div className="acc-status-banner approved">
            <ShieldCheck size={22} />
            <div className="acc-status-text">
              <strong>Hồ sơ đã được Admin xác minh thông tin, địa chỉ &amp; tọa độ GPS</strong>
              <p>
                Mã điểm bán: <strong>{customer.retailerCode || 'Đã kích hoạt'}</strong> • Nhà Phân
                Phối phụ trách: <strong>{customer.distributor?.name || 'DMS-NPP'}</strong>
                {customer.approvedAt
                  ? ` • Duyệt lúc ${new Date(customer.approvedAt).toLocaleString('vi-VN')}`
                  : ''}
              </p>
            </div>
            <Link to="/shop" className="tl-btn-primary">
              Đặt hàng ngay
            </Link>
          </div>
        )}

        {/* Resubmit Modal / Form */}
        {editing && editForm && (
          <form className="acc-resubmit-card" onSubmit={handleResubmitSubmit}>
            <div className="resubmit-head">
              <h3>Cập nhật hồ sơ &amp; tọa độ gửi Admin duyệt lại</h3>
              <button type="button" className="tl-btn-outline" onClick={() => setEditing(false)}>
                Hủy
              </button>
            </div>

            <div className="resubmit-grid-2">
              <div className="r-field">
                <label>Họ và tên *</label>
                <input
                  type="text"
                  value={editForm.fullName}
                  onChange={(e) => setEditForm((p) => ({ ...p, fullName: e.target.value }))}
                  required
                />
              </div>
              <div className="r-field">
                <label>Số CCCD / CMND</label>
                <input
                  type="text"
                  value={editForm.idCardNumber}
                  onChange={(e) => setEditForm((p) => ({ ...p, idCardNumber: e.target.value }))}
                />
              </div>
              {isStore && (
                <>
                  <div className="r-field">
                    <label>Tên Cửa hàng *</label>
                    <input
                      type="text"
                      value={editForm.storeName}
                      onChange={(e) => setEditForm((p) => ({ ...p, storeName: e.target.value }))}
                      required
                    />
                  </div>
                  <div className="r-field">
                    <label>Loại hình điểm bán</label>
                    <select
                      value={editForm.storeCategory}
                      onChange={(e) => setEditForm((p) => ({ ...p, storeCategory: e.target.value }))}
                    >
                      {STORE_CATEGORIES.map((c) => (
                        <option key={c.value} value={c.value}>
                          {c.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </>
              )}
            </div>

            <div className="resubmit-grid-3">
              <div className="r-field">
                <label>Tỉnh / Thành phố *</label>
                <select
                  value={editForm.province}
                  onChange={(e) => {
                    const pObj = VIETNAM_LOCATIONS.find((p) => p.name === e.target.value);
                    const dObj = pObj?.districts?.[0];
                    setEditForm((prev) => ({
                      ...prev,
                      province: e.target.value,
                      district: dObj?.name || '',
                      ward: dObj?.wards?.[0] || '',
                    }));
                  }}
                >
                  {VIETNAM_LOCATIONS.map((p) => (
                    <option key={p.name} value={p.name}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="r-field">
                <label>Quận / Huyện *</label>
                <select
                  value={editForm.district}
                  onChange={(e) => {
                    const dObj = selectedProvince?.districts.find((d) => d.name === e.target.value);
                    setEditForm((prev) => ({
                      ...prev,
                      district: e.target.value,
                      ward: dObj?.wards?.[0] || '',
                    }));
                  }}
                >
                  {(selectedProvince?.districts || []).map((d) => (
                    <option key={d.name} value={d.name}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="r-field">
                <label>Phường / Xã *</label>
                <input
                  type="text"
                  value={editForm.ward}
                  onChange={(e) => setEditForm((p) => ({ ...p, ward: e.target.value }))}
                  required
                />
              </div>
            </div>

            <div className="r-field">
              <label>Số nhà, tên đường *</label>
              <input
                type="text"
                value={editForm.streetAddress}
                onChange={(e) => setEditForm((p) => ({ ...p, streetAddress: e.target.value }))}
                required
              />
            </div>

            <div className="r-field">
              <label>Ảnh mặt tiền cửa hàng (Cloudinary)</label>
              <div className="resubmit-upload-row">
                <label className="tl-btn-outline">
                  {uploadingPhoto ? <Loader2 size={14} className="loc-spin" /> : <Upload size={14} />}
                  <span>{uploadingPhoto ? 'Đang tải...' : 'Tải ảnh mới'}</span>
                  <input type="file" accept="image/*" onChange={handleUploadPhoto} hidden />
                </label>
                <input
                  type="url"
                  value={editForm.storePhotoUrl}
                  onChange={(e) => setEditForm((p) => ({ ...p, storePhotoUrl: e.target.value }))}
                  placeholder="URL ảnh Cloudinary..."
                />
              </div>
            </div>

            <LocationPickerMap
              latitude={editForm.latitude}
              longitude={editForm.longitude}
              searchQuery={[editForm.streetAddress, editForm.ward, editForm.district, editForm.province]
                .filter(Boolean)
                .join(', ')}
              defaultCenter={selectedDistrict?.center || selectedProvince?.center}
              height="280px"
              onChange={({ latitude, longitude }) =>
                setEditForm((prev) => ({ ...prev, latitude, longitude }))
              }
            />

            <div className="resubmit-footer">
              <button type="submit" className="tl-btn-primary" disabled={saving}>
                {saving ? 'Đang gửi...' : 'Lưu & Gửi Admin duyệt lại'}
              </button>
            </div>
          </form>
        )}

        <div className="account-main-grid">
          {/* Profile Card */}
          <aside className="account-profile-card">
            <div className="profile-top">
              <div className="profile-avatar">
                {isStore ? <Store size={22} /> : <User size={22} />}
              </div>
              <div>
                <h3>{customer.storeName || customer.fullName}</h3>
                <span className="profile-type-pill">
                  {isStore ? 'Điểm bán B2B • Giá sỉ -12%' : 'Khách cá nhân B2C'}
                </span>
              </div>
            </div>

            <div className="profile-info-list">
              <div>
                <span>Người đại diện:</span>
                <strong>{customer.fullName}</strong>
              </div>
              <div>
                <span>Số điện thoại:</span>
                <strong>{customer.phone}</strong>
              </div>
              {customer.email && (
                <div>
                  <span>Email:</span>
                  <strong>{customer.email}</strong>
                </div>
              )}
              {customer.idCardNumber && (
                <div>
                  <span>CCCD/CMND:</span>
                  <strong>{customer.idCardNumber}</strong>
                </div>
              )}
              {customer.taxCode && (
                <div>
                  <span>MST/GPKD:</span>
                  <strong>{customer.taxCode}</strong>
                </div>
              )}
              <div>
                <span>
                  <Building2 size={13} /> NPP phụ trách:
                </span>
                <strong>{customer.distributor?.name || 'Chờ Admin phân bổ'}</strong>
              </div>
              <div>
                <span>
                  <MapPin size={13} /> Địa chỉ:
                </span>
                <strong>{customer.address || 'Chưa cập nhật'}</strong>
              </div>
              <div className="verify-badges-row">
                <span className={`v-badge ${customer.addressVerified ? 'ok' : ''}`}>
                  <CheckCircle2 size={13} />
                  {customer.addressVerified ? 'Địa chỉ đã xác nhận' : 'Địa chỉ chưa xác nhận'}
                </span>
                <span className={`v-badge ${customer.coordinatesVerified ? 'ok' : ''}`}>
                  <MapPin size={13} />
                  {customer.coordinatesVerified ? 'Tọa độ GPS đã xác nhận' : 'Tọa độ chờ xác nhận'}
                </span>
              </div>
            </div>

            {customer.storePhotoUrl && (
              <div className="profile-store-photo">
                <img
                  src={getCloudinaryImageUrl(customer.storePhotoUrl, { width: 480, height: 240, crop: 'fill' })}
                  alt="Ảnh điểm bán"
                />
              </div>
            )}

            {customer.latitude !== null && customer.longitude !== null && (
              <div className="profile-mini-map">
                <LocationPickerMap
                  latitude={customer.latitude}
                  longitude={customer.longitude}
                  height="190px"
                  readOnly
                />
              </div>
            )}
          </aside>

          {/* Orders History */}
          <section className="account-orders-card">
            <div className="orders-card-head">
              <h2>
                <Package size={18} /> Lịch sử đơn hàng của tôi ({orders.length})
              </h2>
            </div>

            {ordersLoading ? (
              <div className="orders-loading">Đang tải danh sách đơn hàng...</div>
            ) : orders.length === 0 ? (
              <div className="orders-empty">
                <Package size={36} color="#94a3b8" />
                <h3>Chưa có đơn hàng nào</h3>
                <p>
                  {customer.approvalStatus === 'APPROVED'
                    ? 'Hãy chọn sản phẩm từ danh mục để tạo đơn đặt hàng đầu tiên.'
                    : 'Bạn có thể đặt hàng ngay sau khi Admin phê duyệt hồ sơ.'}
                </p>
              </div>
            ) : (
              <div className="orders-list">
                {orders.map((order) => (
                  <div key={order.id} className="order-card-item">
                    <div className="order-card-top">
                      <div>
                        <strong className="order-code">{order.orderCode}</strong>
                        <span className="order-date">
                          {new Date(order.createdAt).toLocaleString('vi-VN')}
                        </span>
                      </div>
                      <div className="order-badges">
                        <span className={`o-badge status-${order.status.toLowerCase()}`}>
                          {ORDER_STATUS_LABEL[order.status] || order.status}
                        </span>
                        <span
                          className={`o-badge pay-${
                            order.paymentStatus === 'PAID' ? 'paid' : 'unpaid'
                          }`}
                        >
                          {order.paymentMethod === 'VIETQR' ? 'VietQR' : 'COD'} •{' '}
                          {order.paymentStatus === 'PAID' ? 'Đã thanh toán' : 'Chưa thanh toán'}
                        </span>
                      </div>
                    </div>

                    <div className="order-items-mini">
                      {(order.items || []).map((it) => (
                        <div key={it.id} className="order-mini-row">
                          <span>
                            {it.isPromotion ? '[Quà KM] ' : ''}
                            {it.productName} × {it.quantity} {it.unit}
                          </span>
                          <strong>{formatCurrency(it.lineTotal)}</strong>
                        </div>
                      ))}
                    </div>

                    <div className="order-card-foot">
                      <div className="order-foot-meta">
                        {order.deliveryTrip?.tripCode && (
                          <span className="trip-pill">
                            <Truck size={13} /> Chuyến: {order.deliveryTrip.tripCode}
                          </span>
                        )}
                      </div>
                      <div className="order-foot-right">
                        <span className="order-total-val">
                          Tổng: <strong>{formatCurrency(order.totalAmount)}</strong>
                        </span>
                        <button
                          type="button"
                          className="tl-btn-outline"
                          onClick={() =>
                            navigate(`/shop/payment/${encodeURIComponent(order.orderCode)}`)
                          }
                        >
                          <QrCode size={14} />
                          <span>
                            {order.paymentMethod === 'VIETQR' && order.paymentStatus !== 'PAID'
                              ? 'Thanh toán VietQR'
                              : 'Chi tiết thanh toán'}
                          </span>
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </ShopShell>
  );
}
