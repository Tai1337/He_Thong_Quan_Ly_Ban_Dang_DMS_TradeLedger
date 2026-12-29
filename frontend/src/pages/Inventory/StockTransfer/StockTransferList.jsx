import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  ArrowRightLeft,
  CheckCircle2,
  Plus,
  RefreshCw,
  X,
  XCircle,
} from 'lucide-react';
import {
  approveStockTransfer,
  createStockTransfer,
  getExpiryMonitor,
  getStockTransfers,
  getWarehouseFloorMap,
  getWmsWarehouses,
  rejectStockTransfer,
} from '../../../services/api';
import { useNotification } from '../../../components/Common/NotificationContext';
import { getCurrentUser } from '../../../utils/activeDistributor';
import { useEscapeKey } from '../../../hooks/useEscapeKey';
import DmsSectionPanel from '../../../components/DmsUi/DmsSectionPanel';
import SearchableSelect from '../../../components/Common/SearchableSelect';
import './StockTransferList.css';

const WMS_WRITE_ROLES = ['ADMIN', 'ACCOUNTANT', 'WAREHOUSE_KEEPER'];

const TRANSFER_TYPE_LABELS = {
  INTERNAL_LOCATION: 'Đổi vị trí Pallet',
  INTERNAL_WAREHOUSE: 'Chuyển kho nội bộ NPP (Admin duyệt)',
  EXTERNAL_NPP: 'Chuyển liên NPP (Admin duyệt)',
};

export default function StockTransferList({ user }) {
  const { notify, confirm } = useNotification();
  const [searchParams] = useSearchParams();
  const currentUser = user || getCurrentUser();
  const roleCode = String(currentUser?.roleCode || '').toUpperCase();
  const isAdmin = roleCode === 'ADMIN';
  const canCreateTransfer = WMS_WRITE_ROLES.includes(roleCode);

  const [warehouses, setWarehouses] = useState([]);
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filterType, setFilterType] = useState('ALL');

  const [modalOpen, setModalOpen] = useState(
    () => canCreateTransfer && Boolean(searchParams.get('lotId')),
  );
  const [sourceLots, setSourceLots] = useState([]);
  const [destSlots, setDestSlots] = useState([]);
  const [form, setForm] = useState({
    transferType: 'INTERNAL_WAREHOUSE',
    fromWarehouseId: searchParams.get('fromWarehouseId') || '',
    toWarehouseId: '',
    lotId: searchParams.get('lotId') || '',
    toPalletSlotId: '',
    qtyBig: '',
    qtySmall: '',
    notes: '',
  });
  const [submitting, setSubmitting] = useState(false);

  const closeModal = useCallback(() => {
    const defaultFromId = warehouses[0]?.id ? String(warehouses[0].id) : '';
    const altWh = warehouses.find((w) => String(w.id) !== defaultFromId);
    setModalOpen(false);
    setForm({
      transferType: 'INTERNAL_WAREHOUSE',
      fromWarehouseId: defaultFromId,
      toWarehouseId: altWh ? String(altWh.id) : defaultFromId,
      lotId: '',
      toPalletSlotId: '',
      qtyBig: '',
      qtySmall: '',
      notes: '',
    });
  }, [warehouses]);

  useEscapeKey(modalOpen, closeModal);

  const loadList = useCallback(async () => {
    setLoading(true);
    try {
      const [whRes, trRes] = await Promise.all([
        getWmsWarehouses(),
        getStockTransfers({ transferType: filterType }),
      ]);
      const whs = whRes?.data || [];
      setWarehouses(whs);
      setRows(trRes?.data || []);
      setForm((prev) => {
        const fromId = prev.fromWarehouseId || (whs[0]?.id ? String(whs[0].id) : '');
        const altWh = whs.find((w) => String(w.id) !== fromId);
        return {
          ...prev,
          fromWarehouseId: fromId,
          toWarehouseId: prev.toWarehouseId || (altWh ? String(altWh.id) : fromId),
        };
      });
    } catch (err) {
      notify.error(err.message || 'Không thể tải danh sách phiếu điều chuyển');
    } finally {
      setLoading(false);
    }
  }, [filterType, notify]);

  useEffect(() => {
    Promise.resolve().then(() => loadList());
  }, [loadList]);

  useEffect(() => {
    if (!modalOpen || !form.fromWarehouseId) return undefined;
    let active = true;
    getExpiryMonitor({ warehouseId: form.fromWarehouseId })
      .then((res) => {
        if (active) setSourceLots(res?.data || []);
      })
      .catch(() => {
        if (active) setSourceLots([]);
      });
    return () => {
      active = false;
    };
  }, [modalOpen, form.fromWarehouseId]);

  const effectiveDestWhId =
    form.transferType === 'INTERNAL_LOCATION' ? form.fromWarehouseId : form.toWarehouseId;

  useEffect(() => {
    if (!modalOpen || !effectiveDestWhId) return undefined;
    let active = true;
    getWarehouseFloorMap(effectiveDestWhId)
      .then((res) => {
        if (!active) return;
        const flat = [];
        for (const z of res?.zones || []) {
          for (const s of z.slots || []) {
            if (!s.isLocked) flat.push({ ...s, zoneName: z.name });
          }
        }
        setDestSlots(flat);
      })
      .catch(() => {
        if (active) setDestSlots([]);
      });
    return () => {
      active = false;
    };
  }, [modalOpen, effectiveDestWhId]);

  const selectedLot = useMemo(
    () => sourceLots.find((l) => String(l.id) === String(form.lotId)) || null,
    [sourceLots, form.lotId],
  );

  const computedTotalBase = useMemo(() => {
    const rate = Math.max(1, Number(selectedLot?.conversionRate) || 1);
    return Math.round(((Number(form.qtyBig) || 0) * rate + (Number(form.qtySmall) || 0)) * 100) / 100;
  }, [form.qtyBig, form.qtySmall, selectedLot]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.fromWarehouseId || !form.lotId) {
      notify.error('Vui lòng chọn kho nguồn và lô hàng');
      return;
    }
    if (form.transferType !== 'INTERNAL_LOCATION' && computedTotalBase <= 0) {
      notify.error('Vui lòng nhập số lượng điều chuyển > 0');
      return;
    }

    setSubmitting(true);
    try {
      const res = await createStockTransfer({
        transferType: form.transferType,
        fromWarehouseId: form.fromWarehouseId,
        toWarehouseId: effectiveDestWhId,
        notes: form.notes,
        items: [
          {
            lotId: form.lotId,
            qtyBig: form.qtyBig !== '' ? Number(form.qtyBig) : 0,
            qtySmall: form.qtySmall !== '' ? Number(form.qtySmall) : 0,
            toPalletSlotId: form.toPalletSlotId || undefined,
          },
        ],
      });
      notify.success(res.message || 'Đã tạo phiếu điều chuyển kho');
      setModalOpen(false);
      setForm((p) => ({ ...p, lotId: '', toPalletSlotId: '', qtyBig: '', qtySmall: '', notes: '' }));
      await loadList();
    } catch (err) {
      notify.error(err.message || 'Không thể tạo phiếu điều chuyển');
    } finally {
      setSubmitting(false);
    }
  };

  const handleApprove = async (row) => {
    const ok = await confirm({
      title: `Duyệt phiếu điều chuyển ${row.transferCode}?`,
      message: `Xác nhận chuyển hàng từ ${row.fromWarehouse.name} sang ${row.toWarehouse.name}.`,
      confirmText: 'Phê duyệt',
      cancelText: 'Hủy',
    });
    if (!ok) return;
    try {
      const res = await approveStockTransfer(row.id);
      notify.success(res.message || 'Đã duyệt phiếu điều chuyển');
      await loadList();
    } catch (err) {
      notify.error(err.message || 'Không thể duyệt phiếu');
    }
  };

  const handleReject = async (row) => {
    const reason = window.prompt(`Nhập lý do từ chối phiếu ${row.transferCode}:`);
    if (!reason || !reason.trim()) return;
    try {
      const res = await rejectStockTransfer(row.id, reason);
      notify.success(res.message || 'Đã từ chối phiếu');
      await loadList();
    } catch (err) {
      notify.error(err.message || 'Không thể từ chối phiếu');
    }
  };

  return (
    <div className="trf-page">
      <div className="dms-page-title-bar">
        <div>
          <h2>Điều Chuyển Kho & Vị Trí Pallet</h2>
          <p className="dms-page-subtitle">
            Chuyển hàng giữa các kho logic (Hàng bán → Cách ly / KM), đổi khối pallet hoặc điều chuyển liên NPP.
          </p>
        </div>
        <div className="trf-actions">
          <button type="button" className="dms-btn dms-btn-outline" onClick={loadList}>
            <RefreshCw size={14} /> Làm mới
          </button>
          {canCreateTransfer && (
            <button type="button" className="dms-btn dms-btn-steel" onClick={() => setModalOpen(true)}>
              <Plus size={15} /> Lập Phiếu Điều Chuyển
            </button>
          )}
        </div>
      </div>

      <div className="trf-filter-bar">
        <select value={filterType} onChange={(e) => setFilterType(e.target.value)}>
          <option value="ALL">-- Tất cả loại điều chuyển --</option>
          <option value="INTERNAL_WAREHOUSE">Chuyển kho nội bộ NPP</option>
          <option value="INTERNAL_LOCATION">Đổi vị trí Pallet</option>
          <option value="EXTERNAL_NPP">Chuyển liên NPP</option>
        </select>
      </div>

      <DmsSectionPanel title="Danh sách Phiếu Điều Chuyển" count={rows.length} noPadding>
        <div className="dms-ledger-table-wrap" style={{ border: 'none' }}>
          {loading ? (
            <div className="trf-empty">Đang tải dữ liệu...</div>
          ) : rows.length === 0 ? (
            <div className="trf-empty">Chưa có phiếu điều chuyển nào.</div>
          ) : (
            <table className="dms-ledger-table">
              <thead>
                <tr>
                  <th>Mã phiếu</th>
                  <th>Loại điều chuyển</th>
                  <th>Kho nguồn → Kho đích</th>
                  <th>Chi tiết Lô & Vị trí đích</th>
                  <th>Ghi chú</th>
                  <th>Trạng thái</th>
                  {isAdmin && <th className="text-center">Admin phê duyệt</th>}
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id}>
                    <td>
                      <code>{r.transferCode}</code>
                      <div className="trf-sub">{new Date(r.createdAt).toLocaleString('vi-VN')}</div>
                    </td>
                    <td>
                      <span className="trf-type-pill">
                        {TRANSFER_TYPE_LABELS[r.transferType] || r.transferType}
                      </span>
                    </td>
                    <td>
                      <strong>{r.fromWarehouse.code}</strong> → <strong>{r.toWarehouse.code}</strong>
                      <div className="trf-sub">
                        {r.fromWarehouse.name} → {r.toWarehouse.name}
                      </div>
                    </td>
                    <td>
                      {r.items.map((it) => (
                        <div key={it.id} className="trf-item-line">
                          <strong>{it.sku}</strong> (Lô <code>{it.lotNumber}</code>):{' '}
                          <strong>
                            {it.qtyBig} {it.unit}
                            {it.qtySmall > 0 ? ` + ${it.qtySmall} ${it.retailUnit}` : ''}
                          </strong>
                          {it.toLocationCode ? ` → [${it.toLocationCode}]` : ''}
                        </div>
                      ))}
                    </td>
                    <td>{r.notes || '-'}</td>
                    <td>
                      <span className={`trf-st ${String(r.status).toLowerCase()}`}>{r.status}</span>
                    </td>
                    {isAdmin && (
                      <td className="text-center">
                        {r.status === 'WAITING_APPROVAL' ? (
                          <div className="trf-row-btns">
                            <button type="button" className="trf-ok" onClick={() => handleApprove(r)}>
                              <CheckCircle2 size={13} /> Duyệt
                            </button>
                            <button type="button" className="trf-no" onClick={() => handleReject(r)}>
                              <XCircle size={13} /> Từ chối
                            </button>
                          </div>
                        ) : (
                          '-'
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </DmsSectionPanel>

      {modalOpen && (
        <div className="trf-modal-overlay" onClick={closeModal}>
          <div className="trf-modal" onClick={(e) => e.stopPropagation()}>
            <div className="trf-modal-head">
              <h3>
                <ArrowRightLeft size={16} /> Lập Phiếu Điều Chuyển Kho / Vị Trí
              </h3>
              <button type="button" onClick={closeModal}>
                <X size={18} />
              </button>
            </div>
            <form className="trf-modal-body" onSubmit={handleSubmit}>
              <div className="trf-form-grid">
                <label className="trf-field trf-span-2">
                  <span>Loại điều chuyển *</span>
                  <select
                    value={form.transferType}
                    onChange={(e) => setForm((p) => ({ ...p, transferType: e.target.value }))}
                  >
                    <option value="INTERNAL_WAREHOUSE">Chuyển giữa 2 kho khác nhau — Cần Admin duyệt</option>
                    <option value="INTERNAL_LOCATION">Đổi khối Pallet trong cùng kho — Hoàn tất ngay</option>
                    <option value="EXTERNAL_NPP">Chuyển hàng liên NPP — Cần Admin duyệt</option>
                  </select>
                </label>

                <label className="trf-field">
                  <span>Kho nguồn *</span>
                  <select
                    value={form.fromWarehouseId}
                    onChange={(e) => setForm((p) => ({ ...p, fromWarehouseId: e.target.value, lotId: '' }))}
                  >
                    {warehouses.map((w) => (
                      <option key={w.id} value={w.id}>
                        [{w.code}] {w.name} ({w.type})
                      </option>
                    ))}
                  </select>
                </label>

                <label className="trf-field">
                  <span>Kho đích *</span>
                  <select
                    disabled={form.transferType === 'INTERNAL_LOCATION'}
                    value={effectiveDestWhId}
                    onChange={(e) => setForm((p) => ({ ...p, toWarehouseId: e.target.value, toPalletSlotId: '' }))}
                  >
                    {warehouses.map((w) => (
                      <option key={w.id} value={w.id}>
                        [{w.code}] {w.name} ({w.type})
                      </option>
                    ))}
                  </select>
                </label>

                <div className="trf-field trf-span-2">
                  <span>Chọn Lô hàng tại kho nguồn (tìm theo mã SKU, tên SP hoặc số lô) *</span>
                  <SearchableSelect
                    value={form.lotId}
                    onChange={(val) => setForm((p) => ({ ...p, lotId: val }))}
                    placeholder="Gõ mã SKU (VD: 02OM01001), tên SP hoặc số lô..."
                    emptyText="Không tìm thấy lô hàng nào trong kho nguồn"
                    options={sourceLots.map((l) => ({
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

                {form.transferType !== 'INTERNAL_LOCATION' && (
                  <>
                    <label className="trf-field">
                      <span>SL Chẵn ({selectedLot?.unit || 'Thùng'}) ×{selectedLot?.conversionRate || 1}</span>
                      <input
                        type="number"
                        min="0"
                        value={form.qtyBig}
                        onChange={(e) => setForm((p) => ({ ...p, qtyBig: e.target.value }))}
                        placeholder="0"
                      />
                    </label>
                    <label className="trf-field">
                      <span>SL Lẻ ({selectedLot?.retailUnit || 'Gói/Chai'})</span>
                      <input
                        type="number"
                        min="0"
                        value={form.qtySmall}
                        onChange={(e) => setForm((p) => ({ ...p, qtySmall: e.target.value }))}
                        placeholder="0"
                      />
                    </label>
                  </>
                )}

                <div className="trf-field trf-span-2">
                  <span>Khối Pallet đích (tìm theo mã pallet hoặc tên khu — tùy chọn)</span>
                  <SearchableSelect
                    value={form.toPalletSlotId}
                    onChange={(val) => setForm((p) => ({ ...p, toPalletSlotId: val }))}
                    placeholder="Gõ mã pallet (VD: A-H1-P01, CL-H1-P01) hoặc tên khu..."
                    emptyText="Không tìm thấy khối pallet phù hợp"
                    options={destSlots.map((s) => ({
                      value: String(s.id),
                      code: s.code,
                      label: s.zoneName || s.code,
                      subtitle: `Đang chứa ${s.currentCartons}/${s.maxCartons} thùng`,
                    }))}
                  />
                </div>

                <label className="trf-field trf-span-2">
                  <span>Ghi chú điều chuyển</span>
                  <input
                    type="text"
                    value={form.notes}
                    onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))}
                    placeholder="VD: Chuyển hàng lỗi sang kho cách ly chờ trả NCC..."
                  />
                </label>
              </div>

              <div className="trf-modal-foot">
                <button type="button" className="dms-btn dms-btn-outline" onClick={closeModal}>
                  Hủy
                </button>
                <button type="submit" className="dms-btn dms-btn-steel" disabled={submitting}>
                  {submitting ? 'Đang xử lý...' : 'Xác nhận điều chuyển'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
