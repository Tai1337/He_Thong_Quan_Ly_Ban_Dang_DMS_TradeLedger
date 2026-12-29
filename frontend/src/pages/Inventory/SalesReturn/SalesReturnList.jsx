import { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Plus,
  RefreshCw,
  RotateCcw,
  X,
  XCircle,
} from 'lucide-react';
import {
  approveSalesReturn,
  createSalesReturn,
  getProducts,
  getRetailers,
  getSalesReturns,
  getWmsWarehouses,
  rejectSalesReturn,
} from '../../../services/api';
import { useNotification } from '../../../components/Common/NotificationContext';
import { useEscapeKey } from '../../../hooks/useEscapeKey';
import DmsSectionPanel from '../../../components/DmsUi/DmsSectionPanel';
import SearchableSelect from '../../../components/Common/SearchableSelect';
import './SalesReturnList.css';

const formatMoney = (v) =>
  `${new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 0 }).format(Number(v) || 0)} đ`;

export default function SalesReturnList({ user }) {
  const { notify, confirm } = useNotification();
  const canApprove = user?.roleCode === 'ADMIN';

  const [rows, setRows] = useState([]);
  const [retailers, setRetailers] = useState([]);
  const [products, setProducts] = useState([]);
  const [warehouses, setWarehouses] = useState([]);
  const [loading, setLoading] = useState(true);

  const [modalOpen, setModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [form, setForm] = useState({
    retailerId: '',
    resolutionType: 'CREDIT_NOTE',
    holdingWarehouseId: '',
    salesWarehouseId: '',
    productId: '',
    lotNumber: '',
    condition: 'DEFECTIVE',
    qtyBig: '1',
    qtySmall: '0',
    reason: '',
  });

  const closeModal = useCallback(() => {
    const holdingWh = warehouses.find((w) => w.type === 'HOLDING') || warehouses[0];
    const salesWh = warehouses.find((w) => w.type === 'SALES') || warehouses[0];
    setModalOpen(false);
    setForm({
      retailerId: retailers[0]?.id ? String(retailers[0].id) : '',
      resolutionType: 'CREDIT_NOTE',
      holdingWarehouseId: holdingWh?.id ? String(holdingWh.id) : '',
      salesWarehouseId: salesWh?.id ? String(salesWh.id) : '',
      productId: products[0]?.id ? String(products[0].id) : '',
      lotNumber: '',
      condition: 'DEFECTIVE',
      qtyBig: '1',
      qtySmall: '0',
      reason: '',
    });
  }, [warehouses, retailers, products]);

  useEscapeKey(modalOpen, closeModal);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [srRes, retRes, prodRes, whRes] = await Promise.all([
        getSalesReturns(),
        getRetailers().catch(() => []),
        getProducts().catch(() => []),
        getWmsWarehouses(),
      ]);
      setRows(srRes?.data || []);
      const rList = Array.isArray(retRes) ? retRes : retRes?.data || [];
      const pList = Array.isArray(prodRes) ? prodRes : prodRes?.data || [];
      const wList = whRes?.data || [];
      setRetailers(rList);
      setProducts(pList);
      setWarehouses(wList);

      const holdingWh = wList.find((w) => w.type === 'HOLDING') || wList[0];
      const salesWh = wList.find((w) => w.type === 'SALES') || wList[0];
      setForm((prev) => ({
        ...prev,
        retailerId: prev.retailerId || (rList[0]?.id ? String(rList[0].id) : ''),
        productId: prev.productId || (pList[0]?.id ? String(pList[0].id) : ''),
        holdingWarehouseId: prev.holdingWarehouseId || (holdingWh?.id ? String(holdingWh.id) : ''),
        salesWarehouseId: prev.salesWarehouseId || (salesWh?.id ? String(salesWh.id) : ''),
      }));
    } catch (err) {
      notify.error(err.message || 'Không thể tải danh sách đổi trả điểm bán');
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    Promise.resolve().then(() => loadData());
  }, [loadData]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.retailerId || !form.productId || !form.holdingWarehouseId) {
      notify.error('Vui lòng chọn Đại lý, Sản phẩm và Kho cách ly tiếp nhận');
      return;
    }
    if (form.resolutionType === 'EXCHANGE' && !form.salesWarehouseId) {
      notify.error('Vui lòng chọn Kho bán xuất hàng đổi mới');
      return;
    }
    const qtyBigNum = Number(form.qtyBig) || 0;
    const qtySmallNum = Number(form.qtySmall) || 0;
    if (qtyBigNum < 0 || qtySmallNum < 0 || (qtyBigNum <= 0 && qtySmallNum <= 0)) {
      notify.error('Vui lòng nhập số lượng thu hồi (Chẵn hoặc Lẻ) lớn hơn 0');
      return;
    }
    setSubmitting(true);
    try {
      const res = await createSalesReturn({
        retailerId: form.retailerId,
        resolutionType: form.resolutionType,
        holdingWarehouseId: form.holdingWarehouseId,
        salesWarehouseId: form.resolutionType === 'EXCHANGE' ? form.salesWarehouseId : undefined,
        reason: form.reason,
        items: [
          {
            productId: form.productId,
            lotNumber: form.lotNumber || `RET-${Date.now().toString().slice(-5)}`,
            condition: form.condition,
            qtyBig: qtyBigNum,
            qtySmall: qtySmallNum,
          },
        ],
      });
      notify.success(res.message || 'Đã tạo phiếu đổi trả điểm bán');
      closeModal();
      await loadData();
    } catch (err) {
      notify.error(err.message || 'Không thể tạo phiếu đổi trả');
    } finally {
      setSubmitting(false);
    }
  };

  const handleApprove = async (row) => {
    const ok = await confirm({
      title: `Duyệt phiếu đổi trả ${row.returnCode}?`,
      message:
        row.resolutionType === 'EXCHANGE'
          ? 'Nhập hàng lỗi vào kho cách ly và xuất đổi hàng mới FEFO từ kho bán.'
          : 'Nhập hàng lỗi vào kho cách ly và tự động bù trừ giảm công nợ hóa đơn đại lý.',
      confirmText: 'Duyệt ngay',
      cancelText: 'Hủy',
    });
    if (!ok) return;
    try {
      const res = await approveSalesReturn(row.id);
      notify.success(res.message || 'Đã duyệt phiếu đổi trả');
      await loadData();
    } catch (err) {
      notify.error(err.message || 'Không thể duyệt phiếu');
    }
  };

  const handleReject = async (row) => {
    const reason = window.prompt(`Nhập lý do từ chối phiếu ${row.returnCode}:`);
    if (!reason || !reason.trim()) return;
    try {
      await rejectSalesReturn(row.id, reason);
      notify.success('Đã từ chối phiếu đổi trả');
      await loadData();
    } catch (err) {
      notify.error(err.message || 'Không thể từ chối phiếu');
    }
  };

  return (
    <div className="sr-page">
      <div className="dms-page-title-bar">
        <div>
          <h2>Quản Lý Đổi Trả & Thu Hồi Hàng Điểm Bán</h2>
          <p className="dms-page-subtitle">
            Thu hồi hàng rách vỡ, hết hạn từ đại lý vào Kho Cách Ly để bù trừ công nợ (Credit Note) hoặc xuất đổi ngang hàng mới.
          </p>
        </div>
        <div className="sr-actions">
          <button type="button" className="dms-btn dms-btn-outline" onClick={loadData}>
            <RefreshCw size={14} /> Làm mới
          </button>
          <button type="button" className="dms-btn dms-btn-steel" onClick={() => setModalOpen(true)}>
            <Plus size={15} /> Lập Phiếu Thu Hồi / Đổi Trả
          </button>
        </div>
      </div>

      <DmsSectionPanel title="Danh sách Phiếu Đổi Trả Điểm Bán" count={rows.length} noPadding>
        <div className="dms-ledger-table-wrap" style={{ border: 'none' }}>
          {loading ? (
            <div className="sr-empty">Đang tải dữ liệu...</div>
          ) : rows.length === 0 ? (
            <div className="sr-empty">Chưa có phiếu đổi trả điểm bán nào.</div>
          ) : (
            <table className="dms-ledger-table">
              <thead>
                <tr>
                  <th>Mã phiếu</th>
                  <th>Đại lý / Điểm bán</th>
                  <th>Phương án xử lý</th>
                  <th>Chi tiết hàng thu hồi</th>
                  <th className="text-right">Giá trị thu hồi</th>
                  <th>Kho tiếp nhận</th>
                  <th>Trạng thái</th>
                  {canApprove && <th className="text-center">Phê duyệt</th>}
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id}>
                    <td>
                      <code>{r.returnCode}</code>
                      <div className="sr-sub">{new Date(r.createdAt).toLocaleString('vi-VN')}</div>
                    </td>
                    <td>
                      <strong>{r.retailer.name}</strong>
                      <div className="sr-sub">{r.retailer.code} • {r.retailer.phone}</div>
                    </td>
                    <td>
                      <span className={`sr-res ${r.resolutionType === 'EXCHANGE' ? 'blue' : 'purple'}`}>
                        {r.resolutionType === 'EXCHANGE' ? 'Đổi ngang hàng mới' : 'Bù trừ công nợ (AR)'}
                      </span>
                    </td>
                    <td>
                      {r.items.map((it) => (
                        <div key={it.id} className="sr-item">
                          <strong>{it.sku}</strong> ({it.condition}) — Lô <code>{it.lotNumber}</code>:{' '}
                          <strong>
                            {it.qtyBig} {it.unit}
                            {it.qtySmall > 0 ? ` + ${it.qtySmall} ${it.retailUnit}` : ''}
                          </strong>
                        </div>
                      ))}
                      {r.reason && <div className="sr-sub">Lý do: {r.reason}</div>}
                    </td>
                    <td className="text-right"><strong>{formatMoney(r.totalReturnValue)}</strong></td>
                    <td>{r.holdingWarehouse.name}</td>
                    <td>
                      <span className={`sr-st ${String(r.status).toLowerCase()}`}>{r.status}</span>
                    </td>
                    {canApprove && (
                      <td className="text-center">
                        {r.status === 'WAITING_APPROVAL' ? (
                          <div className="sr-row-btns">
                            <button type="button" className="sr-ok" onClick={() => handleApprove(r)}>
                              <CheckCircle2 size={13} /> Duyệt
                            </button>
                            <button type="button" className="sr-no" onClick={() => handleReject(r)}>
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
        <div className="sr-modal-overlay" onClick={closeModal}>
          <div className="sr-modal" onClick={(e) => e.stopPropagation()}>
            <div className="sr-modal-head">
              <h3>
                <RotateCcw size={16} /> Lập Phiếu Thu Hồi / Đổi Trả Điểm Bán
              </h3>
              <button type="button" onClick={closeModal}>
                <X size={18} />
              </button>
            </div>
            <form className="sr-modal-body" onSubmit={handleSubmit}>
              <div className="sr-grid">
                <div className="sr-field sr-span-2">
                  <span>Đại lý / Điểm bán (tìm theo mã hoặc tên đại lý) *</span>
                  <SearchableSelect
                    value={form.retailerId}
                    onChange={(val) => setForm((p) => ({ ...p, retailerId: val }))}
                    placeholder="Gõ mã đại lý (VD: CH-...) hoặc tên cửa hàng..."
                    emptyText="Không tìm thấy đại lý phù hợp"
                    options={retailers.map((r) => ({
                      value: String(r.id),
                      code: r.code,
                      label: r.name,
                      subtitle: [r.phone, r.address].filter(Boolean).join(' • '),
                    }))}
                  />
                </div>

                <label className="sr-field sr-span-2">
                  <span>Phương án xử lý *</span>
                  <select
                    value={form.resolutionType}
                    onChange={(e) => setForm((p) => ({ ...p, resolutionType: e.target.value }))}
                  >
                    <option value="CREDIT_NOTE">Bù trừ giảm công nợ hóa đơn (Credit Note)</option>
                    <option value="EXCHANGE">Đổi ngang sản phẩm mới đạt chuẩn (FEFO từ Kho Bán)</option>
                  </select>
                </label>

                <label className="sr-field">
                  <span>Kho tiếp nhận hàng lỗi *</span>
                  <select
                    value={form.holdingWarehouseId}
                    onChange={(e) => setForm((p) => ({ ...p, holdingWarehouseId: e.target.value }))}
                  >
                    {warehouses.map((w) => (
                      <option key={w.id} value={w.id}>
                        [{w.code}] {w.name} ({w.type})
                      </option>
                    ))}
                  </select>
                </label>

                <label className="sr-field">
                  <span>Tình trạng hàng thu hồi</span>
                  <select
                    value={form.condition}
                    onChange={(e) => setForm((p) => ({ ...p, condition: e.target.value }))}
                  >
                    <option value="DEFECTIVE">Rách vỡ / Hư hỏng (DEFECTIVE)</option>
                    <option value="EXPIRED">Quá hạn sử dụng (EXPIRED)</option>
                  </select>
                </label>

                {form.resolutionType === 'EXCHANGE' && (
                  <label className="sr-field sr-span-2">
                    <span>Kho bán xuất hàng đổi mới *</span>
                    <select
                      value={form.salesWarehouseId}
                      onChange={(e) => setForm((p) => ({ ...p, salesWarehouseId: e.target.value }))}
                    >
                      {warehouses
                        .filter((w) => w.type === 'SALES')
                        .map((w) => (
                          <option key={w.id} value={w.id}>
                            [{w.code}] {w.name}
                          </option>
                        ))}
                    </select>
                  </label>
                )}

                <div className="sr-field sr-span-2">
                  <span>Sản phẩm thu hồi (tìm theo mã SKU hoặc tên sản phẩm) *</span>
                  <SearchableSelect
                    value={form.productId}
                    onChange={(val) => setForm((p) => ({ ...p, productId: val }))}
                    placeholder="Gõ mã SKU (VD: 02OM01001) hoặc tên sản phẩm..."
                    emptyText="Không tìm thấy sản phẩm khớp mã SKU / tên"
                    options={products.map((p) => ({
                      value: String(p.id),
                      code: p.sku,
                      label: p.name,
                      subtitle: `ĐVT: ${p.unit || 'Thùng'}${
                        Number(p.conversionRate) > 1
                          ? ` (1 ${p.unit} = ${p.conversionRate} ${p.retailUnit || 'Lẻ'})`
                          : ''
                      }`,
                    }))}
                  />
                </div>

                <label className="sr-field">
                  <span>Số lô thu hồi</span>
                  <input
                    type="text"
                    value={form.lotNumber}
                    onChange={(e) => setForm((p) => ({ ...p, lotNumber: e.target.value }))}
                    placeholder="VD: LOT-RET-01"
                  />
                </label>

                <label className="sr-field">
                  <span>SL Chẵn (Thùng)</span>
                  <input
                    type="number"
                    min="0"
                    value={form.qtyBig}
                    onChange={(e) => setForm((p) => ({ ...p, qtyBig: e.target.value }))}
                  />
                </label>

                <label className="sr-field">
                  <span>SL Lẻ (Gói/Chai)</span>
                  <input
                    type="number"
                    min="0"
                    value={form.qtySmall}
                    onChange={(e) => setForm((p) => ({ ...p, qtySmall: e.target.value }))}
                  />
                </label>

                <label className="sr-field">
                  <span>Lý do thu hồi</span>
                  <input
                    type="text"
                    value={form.reason}
                    onChange={(e) => setForm((p) => ({ ...p, reason: e.target.value }))}
                    placeholder="VD: Rách thùng khi giao / hết hạn trên kệ..."
                  />
                </label>
              </div>
              <div className="sr-modal-foot">
                <button type="button" className="dms-btn dms-btn-outline" onClick={closeModal}>
                  Hủy
                </button>
                <button type="submit" className="dms-btn dms-btn-steel" disabled={submitting}>
                  {submitting ? 'Đang gửi...' : 'Tạo phiếu chờ duyệt'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
