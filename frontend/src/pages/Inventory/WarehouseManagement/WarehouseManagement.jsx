import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Edit3,
  Gift,
  Grid,
  Lock,
  MapPin,
  Package,
  Plus,
  RefreshCw,
  ShieldAlert,
  X,
} from 'lucide-react';
import {
  createWmsWarehouse,
  getLogicalStockOverview,
  getWmsWarehouses,
  updateWmsWarehouse,
} from '../../../services/api';
import { useNotification } from '../../../components/Common/NotificationContext';
import { getCurrentUser } from '../../../utils/activeDistributor';
import { useEscapeKey } from '../../../hooks/useEscapeKey';
import DmsSectionPanel from '../../../components/DmsUi/DmsSectionPanel';
import LocationPickerMap from '../../../components/Map/LocationPickerMap';
import './WarehouseManagement.css';

const WMS_WRITE_ROLES = ['ADMIN', 'ACCOUNTANT', 'WAREHOUSE_KEEPER'];

const WAREHOUSE_TYPE_META = {
  SALES: { label: 'Kho Hàng Bán (Available)', short: 'Hàng bán', color: 'blue', icon: Package },
  PROMO_POSM: { label: 'Kho KM & POSM (Promo Stock)', short: 'KM / POSM', color: 'purple', icon: Gift },
  HOLDING: { label: 'Kho Lỗi & Cận Date (Quarantine)', short: 'Cách ly / Lỗi', color: 'red', icon: ShieldAlert },
  DELIVERY: { label: 'Kho Trung Chuyển (Delivery)', short: 'Trung chuyển', color: 'slate', icon: Building2 },
};

const formatMoney = (v) =>
  `${new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 0 }).format(Number(v) || 0)} đ`;
const formatNum = (v) => new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1 }).format(Number(v) || 0);

const EMPTY_FORM = {
  code: '',
  name: '',
  type: 'SALES',
  category: '',
  latitude: 10.80271,
  longitude: 106.66452,
  status: true,
  autoInitStandardZones: true,
};

export default function WarehouseManagement({ user }) {
  const { notify } = useNotification();
  const currentUser = user || getCurrentUser();
  const canManageWarehouse = WMS_WRITE_ROLES.includes(
    String(currentUser?.roleCode || '').toUpperCase(),
  );
  const [warehouses, setWarehouses] = useState([]);
  const [logical, setLogical] = useState(null);
  const [loading, setLoading] = useState(true);
  const [activeLogicalTab, setActiveLogicalTab] = useState('available'); // 'available' | 'promoPosm' | 'quarantine' | 'allocated'

  const [modalOpen, setModalOpen] = useState(false);
  const [editingWh, setEditingWh] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  const closeModal = useCallback(() => {
    setModalOpen(false);
  }, []);

  useEscapeKey(modalOpen, closeModal);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [whRes, logRes] = await Promise.all([
        getWmsWarehouses(),
        getLogicalStockOverview(),
      ]);
      setWarehouses(whRes?.data || []);
      setLogical(logRes || null);
    } catch (err) {
      notify.error(err.message || 'Không thể tải dữ liệu kho bãi');
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    Promise.resolve().then(() => loadAll());
  }, [loadAll]);

  const openCreateModal = () => {
    setEditingWh(null);
    setForm(EMPTY_FORM);
    setModalOpen(true);
  };

  const openEditModal = (wh) => {
    setEditingWh(wh);
    setForm({
      code: wh.code,
      name: wh.name,
      type: wh.type,
      category: wh.category || '',
      latitude: wh.latitude ?? 10.80271,
      longitude: wh.longitude ?? 106.66452,
      status: wh.status,
    });
    setModalOpen(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.code.trim() || !form.name.trim()) {
      notify.error('Vui lòng nhập đầy đủ Mã kho và Tên kho');
      return;
    }
    setSaving(true);
    try {
      if (editingWh) {
        await updateWmsWarehouse(editingWh.id, {
          name: form.name,
          type: form.type,
          category: form.category,
          latitude: form.latitude,
          longitude: form.longitude,
          status: form.status,
        });
        notify.success(`Đã cập nhật kho "${form.name}"`);
      } else {
        await createWmsWarehouse(form);
        notify.success(`Đã khởi tạo kho mới "${form.name}"`);
      }
      setModalOpen(false);
      await loadAll();
    } catch (err) {
      notify.error(err.message || 'Không thể lưu thông tin kho');
    } finally {
      setSaving(false);
    }
  };

  const activeItems = logical?.[activeLogicalTab]?.items || [];

  return (
    <div className="wm-page">
      <div className="dms-page-title-bar">
        <div>
          <h2>Quản Lý Kho Vật Lý & Phân Khu 4 Kho Logic</h2>
          <p className="dms-page-subtitle">
            Mô hình 1 kho vật lý duy nhất phân chia rạch ròi 4 phân khu logic: Hàng Bán (Available), KM & POSM (Promo), Cách Ly Lỗi/Cận Date (Quarantine) và Giữ Chỗ (Allocated).
          </p>
        </div>
        <div className="wm-header-actions">
          <Link to="/inventory/floor-map" className="dms-btn dms-btn-outline">
            <Grid size={15} />
            <span>Sơ đồ Vị trí Pallet (2D)</span>
          </Link>
          <button type="button" className="dms-btn dms-btn-outline" onClick={loadAll}>
            <RefreshCw size={14} />
            <span>Làm mới</span>
          </button>
          {canManageWarehouse && (
            <button type="button" className="dms-btn dms-btn-steel" onClick={openCreateModal}>
              <Plus size={15} />
              <span>Thêm Kho Mới</span>
            </button>
          )}
        </div>
      </div>

      {/* 4 LOGICAL WAREHOUSE CARDS */}
      <div className="wm-logical-grid">
        <button
          type="button"
          className={`wm-logical-card blue ${activeLogicalTab === 'available' ? 'active' : ''}`}
          onClick={() => setActiveLogicalTab('available')}
        >
          <div className="wm-lc-top">
            <div className="wm-lc-head-left">
              <span className="wm-lc-icon blue">
                <CheckCircle2 size={14} />
              </span>
              <span className="wm-lc-title">1. Kho Hàng Bán</span>
            </div>
            <span className="wm-lc-tag">Sẵn sàng bán</span>
          </div>
          <div className="wm-lc-value">{formatNum(logical?.available?.totalQty || 0)} ĐV</div>
          <div className="wm-lc-meta">
            {logical?.available?.totalLots || 0} lô • {formatMoney(logical?.available?.totalValue || 0)}
          </div>
        </button>

        <button
          type="button"
          className={`wm-logical-card purple ${activeLogicalTab === 'promoPosm' ? 'active' : ''}`}
          onClick={() => setActiveLogicalTab('promoPosm')}
        >
          <div className="wm-lc-top">
            <div className="wm-lc-head-left">
              <span className="wm-lc-icon purple">
                <Gift size={14} />
              </span>
              <span className="wm-lc-title">2. Kho KM & POSM</span>
            </div>
            <span className="wm-lc-tag">Không thu tiền</span>
          </div>
          <div className="wm-lc-value">{formatNum(logical?.promoPosm?.totalQty || 0)} ĐV</div>
          <div className="wm-lc-meta">
            {logical?.promoPosm?.totalLots || 0} lô • {formatMoney(logical?.promoPosm?.totalValue || 0)}
          </div>
        </button>

        <button
          type="button"
          className={`wm-logical-card red ${activeLogicalTab === 'quarantine' ? 'active' : ''}`}
          onClick={() => setActiveLogicalTab('quarantine')}
        >
          <div className="wm-lc-top">
            <div className="wm-lc-head-left">
              <span className="wm-lc-icon red">
                <ShieldAlert size={14} />
              </span>
              <span className="wm-lc-title">3. Kho Lỗi & Hết Hạn</span>
            </div>
            <span className="wm-lc-tag">Cách ly</span>
          </div>
          <div className="wm-lc-value">{formatNum(logical?.quarantine?.totalQty || 0)} ĐV</div>
          <div className="wm-lc-meta">
            {logical?.quarantine?.totalLots || 0} lô • {formatMoney(logical?.quarantine?.totalValue || 0)}
          </div>
        </button>

        <button
          type="button"
          className={`wm-logical-card amber ${activeLogicalTab === 'allocated' ? 'active' : ''}`}
          onClick={() => setActiveLogicalTab('allocated')}
        >
          <div className="wm-lc-top">
            <div className="wm-lc-head-left">
              <span className="wm-lc-icon amber">
                <Lock size={14} />
              </span>
              <span className="wm-lc-title">4. Kho Giữ Chỗ</span>
            </div>
            <span className="wm-lc-tag">Theo đơn SO</span>
          </div>
          <div className="wm-lc-value">{formatNum(logical?.allocated?.totalQty || 0)} ĐV</div>
          <div className="wm-lc-meta">
            {logical?.allocated?.totalAllocations || 0} dòng chờ xuất cửa kho
          </div>
        </button>
      </div>

      {/* LOGICAL STOCK DETAIL TABLE */}
      <DmsSectionPanel
        title={
          activeLogicalTab === 'available'
            ? 'Chi tiết Tồn Kho Hàng Bán (Available Stock)'
            : activeLogicalTab === 'promoPosm'
            ? 'Chi tiết Kho Hàng Khuyến Mãi & POSM (Promo Stock)'
            : activeLogicalTab === 'quarantine'
            ? 'Chi tiết Kho Hàng Lỗi & Hết Hạn Cách Ly (Damaged & Quarantine)'
            : 'Chi tiết Kho Giữ Chỗ Theo Đơn Hàng (Allocated Stock)'
        }
        count={activeItems.length}
        noPadding
      >
        <div className="dms-ledger-table-wrap" style={{ border: 'none' }}>
          {loading ? (
            <div className="wm-empty">Đang tải dữ liệu kho logic...</div>
          ) : activeItems.length === 0 ? (
            <div className="wm-empty">Không có tồn kho trong phân khu logic này.</div>
          ) : activeLogicalTab === 'allocated' ? (
            <table className="dms-ledger-table">
              <thead>
                <tr>
                  <th>Mã Đơn SO</th>
                  <th>Trạng thái đơn</th>
                  <th>Đại lý / Cửa hàng</th>
                  <th>NVBH / Nguồn</th>
                  <th>Chuyến xe</th>
                  <th>Sản phẩm (SKU)</th>
                  <th>Số lô & Vị trí</th>
                  <th className="text-right">SL Giữ chỗ</th>
                </tr>
              </thead>
              <tbody>
                {activeItems.map((it) => (
                  <tr key={it.allocationId}>
                    <td>
                      <Link to={`/sales/sales-orders/${it.salesOrderId}`} className="wm-link">
                        {it.orderCode}
                      </Link>
                    </td>
                    <td>{it.orderStatus}</td>
                    <td>
                      <strong>{it.retailerName}</strong>
                      <div className="wm-sub">{it.retailerCode}</div>
                    </td>
                    <td>{it.salesRepName}</td>
                    <td>{it.tripCode || <span className="wm-muted">Chưa xếp xe</span>}</td>
                    <td>
                      <strong>{it.sku}</strong> — {it.productName}
                    </td>
                    <td>
                      <code>{it.lotNumber}</code>
                      {it.locationCode ? ` • ${it.locationCode}` : ''}
                    </td>
                    <td className="text-right">
                      <strong>{formatNum(it.quantity)}</strong> {it.unit}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <table className="dms-ledger-table">
              <thead>
                <tr>
                  <th>Kho vật lý</th>
                  <th>Mã SKU</th>
                  <th>Sản phẩm</th>
                  <th>Số lô</th>
                  <th>Vị trí Pallet</th>
                  <th>Hạn sử dụng</th>
                  <th>Trạng thái</th>
                  <th className="text-right">Tồn (Chẵn + Lẻ)</th>
                  <th className="text-right">Giữ chỗ</th>
                  <th className="text-right">Khả dụng</th>
                </tr>
              </thead>
              <tbody>
                {activeItems.slice(0, 60).map((it) => (
                  <tr key={it.lotId}>
                    <td>
                      <strong>{it.warehouseCode}</strong>
                      <div className="wm-sub">{it.warehouseName}</div>
                    </td>
                    <td><code>{it.sku}</code></td>
                    <td>{it.productName}</td>
                    <td><code>{it.lotNumber}</code></td>
                    <td>{it.palletCode ? <span className="wm-pallet-tag">{it.palletCode}</span> : <span className="wm-muted">Chưa xếp</span>}</td>
                    <td>{it.expDate || '-'}</td>
                    <td>
                      <span className={`wm-lot-status ${String(it.status).toLowerCase()}`}>{it.status}</span>
                    </td>
                    <td className="text-right">
                      <strong>{it.qtyBig}</strong> {it.unit}
                      {it.qtySmall > 0 ? ` + ${it.qtySmall} ${it.retailUnit}` : ''}
                    </td>
                    <td className="text-right">{formatNum(it.quantityReserved)}</td>
                    <td className="text-right">
                      <strong>{formatNum(it.quantityAvailable)}</strong>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </DmsSectionPanel>

      {/* PHYSICAL WAREHOUSES LIST */}
      <DmsSectionPanel title="Danh sách Kho Vật Lý & Cấu Hình Mặt Bằng" count={warehouses.length} noPadding>
        <div className="dms-ledger-table-wrap" style={{ border: 'none' }}>
          <table className="dms-ledger-table">
            <thead>
              <tr>
                <th>Mã Kho</th>
                <th>Tên Kho</th>
                <th>Phân loại Kho Logic</th>
                <th>Sơ đồ Zone / Pallet</th>
                <th>Tọa độ GPS</th>
                <th className="text-right">Tồn Thực</th>
                <th className="text-right">Đang Giữ Chỗ</th>
                <th className="text-right">Giá trị tồn</th>
                <th>Trạng thái</th>
                <th className="text-center">Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {warehouses.map((wh) => {
                const meta = WAREHOUSE_TYPE_META[wh.type] || WAREHOUSE_TYPE_META.SALES;
                return (
                  <tr key={wh.id}>
                    <td><code>{wh.code}</code></td>
                    <td>
                      <strong>{wh.name}</strong>
                      {wh.distributor && <div className="wm-sub">{wh.distributor.name}</div>}
                    </td>
                    <td>
                      <span className={`wm-type-badge ${meta.color}`}>{meta.label}</span>
                    </td>
                    <td>
                      <strong>{wh.zonesCount}</strong> khu • <strong>{wh.palletSlotsCount}</strong> khối pallet
                      {wh.zones?.length > 0 && (
                        <div className="wm-sub">
                          {wh.zones.map((z) => z.code).join(' • ')}
                        </div>
                      )}
                    </td>
                    <td>
                      {wh.latitude && wh.longitude ? (
                        <span className="wm-gps-chip">
                          <MapPin size={12} /> {wh.latitude.toFixed(4)}, {wh.longitude.toFixed(4)}
                        </span>
                      ) : (
                        <span className="wm-muted">Chưa ghim GPS</span>
                      )}
                    </td>
                    <td className="text-right">{formatNum(wh.totalOnHand)}</td>
                    <td className="text-right">{formatNum(wh.totalReserved)}</td>
                    <td className="text-right">{formatMoney(wh.totalValue)}</td>
                    <td>
                      <span className={`wm-active-dot ${wh.status ? 'on' : 'off'}`}>
                        {wh.status ? 'Hoạt động' : 'Ngưng'}
                      </span>
                    </td>
                    <td className="text-center">
                      <div className="wm-row-btns">
                        <Link
                          to={`/inventory/floor-map?warehouseId=${wh.id}`}
                          className="wm-btn-sm primary"
                          title="Mở sơ đồ mặt bằng 2D của kho này"
                        >
                          <Grid size={13} /> Sơ đồ 2D
                        </Link>
                        {canManageWarehouse && (
                          <button
                            type="button"
                            className="wm-btn-sm"
                            onClick={() => openEditModal(wh)}
                          >
                            <Edit3 size={13} /> Sửa
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </DmsSectionPanel>

      {/* CREATE / EDIT MODAL */}
      {modalOpen && (
        <div className="wm-modal-overlay" onClick={() => setModalOpen(false)}>
          <div className="wm-modal" onClick={(e) => e.stopPropagation()}>
            <div className="wm-modal-head">
              <h3>{editingWh ? `Chỉnh sửa kho ${editingWh.code}` : 'Thêm Kho Mới'}</h3>
              <button type="button" className="wm-close-btn" onClick={() => setModalOpen(false)}>
                <X size={18} />
              </button>
            </div>
            <form className="wm-modal-body" onSubmit={handleSubmit}>
              <div className="wm-form-grid">
                <label className="wm-field">
                  <span>Mã kho *</span>
                  <input
                    type="text"
                    value={form.code}
                    disabled={Boolean(editingWh)}
                    onChange={(e) => setForm((p) => ({ ...p, code: e.target.value.toUpperCase() }))}
                    placeholder="VD: KHO-CACH-LY"
                    required
                  />
                </label>
                <label className="wm-field">
                  <span>Phân loại Kho Logic *</span>
                  <select
                    value={form.type}
                    onChange={(e) => setForm((p) => ({ ...p, type: e.target.value }))}
                  >
                    <option value="SALES">Kho Hàng Bán (Available Stock)</option>
                    <option value="PROMO_POSM">Kho Khuyến Mãi & POSM (Promo Stock)</option>
                    <option value="HOLDING">Kho Hàng Lỗi & Cận Date (Quarantine)</option>
                    <option value="DELIVERY">Kho Trung Chuyển (Delivery)</option>
                  </select>
                </label>
                <label className="wm-field wm-span-2">
                  <span>Tên kho *</span>
                  <input
                    type="text"
                    value={form.name}
                    onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                    placeholder="VD: Kho Cách Ly Hàng Lỗi & Cận Date"
                    required
                  />
                </label>
                <label className="wm-field">
                  <span>Nhóm hàng phụ trách</span>
                  <input
                    type="text"
                    value={form.category}
                    onChange={(e) => setForm((p) => ({ ...p, category: e.target.value }))}
                    placeholder="VD: Thực phẩm / Đồ uống / POSM"
                  />
                </label>
                <label className="wm-field wm-check-field">
                  <span>Trạng thái vận hành</span>
                  <div className="wm-check-row">
                    <input
                      type="checkbox"
                      checked={form.status}
                      onChange={(e) => setForm((p) => ({ ...p, status: e.target.checked }))}
                    />
                    <span>Đang hoạt động</span>
                  </div>
                </label>
                {!editingWh && (
                  <label className="wm-field wm-span-2 wm-check-field">
                    <span>Tự động dựng mặt bằng 1 kho phân khu chuẩn</span>
                    <div className="wm-check-row">
                      <input
                        type="checkbox"
                        checked={Boolean(form.autoInitStandardZones)}
                        onChange={(e) =>
                          setForm((p) => ({ ...p, autoInitStandardZones: e.target.checked }))
                        }
                      />
                      <span>Khởi tạo sẵn 5 Khu Logic (A, B, KM/POSM, Cách Ly, Cửa Xuất — 58 khối pallet)</span>
                    </div>
                  </label>
                )}
              </div>

              <div className="wm-map-block">
                <div className="wm-map-label">
                  <MapPin size={14} /> Ghim tọa độ GPS kho (làm điểm xuất phát Depot cho bản đồ & tối ưu tuyến OR-Tools)
                </div>
                <LocationPickerMap
                  latitude={form.latitude}
                  longitude={form.longitude}
                  height="220px"
                  onChange={({ latitude, longitude }) =>
                    setForm((p) => ({ ...p, latitude, longitude }))
                  }
                />
              </div>

              {editingWh && !form.status && editingWh.totalOnHand > 0 && (
                <div className="wm-warn-box">
                  <AlertTriangle size={15} /> Kho này đang còn tồn kho. Hệ thống sẽ chặn ngưng hoạt động nếu chưa chuyển hết hàng ra.
                </div>
              )}

              <div className="wm-modal-foot">
                <button type="button" className="dms-btn dms-btn-outline" onClick={() => setModalOpen(false)}>
                  Hủy
                </button>
                <button type="submit" className="dms-btn dms-btn-steel" disabled={saving}>
                  {saving ? 'Đang lưu...' : editingWh ? 'Lưu thay đổi' : 'Tạo kho mới'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
