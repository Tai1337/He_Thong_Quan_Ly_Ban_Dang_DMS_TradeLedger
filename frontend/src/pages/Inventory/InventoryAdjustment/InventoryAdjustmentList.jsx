import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  CheckCircle2,
  Plus,
  RefreshCw,
  SlidersHorizontal,
  X,
  XCircle,
} from 'lucide-react';
import {
  approveInventoryAdjustment,
  createInventoryAdjustment,
  getExpiryMonitor,
  getInventoryAdjustments,
  getWmsWarehouses,
  rejectInventoryAdjustment,
} from '../../../services/api';
import { useNotification } from '../../../components/Common/NotificationContext';
import { getCurrentUser } from '../../../utils/activeDistributor';
import { useEscapeKey } from '../../../hooks/useEscapeKey';
import DmsSectionPanel from '../../../components/DmsUi/DmsSectionPanel';
import SearchableSelect from '../../../components/Common/SearchableSelect';
import './InventoryAdjustmentList.css';

const WMS_WRITE_ROLES = ['ADMIN', 'ACCOUNTANT', 'WAREHOUSE_KEEPER'];

const TYPE_META = {
  STATUS_CHANGE: { label: 'Tách / Đổi trạng thái lô', color: 'blue' },
  EXPORT: { label: 'Xuất hủy / Giảm tồn', color: 'red' },
  IMPORT: { label: 'Nhập bổ sung / Tăng tồn', color: 'green' },
};

const STATUS_META = {
  WAITING_APPROVAL: { label: 'Chờ Admin duyệt', cls: 'amber' },
  COMPLETED: { label: 'Hoàn tất', cls: 'green' },
  REJECTED: { label: 'Đã từ chối', cls: 'red' },
  DRAFT: { label: 'Nháp', cls: 'slate' },
};

export default function InventoryAdjustmentList({ user }) {
  const { notify, confirm } = useNotification();
  const [searchParams] = useSearchParams();
  const currentUser = user || getCurrentUser();
  const roleCode = String(currentUser?.roleCode || '').toUpperCase();
  const isAdmin = roleCode === 'ADMIN';
  const canCreateAdjustment = WMS_WRITE_ROLES.includes(roleCode);

  const [warehouses, setWarehouses] = useState([]);
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filterType, setFilterType] = useState('ALL');
  const [filterStatus, setFilterStatus] = useState('ALL');

  // Create modal
  const [modalOpen, setModalOpen] = useState(
    () => canCreateAdjustment && Boolean(searchParams.get('lotId')),
  );
  const [whLots, setWhLots] = useState([]);
  const [form, setForm] = useState({
    warehouseId: searchParams.get('warehouseId') || '',
    adjustmentType: 'STATUS_CHANGE',
    lotId: searchParams.get('lotId') || '',
    toStatus: 'DEFECTIVE',
    qtyBig: '',
    qtySmall: '',
    reason: '',
  });
  const [submitting, setSubmitting] = useState(false);

  const closeModal = useCallback(() => {
    setModalOpen(false);
    setForm({
      warehouseId: warehouses[0]?.id ? String(warehouses[0].id) : '',
      adjustmentType: 'STATUS_CHANGE',
      lotId: '',
      toStatus: 'DEFECTIVE',
      qtyBig: '',
      qtySmall: '',
      reason: '',
    });
  }, [warehouses]);

  useEscapeKey(modalOpen, closeModal);

  const loadList = useCallback(async () => {
    setLoading(true);
    try {
      const [whRes, adjRes] = await Promise.all([
        getWmsWarehouses(),
        getInventoryAdjustments({ adjustmentType: filterType, status: filterStatus }),
      ]);
      const whs = whRes?.data || [];
      setWarehouses(whs);
      setRows(adjRes?.data || []);
      setForm((prev) => ({
        ...prev,
        warehouseId: prev.warehouseId || (whs[0]?.id ? String(whs[0].id) : ''),
      }));
    } catch (err) {
      notify.error(err.message || 'Không thể tải danh sách phiếu điều chỉnh kho');
    } finally {
      setLoading(false);
    }
  }, [filterType, filterStatus, notify]);

  useEffect(() => {
    Promise.resolve().then(() => loadList());
  }, [loadList]);

  useEffect(() => {
    if (!modalOpen || !form.warehouseId) return undefined;
    let active = true;
    getExpiryMonitor({ warehouseId: form.warehouseId })
      .then((res) => {
        if (!active) return;
        setWhLots(res?.data || []);
      })
      .catch(() => {
        if (active) setWhLots([]);
      });
    return () => {
      active = false;
    };
  }, [modalOpen, form.warehouseId]);

  const selectedLot = useMemo(
    () => whLots.find((l) => String(l.id) === String(form.lotId)) || null,
    [whLots, form.lotId],
  );

  const computedTotalBase = useMemo(() => {
    const rate = Math.max(1, Number(selectedLot?.conversionRate) || 1);
    const big = Number(form.qtyBig) || 0;
    const small = Number(form.qtySmall) || 0;
    return Math.round((big * rate + small) * 100) / 100;
  }, [form.qtyBig, form.qtySmall, selectedLot]);

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!form.warehouseId || !form.lotId) {
      notify.error('Vui lòng chọn Kho và Lô hàng cần điều chỉnh');
      return;
    }
    if (computedTotalBase <= 0) {
      notify.error('Vui lòng nhập số lượng (Chẵn hoặc Lẻ) lớn hơn 0');
      return;
    }
    if (!form.reason.trim()) {
      notify.error('Vui lòng nhập lý do điều chỉnh');
      return;
    }

    setSubmitting(true);
    try {
      const res = await createInventoryAdjustment({
        warehouseId: form.warehouseId,
        adjustmentType: form.adjustmentType,
        reason: form.reason,
        items: [
          {
            lotId: form.lotId,
            qtyBig: form.qtyBig !== '' ? Number(form.qtyBig) : 0,
            qtySmall: form.qtySmall !== '' ? Number(form.qtySmall) : 0,
            toStatus: form.adjustmentType === 'STATUS_CHANGE' ? form.toStatus : undefined,
          },
        ],
      });
      notify.success(res.message || 'Đã tạo phiếu điều chỉnh kho');
      setModalOpen(false);
      setForm((p) => ({ ...p, lotId: '', qtyBig: '', qtySmall: '', reason: '' }));
      await loadList();
    } catch (err) {
      notify.error(err.message || 'Không thể tạo phiếu điều chỉnh');
    } finally {
      setSubmitting(false);
    }
  };

  const handleApprove = async (row) => {
    const ok = await confirm({
      title: `Duyệt phiếu ${row.adjustmentCode}?`,
      message: `Xác nhận phê duyệt phiếu ${TYPE_META[row.adjustmentType]?.label || row.adjustmentType} tại ${row.warehouse.name}. Tồn kho và sổ cái sẽ được cập nhật ngay.`,
      confirmText: 'Phê duyệt',
      cancelText: 'Hủy',
    });
    if (!ok) return;
    try {
      const res = await approveInventoryAdjustment(row.id);
      notify.success(res.message || 'Đã duyệt phiếu');
      await loadList();
    } catch (err) {
      notify.error(err.message || 'Không thể duyệt phiếu');
    }
  };

  const handleReject = async (row) => {
    const reason = window.prompt(`Nhập lý do từ chối phiếu ${row.adjustmentCode}:`);
    if (!reason || !reason.trim()) return;
    try {
      const res = await rejectInventoryAdjustment(row.id, reason);
      notify.success(res.message || 'Đã từ chối phiếu');
      await loadList();
    } catch (err) {
      notify.error(err.message || 'Không thể từ chối phiếu');
    }
  };

  return (
    <div className="adj-page">
      <div className="dms-page-title-bar">
        <div>
          <h2>Phiếu Điều Chỉnh Kho & Tách Trạng Thái Lô</h2>
          <p className="dms-page-subtitle">
            Tách 1 phần lô hỏng/hết hạn giữ nguyên số lô gốc hoặc lập phiếu xuất hủy/nhập bổ sung — tất cả phiếu đều gửi Admin phê duyệt 2 cấp.
          </p>
        </div>
        <div className="adj-actions">
          <button type="button" className="dms-btn dms-btn-outline" onClick={loadList}>
            <RefreshCw size={14} /> Làm mới
          </button>
          {canCreateAdjustment && (
            <button type="button" className="dms-btn dms-btn-steel" onClick={() => setModalOpen(true)}>
              <Plus size={15} /> Lập Phiếu Điều Chỉnh
            </button>
          )}
        </div>
      </div>

      <div className="adj-filter-bar">
        <select value={filterType} onChange={(e) => setFilterType(e.target.value)}>
          <option value="ALL">-- Tất cả loại phiếu --</option>
          <option value="STATUS_CHANGE">Tách / Đổi trạng thái lô</option>
          <option value="EXPORT">Xuất hủy / Giảm tồn</option>
          <option value="IMPORT">Nhập bổ sung / Tăng tồn</option>
        </select>
        <select value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)}>
          <option value="ALL">-- Tất cả trạng thái --</option>
          <option value="WAITING_APPROVAL">Chờ Admin duyệt</option>
          <option value="COMPLETED">Hoàn tất</option>
          <option value="REJECTED">Từ chối</option>
        </select>
      </div>

      <DmsSectionPanel title="Danh sách Phiếu Điều Chỉnh Kho" count={rows.length} noPadding>
        <div className="dms-ledger-table-wrap" style={{ border: 'none' }}>
          {loading ? (
            <div className="adj-empty">Đang tải dữ liệu...</div>
          ) : rows.length === 0 ? (
            <div className="adj-empty">Chưa có phiếu điều chỉnh nào.</div>
          ) : (
            <table className="dms-ledger-table">
              <thead>
                <tr>
                  <th>Mã phiếu</th>
                  <th>Loại điều chỉnh</th>
                  <th>Kho hàng</th>
                  <th>Chi tiết Lô & Quy đổi ĐVT</th>
                  <th>Lý do</th>
                  <th>Người lập / Duyệt</th>
                  <th>Trạng thái</th>
                  {isAdmin && <th className="text-center">Phê duyệt</th>}
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => {
                  const tMeta = TYPE_META[r.adjustmentType] || { label: r.adjustmentType, color: 'blue' };
                  const sMeta = STATUS_META[r.status] || { label: r.status, cls: 'slate' };
                  return (
                    <tr key={r.id}>
                      <td>
                        <code>{r.adjustmentCode}</code>
                        <div className="adj-sub">{new Date(r.createdAt).toLocaleString('vi-VN')}</div>
                      </td>
                      <td>
                        <span className={`adj-badge ${tMeta.color}`}>{tMeta.label}</span>
                      </td>
                      <td>
                        <strong>{r.warehouse.code}</strong>
                        <div className="adj-sub">{r.warehouse.name}</div>
                      </td>
                      <td>
                        {r.items.map((it) => (
                          <div key={it.id} className="adj-item-line">
                            <strong>{it.sku}</strong> (Lô <code>{it.lotNumber}</code>):{' '}
                            <strong>
                              {it.qtyBig} {it.unit}
                              {it.qtySmall > 0 ? ` + ${it.qtySmall} ${it.retailUnit}` : ''}
                            </strong>
                            {r.adjustmentType === 'STATUS_CHANGE' && (
                              <span className="adj-arrow">
                                {' '}({it.fromStatus} → {it.toStatus})
                              </span>
                            )}
                          </div>
                        ))}
                      </td>
                      <td>
                        {r.reason}
                        {r.rejectionReason && (
                          <div className="adj-reject-note">Từ chối: {r.rejectionReason}</div>
                        )}
                      </td>
                      <td>
                        <div>Lập: {r.createdBy}</div>
                        {r.approvedBy && <div className="adj-sub">Duyệt: {r.approvedBy}</div>}
                      </td>
                      <td>
                        <span className={`adj-st ${sMeta.cls}`}>{sMeta.label}</span>
                      </td>
                      {isAdmin && (
                        <td className="text-center">
                          {r.status === 'WAITING_APPROVAL' ? (
                            <div className="adj-row-btns">
                              <button
                                type="button"
                                className="adj-btn-ok"
                                onClick={() => handleApprove(r)}
                              >
                                <CheckCircle2 size={13} /> Duyệt
                              </button>
                              <button
                                type="button"
                                className="adj-btn-no"
                                onClick={() => handleReject(r)}
                              >
                                <XCircle size={13} /> Từ chối
                              </button>
                            </div>
                          ) : (
                            <span className="adj-sub">-</span>
                          )}
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </DmsSectionPanel>

      {modalOpen && (
        <div className="adj-modal-overlay" onClick={closeModal}>
          <div className="adj-modal" onClick={(e) => e.stopPropagation()}>
            <div className="adj-modal-head">
              <h3>
                <SlidersHorizontal size={16} /> Lập Phiếu Điều Chỉnh / Tách Trạng Thái Lô
              </h3>
              <button type="button" onClick={closeModal}>
                <X size={18} />
              </button>
            </div>
            <form className="adj-modal-body" onSubmit={handleCreate}>
              <div className="adj-form-grid">
                <label className="adj-field">
                  <span>Kho hàng *</span>
                  <select
                    value={form.warehouseId}
                    onChange={(e) => setForm((p) => ({ ...p, warehouseId: e.target.value, lotId: '' }))}
                  >
                    {warehouses.map((w) => (
                      <option key={w.id} value={w.id}>
                        [{w.code}] {w.name}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="adj-field">
                  <span>Loại phiếu *</span>
                  <select
                    value={form.adjustmentType}
                    onChange={(e) => setForm((p) => ({ ...p, adjustmentType: e.target.value }))}
                  >
                    <option value="STATUS_CHANGE">Tách / Đổi trạng thái lô (Cần Admin duyệt)</option>
                    <option value="EXPORT">Xuất hủy / Giảm tồn (Cần Admin duyệt)</option>
                    <option value="IMPORT">Nhập bổ sung / Tăng tồn (Cần Admin duyệt)</option>
                  </select>
                </label>

                <div className="adj-field adj-span-2">
                  <span>Chọn Lô hàng (tìm theo mã SKU, tên SP hoặc số lô) *</span>
                  <SearchableSelect
                    value={form.lotId}
                    onChange={(val) => setForm((p) => ({ ...p, lotId: val }))}
                    placeholder="Gõ mã SKU (VD: 02OM01001), tên SP hoặc số lô..."
                    emptyText="Không tìm thấy lô hàng nào khớp từ khóa"
                    options={whLots.map((l) => ({
                      value: String(l.id),
                      code: l.sku,
                      label: l.productName,
                      badge: l.status,
                      badgeClass: String(l.status).toLowerCase(),
                      subtitle: `Lô ${l.lotNumber} • Khả dụng: ${l.quantityAvailable} (${l.qtyBig} ${l.unit}${
                        l.qtySmall > 0 ? ` + ${l.qtySmall} ${l.retailUnit}` : ''
                      }) • HSD: ${l.expDate || '-'}`,
                      searchText: `${l.lotNumber} ${l.status} ${l.expDate || ''}`,
                    }))}
                  />
                </div>

                {form.adjustmentType === 'STATUS_CHANGE' && (
                  <label className="adj-field adj-span-2">
                    <span>Trạng thái đích *</span>
                    <select
                      value={form.toStatus}
                      onChange={(e) => setForm((p) => ({ ...p, toStatus: e.target.value }))}
                    >
                      <option value="DEFECTIVE">DEFECTIVE — Hàng lỗi / rách vỡ</option>
                      <option value="EXPIRED">EXPIRED — Hàng hết hạn sử dụng</option>
                      <option value="GOOD">GOOD — Khôi phục hàng đạt chuẩn</option>
                    </select>
                  </label>
                )}

                <label className="adj-field">
                  <span>
                    SL Chẵn ({selectedLot?.unit || 'Thùng'}) — Hệ số ×{selectedLot?.conversionRate || 1}
                  </span>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    value={form.qtyBig}
                    onChange={(e) => setForm((p) => ({ ...p, qtyBig: e.target.value }))}
                    placeholder="0"
                  />
                </label>

                <label className="adj-field">
                  <span>SL Lẻ ({selectedLot?.retailUnit || 'Gói/Chai'})</span>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    value={form.qtySmall}
                    onChange={(e) => setForm((p) => ({ ...p, qtySmall: e.target.value }))}
                    placeholder="0"
                  />
                </label>

                <div className="adj-uom-preview adj-span-2">
                  Tổng quy đổi chuẩn: <strong>{computedTotalBase}</strong> đơn vị
                  {selectedLot ? ` / Khả dụng hiện tại: ${selectedLot.quantityAvailable}` : ''}
                </div>

                <label className="adj-field adj-span-2">
                  <span>Lý do điều chỉnh *</span>
                  <input
                    type="text"
                    value={form.reason}
                    onChange={(e) => setForm((p) => ({ ...p, reason: e.target.value }))}
                    placeholder="VD: Rách bao bì 5 chai khi bốc xếp / Xuất hủy hàng hết hạn theo biên bản..."
                    required
                  />
                </label>
              </div>

              <div className="adj-modal-foot">
                <button type="button" className="dms-btn dms-btn-outline" onClick={closeModal}>
                  Hủy
                </button>
                <button type="submit" className="dms-btn dms-btn-steel" disabled={submitting}>
                  {submitting ? 'Đang gửi duyệt...' : 'Gửi Admin phê duyệt'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
