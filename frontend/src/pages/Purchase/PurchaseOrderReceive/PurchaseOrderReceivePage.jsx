import { useState, useEffect, useCallback, useMemo } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import {
  ArrowLeft,
  PackageCheck,
  AlertTriangle,
  CheckCircle2,
  AlertCircle,
  Plus,
  Trash2,
  RotateCcw,
} from 'lucide-react';
import { getPurchaseOrderById, receiveGoodsPurchaseOrder } from '../../../services/api';
import { useNotification } from '../../../components/Common/NotificationContext';
import { getActiveDistributorId } from '../../../utils/activeDistributor';
import DmsSectionPanel from '../../../components/DmsUi/DmsSectionPanel';
import './PurchaseOrderReceivePage.css';

const STATUS_META = {
  DRAFT: { label: 'Bản nháp', className: 'is-draft' },
  PENDING_APPROVAL: { label: 'Chờ Admin duyệt', className: 'is-waiting' },
  WAITING_RECEIVE: { label: 'Chờ nhận hàng', className: 'is-waiting' },
  PARTIALLY_RECEIVED: { label: 'Đã nhận một phần', className: 'is-partial' },
  COMPLETED: { label: 'Hoàn tất nhập kho', className: 'is-completed' },
  REJECTED: { label: 'Không duyệt', className: 'is-cancelled' },
  CANCELLED: { label: 'Đã huỷ', className: 'is-cancelled' },
};

const buildInitialReceiveRows = (order) => {
  const todayStr = new Date().toISOString().slice(0, 10);
  const nextYear = new Date();
  nextYear.setFullYear(nextYear.getFullYear() + 1);
  const expStr = nextYear.toISOString().slice(0, 10);

  return (order?.items || []).map((item, idx) => {
    const qtyOrdered = Number(item.quantity || 0);
    const qtyReceivedOld = Number(item.quantityReceived || 0);
    const remaining = Math.max(0, qtyOrdered - qtyReceivedOld);
    const sku = item.product?.sku || '';
    return {
      rowKey: `${item.id}-0-${idx}`,
      isSplitRow: false,
      itemId: item.id,
      sku,
      name: item.product?.name || '',
      unit: item.product?.unit || 'Thùng',
      quantityOrdered: qtyOrdered,
      quantityReceivedOld: qtyReceivedOld,
      quantityRemaining: remaining,
      quantityReceiveNow: remaining,
      lotNumber: `LOT-${sku || 'SKU'}-${todayStr.replace(/-/g, '')}`,
      manufactureDate: todayStr,
      expiryDate: expStr,
      locationCode: 'KHO-A1',
    };
  });
};

export default function PurchaseOrderReceivePage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { notify } = useNotification();

  const [order, setOrder] = useState(null);
  const [loadingPage, setLoadingPage] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [itemsData, setItemsData] = useState([]);
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');

  const fetchOrder = useCallback(async () => {
    setLoadingPage(true);
    setLoadError('');
    try {
      const data = await getPurchaseOrderById(id);
      setOrder(data);
      setItemsData(buildInitialReceiveRows(data));
      setNotes('');
      setSubmitError('');
    } catch (err) {
      setLoadError(err.message || 'Không thể tải thông tin đơn đặt hàng (PO)');
    } finally {
      setLoadingPage(false);
    }
  }, [id]);

  useEffect(() => {
    Promise.resolve().then(() => fetchOrder());
  }, [fetchOrder]);

  const handleFieldChange = (index, field, value) => {
    setItemsData((prev) => {
      const next = [...prev];
      next[index] = { ...next[index], [field]: value };
      return next;
    });
  };

  const handleSplitLot = (index) => {
    const src = itemsData[index];
    const todayStr = new Date().toISOString().slice(0, 10);
    const nextYear = new Date();
    nextYear.setFullYear(nextYear.getFullYear() + 1);

    const splitRow = {
      ...src,
      rowKey: `${src.itemId}-split-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      isSplitRow: true,
      quantityReceiveNow: 0,
      lotNumber: `${src.lotNumber}-B`,
      manufactureDate: todayStr,
      expiryDate: nextYear.toISOString().slice(0, 10),
    };

    setItemsData((prev) => {
      const next = [...prev];
      next.splice(index + 1, 0, splitRow);
      return next;
    });
  };

  const handleRemoveSplit = (index) => {
    setItemsData((prev) => prev.filter((_, i) => i !== index));
  };

  const handleResetToRemaining = () => {
    if (!order) return;
    setItemsData(buildInitialReceiveRows(order));
    setSubmitError('');
  };

  const receivedNowByItemId = useMemo(() => {
    return itemsData.reduce((acc, row) => {
      acc[row.itemId] = (acc[row.itemId] || 0) + (Number(row.quantityReceiveNow) || 0);
      return acc;
    }, {});
  }, [itemsData]);

  const summary = useMemo(() => {
    let totalOrdered = 0;
    let totalReceivedOld = 0;
    let totalRemaining = 0;
    let totalReceiveNow = 0;

    itemsData.forEach((row) => {
      totalReceiveNow += Math.max(0, Number(row.quantityReceiveNow) || 0);
      if (!row.isSplitRow) {
        totalOrdered += Number(row.quantityOrdered || 0);
        totalReceivedOld += Number(row.quantityReceivedOld || 0);
        totalRemaining += Number(row.quantityRemaining || 0);
      }
    });

    const hasDiscrepancy = itemsData.some((row) => {
      if (row.isSplitRow) return false;
      const totalWillReceive = Number(row.quantityReceivedOld) + (receivedNowByItemId[row.itemId] || 0);
      return totalWillReceive !== Number(row.quantityOrdered);
    });

    return {
      totalOrdered,
      totalReceivedOld,
      totalRemaining,
      totalReceiveNow,
      hasDiscrepancy,
    };
  }, [itemsData, receivedNowByItemId]);

  const canReceive =
    order && (order.status === 'WAITING_RECEIVE' || order.status === 'PARTIALLY_RECEIVED');

  const handleSubmit = async (e) => {
    if (e) e.preventDefault();
    if (!order || !canReceive) return;

    setSubmitError('');
    const negativeRow = itemsData.find((i) => Number(i.quantityReceiveNow) < 0);
    if (negativeRow) {
      setSubmitError(
        `Mặt hàng [${negativeRow.sku}] không được nhập số lượng thực nhận âm.`,
      );
      return;
    }

    const validItems = itemsData.filter((i) => Number(i.quantityReceiveNow) > 0);
    if (validItems.length === 0) {
      setSubmitError('Vui lòng nhập số lượng nhận > 0 cho ít nhất 1 mặt hàng.');
      return;
    }

    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);
    const todayEnd = new Date();
    todayEnd.setHours(23, 59, 59, 999);

    for (const itm of validItems) {
      if (!itm.lotNumber || !itm.lotNumber.trim()) {
        setSubmitError(`Mặt hàng [${itm.sku}] thiếu thông tin số lô.`);
        return;
      }
      if (!itm.expiryDate) {
        setSubmitError(`Mặt hàng [${itm.sku}] (Lô ${itm.lotNumber}) bắt buộc nhập Hạn sử dụng.`);
        return;
      }
      if (itm.manufactureDate && new Date(itm.manufactureDate) > todayEnd) {
        setSubmitError(
          `Mặt hàng [${itm.sku}] (Lô ${itm.lotNumber}): Ngày sản xuất không được lớn hơn ngày hiện tại.`,
        );
        return;
      }
      if (new Date(itm.expiryDate) <= todayStart) {
        setSubmitError(
          `Mặt hàng [${itm.sku}] (Lô ${itm.lotNumber}): Không được nhập kho lô hàng đã hết hạn sử dụng.`,
        );
        return;
      }
      if (
        itm.manufactureDate &&
        itm.expiryDate &&
        new Date(itm.expiryDate) <= new Date(itm.manufactureDate)
      ) {
        setSubmitError(
          `Mặt hàng [${itm.sku}] (Lô ${itm.lotNumber}): Hạn sử dụng phải lớn hơn Ngày sản xuất.`,
        );
        return;
      }
    }

    setSubmitting(true);
    try {
      const payload = {
        distributorId: order.distributorId || getActiveDistributorId(undefined, { allowAll: false }),
        notes: notes.trim(),
        items: validItems.map((i) => ({
          itemId: i.itemId,
          quantityReceived: Number(i.quantityReceiveNow),
          lotNumber: i.lotNumber.trim(),
          manufactureDate: i.manufactureDate || null,
          expiryDate: i.expiryDate || null,
          locationCode: i.locationCode?.trim() || 'KHO-A1',
        })),
      };

      await receiveGoodsPurchaseOrder(order.id, payload);
      notify.success(`Đã nhập kho cho đơn ${order.poCode} thành công!`);
      navigate(`/purchase/purchase-orders/${order.id}`);
    } catch (err) {
      setSubmitError(err.message || 'Lỗi khi ghi nhận nhập kho.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loadingPage) {
    return (
      <div className="po-receive-page">
        <div className="po-receive-state-box">Đang tải thông tin phiếu nhận hàng PO...</div>
      </div>
    );
  }

  if (loadError || !order) {
    return (
      <div className="po-receive-page">
        <div className="po-receive-state-box is-error">
          <AlertCircle size={28} />
          <p>{loadError || 'Không tìm thấy đơn đặt hàng mua (PO)'}</p>
          <Link to="/purchase/purchase-orders" className="dms-btn dms-btn-outline">
            <ArrowLeft size={14} /> Quay lại danh sách PO
          </Link>
        </div>
      </div>
    );
  }

  const statusInfo = STATUS_META[order.status] || { label: order.status, className: '' };

  return (
    <div className="po-receive-page">
      {/* 1. Top Bar & Actions */}
      <div className="po-receive-topbar">
        <div className="po-receive-nav">
          <button
            type="button"
            className="dms-btn dms-btn-outline"
            onClick={() => navigate(`/purchase/purchase-orders/${order.id}`)}
          >
            <ArrowLeft size={14} /> Chi tiết PO
          </button>
          <Link to="/purchase/purchase-orders" className="po-receive-list-link">
            Danh sách PO
          </Link>
        </div>

        <div className="po-receive-actions">
          {canReceive && (
            <>
              <button
                type="button"
                className="dms-btn dms-btn-outline"
                onClick={handleResetToRemaining}
                disabled={submitting}
              >
                <RotateCcw size={14} /> Nhận đủ phần còn lại
              </button>
              <button
                type="button"
                className="dms-btn dms-btn-green"
                onClick={handleSubmit}
                disabled={submitting}
              >
                <PackageCheck size={15} />
                {submitting ? 'Đang nhập kho...' : 'Xác nhận Nhập kho & Lưu lô'}
              </button>
            </>
          )}
        </div>
      </div>

      {/* 2. Page Heading & Info Cards */}
      <DmsSectionPanel
        title={`Nhận hàng & Nhập kho theo Lô • ${order.poCode}`}
        subtitle="Đối chiếu số lượng thực nhận với đơn đặt hàng (PO), ghi nhận số lô, NSX/HSD và vị trí lưu kho"
        badge={
          <span className={`po-receive-status-badge ${statusInfo.className}`}>
            {statusInfo.label}
          </span>
        }
      >
        <div className="po-receive-meta-grid">
          <div className="po-receive-meta-card">
            <span className="po-receive-meta-label">Mã đơn PO</span>
            <strong className="po-receive-meta-value is-primary">{order.poCode}</strong>
          </div>
          <div className="po-receive-meta-card">
            <span className="po-receive-meta-label">Nhà cung cấp</span>
            <strong className="po-receive-meta-value">
              {order.supplier?.name || 'Chưa cập nhật'}
            </strong>
          </div>
          <div className="po-receive-meta-card">
            <span className="po-receive-meta-label">Kho nhận hàng</span>
            <strong className="po-receive-meta-value">
              {order.warehouse?.name || 'Kho chính'}
            </strong>
          </div>
          <div className="po-receive-meta-card">
            <span className="po-receive-meta-label">Tiến độ nhận hàng</span>
            <strong className="po-receive-meta-value">
              Đã nhận {summary.totalReceivedOld} / {summary.totalOrdered} (Còn {summary.totalRemaining})
            </strong>
          </div>
        </div>

        {!canReceive && (
          <div className="po-receive-blocked-banner">
            <AlertCircle size={18} />
            <div>
              Đơn hàng này đang ở trạng thái <strong>{statusInfo.label}</strong> nên không thể thực hiện nhận hàng nhập kho.
            </div>
          </div>
        )}

        {submitError && (
          <div className="po-receive-error-banner">
            <AlertCircle size={18} />
            <span>{submitError}</span>
          </div>
        )}

        {canReceive && summary.hasDiscrepancy && (
          <div className="po-receive-warning-banner">
            <AlertTriangle size={18} />
            <div>
              <strong>Lưu ý chênh lệch số lượng:</strong> Tổng số lượng dự kiến nhận đang khác với số lượng đặt ban đầu (thiếu hoặc thừa). Vui lòng kiểm tra kỹ hoặc ghi chú lý do bên dưới.
            </div>
          </div>
        )}

        {/* 3. Items Table */}
        <form onSubmit={handleSubmit}>
          <div className="dms-ledger-table-wrap po-receive-table-wrap">
            <table className="dms-ledger-table po-receive-table">
              <thead>
                <tr>
                  <th className="text-center" style={{ width: '44px' }}>STT</th>
                  <th>Sản phẩm</th>
                  <th className="text-center" style={{ width: '70px' }}>ĐVT</th>
                  <th className="text-right" style={{ width: '76px' }}>Đã đặt</th>
                  <th className="text-right" style={{ width: '76px' }}>Đã nhận</th>
                  <th className="text-right" style={{ width: '76px' }}>Còn lại</th>
                  <th className="text-right" style={{ width: '112px' }}>SL nhận *</th>
                  <th style={{ width: '160px' }}>Số lô (Batch) *</th>
                  <th style={{ width: '132px' }}>Ngày SX</th>
                  <th style={{ width: '132px' }}>Hạn SD</th>
                  <th style={{ width: '96px' }}>Vị trí kho</th>
                  <th style={{ width: '115px' }}>Đối chiếu</th>
                  <th className="text-center" style={{ width: '64px' }}>Tách lô</th>
                </tr>
              </thead>
              <tbody>
                {itemsData.map((item, idx) => {
                  const totalAfter =
                    Number(item.quantityReceivedOld) + (receivedNowByItemId[item.itemId] || 0);
                  const diff = totalAfter - Number(item.quantityOrdered);

                  return (
                    <tr key={item.rowKey} className={item.isSplitRow ? 'po-receive-split-row' : ''}>
                      <td className="text-center">{idx + 1}</td>
                      <td>
                        <div className="po-receive-sku-line">
                          <code>{item.sku}</code>
                          {item.isSplitRow && <span className="po-receive-split-tag">Lô tách</span>}
                        </div>
                        <div className="po-receive-prod-name">{item.name}</div>
                      </td>
                      <td className="text-center">{item.unit}</td>
                      <td className="text-right" style={{ fontWeight: 600 }}>
                        {item.isSplitRow ? '—' : item.quantityOrdered}
                      </td>
                      <td className="text-right" style={{ color: '#059669', fontWeight: 600 }}>
                        {item.isSplitRow ? '—' : item.quantityReceivedOld}
                      </td>
                      <td
                        className="text-right"
                        style={{
                          color: item.quantityRemaining > 0 ? '#d97706' : '#64748b',
                          fontWeight: 600,
                        }}
                      >
                        {item.isSplitRow ? '—' : item.quantityRemaining}
                      </td>
                      <td>
                        <input
                          type="number"
                          min="0"
                          disabled={!canReceive || submitting}
                          className="po-receive-input is-qty"
                          value={item.quantityReceiveNow}
                          onChange={(e) =>
                            handleFieldChange(idx, 'quantityReceiveNow', e.target.value)
                          }
                        />
                      </td>
                      <td>
                        <input
                          type="text"
                          disabled={!canReceive || submitting}
                          className="po-receive-input"
                          placeholder="Số lô..."
                          value={item.lotNumber}
                          onChange={(e) => handleFieldChange(idx, 'lotNumber', e.target.value)}
                        />
                      </td>
                      <td>
                        <input
                          type="date"
                          disabled={!canReceive || submitting}
                          className="po-receive-input"
                          value={item.manufactureDate}
                          onChange={(e) =>
                            handleFieldChange(idx, 'manufactureDate', e.target.value)
                          }
                        />
                      </td>
                      <td>
                        <input
                          type="date"
                          disabled={!canReceive || submitting}
                          className="po-receive-input"
                          value={item.expiryDate}
                          onChange={(e) => handleFieldChange(idx, 'expiryDate', e.target.value)}
                        />
                      </td>
                      <td>
                        <input
                          type="text"
                          disabled={!canReceive || submitting}
                          className="po-receive-input"
                          placeholder="KHO-A1"
                          value={item.locationCode}
                          onChange={(e) => handleFieldChange(idx, 'locationCode', e.target.value)}
                        />
                      </td>
                      <td>
                        {item.isSplitRow ? (
                          <span className="po-receive-split-note">Gộp dòng trên</span>
                        ) : diff === 0 ? (
                          <span className="po-diff-badge is-exact">
                            <CheckCircle2 size={12} /> Đủ ({totalAfter})
                          </span>
                        ) : diff > 0 ? (
                          <span className="po-diff-badge is-excess">
                            <AlertTriangle size={12} /> Thừa +{diff}
                          </span>
                        ) : (
                          <span className="po-diff-badge is-shortage">
                            Thiếu {Math.abs(diff)}
                          </span>
                        )}
                      </td>
                      <td className="text-center">
                        {item.isSplitRow ? (
                          <button
                            type="button"
                            className="po-receive-lot-btn is-remove"
                            onClick={() => handleRemoveSplit(idx)}
                            disabled={!canReceive || submitting}
                            title="Xoá dòng lô tách"
                          >
                            <Trash2 size={14} />
                          </button>
                        ) : (
                          <button
                            type="button"
                            className="po-receive-lot-btn is-add"
                            onClick={() => handleSplitLot(idx)}
                            disabled={!canReceive || submitting}
                            title="Tách thêm số lô khác cho sản phẩm này"
                          >
                            <Plus size={14} />
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr>
                  <td colSpan={3} className="text-right">
                    Tổng cộng:
                  </td>
                  <td className="text-right">{summary.totalOrdered}</td>
                  <td className="text-right" style={{ color: '#059669' }}>
                    {summary.totalReceivedOld}
                  </td>
                  <td className="text-right" style={{ color: '#d97706' }}>
                    {summary.totalRemaining}
                  </td>
                  <td className="text-right" style={{ color: '#0066da', fontWeight: 700 }}>
                    {summary.totalReceiveNow}
                  </td>
                  <td colSpan={6} />
                </tr>
              </tfoot>
            </table>
          </div>

          {/* 4. Notes & Footer Submit */}
          <div className="po-receive-notes-box">
            <label htmlFor="po-receive-notes">
              Ghi chú đợt nhận hàng / Lý do chênh lệch (nếu có):
            </label>
            <input
              id="po-receive-notes"
              type="text"
              disabled={!canReceive || submitting}
              placeholder="VD: Giao đủ đợt 1, hoặc giao thiếu 5 thùng hẹn bổ sung ở đợt sau..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>

          <div className="po-receive-footer">
            <button
              type="button"
              className="dms-btn dms-btn-outline"
              onClick={() => navigate(`/purchase/purchase-orders/${order.id}`)}
              disabled={submitting}
            >
              <ArrowLeft size={14} /> Huỷ & Quay lại
            </button>
            {canReceive && (
              <button
                type="submit"
                className="dms-btn dms-btn-green"
                disabled={submitting}
              >
                <PackageCheck size={16} />
                {submitting ? 'Đang nhập kho...' : 'Xác nhận Nhập kho & Lưu lô'}
              </button>
            )}
          </div>
        </form>
      </DmsSectionPanel>
    </div>
  );
}
