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
import { getInboundTripDetail, receiveTripGoods } from '../../../services/api';
import { useNotification } from '../../../components/Common/NotificationContext';
import { getActiveDistributorId } from '../../../utils/activeDistributor';
import DmsSectionPanel from '../../../components/DmsUi/DmsSectionPanel';
import '../PurchaseOrderReceive/PurchaseOrderReceivePage.css';

const formatCurrency = (val) => new Intl.NumberFormat('vi-VN').format(val || 0);

const buildInitialTripRows = (trip) => {
  const today = new Date().toISOString().slice(0, 10);
  const defaultExp = new Date();
  defaultExp.setFullYear(defaultExp.getFullYear() + 1);
  const defaultExpStr = defaultExp.toISOString().slice(0, 10);

  return (trip?.items || []).map((it, idx) => ({
    rowKey: `${it.poItemId}-0-${idx}`,
    isSplitRow: false,
    poItemId: it.poItemId,
    poCode: it.poCode || '',
    productName: it.productName || '',
    productSku: it.productSku || '',
    unit: it.unit || 'Thùng',
    unitPrice: Number(it.unitPrice || 0),
    quantityOrdered: Number(it.quantityOrdered || 0),
    quantityReceivedOld: Number(it.quantityReceived || 0),
    quantityRemaining: Number(it.quantityRemaining || 0),
    quantityReceivedNow: Number(it.quantityRemaining || 0) > 0 ? Number(it.quantityRemaining || 0) : 0,
    lotNumber: `LOT-${it.productSku || 'SKU'}-${today.replace(/-/g, '')}`,
    mfgDate: today,
    expDate: defaultExpStr,
    locationCode: 'KHO-A1',
  }));
};

export default function PurchaseTripReceivePage() {
  const { tripId } = useParams();
  const navigate = useNavigate();
  const { notify } = useNotification();

  const [trip, setTrip] = useState(null);
  const [loadingPage, setLoadingPage] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [rows, setRows] = useState([]);
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');

  const fetchTrip = useCallback(async () => {
    setLoadingPage(true);
    setLoadError('');
    try {
      const detail = await getInboundTripDetail(tripId);
      setTrip(detail);
      setRows(buildInitialTripRows(detail));
      setNotes('');
      setSubmitError('');
    } catch (err) {
      setLoadError(err.message || 'Lỗi khi tải chi tiết chuyến xe nhập kho');
    } finally {
      setLoadingPage(false);
    }
  }, [tripId]);

  useEffect(() => {
    Promise.resolve().then(() => fetchTrip());
  }, [fetchTrip]);

  const isCompletedTrip = trip?.status === 'COMPLETED';

  const handleRowChange = (index, field, value) => {
    setRows((prev) => {
      const copy = [...prev];
      copy[index] = { ...copy[index], [field]: value };
      return copy;
    });
  };

  const handleSplitLotRow = (index) => {
    const source = rows[index];
    const today = new Date().toISOString().slice(0, 10);
    const defaultExp = new Date();
    defaultExp.setFullYear(defaultExp.getFullYear() + 1);

    const newRow = {
      ...source,
      rowKey: `${source.poItemId}-split-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      isSplitRow: true,
      quantityReceivedNow: 0,
      lotNumber: `${source.lotNumber}-B`,
      mfgDate: today,
      expDate: defaultExp.toISOString().slice(0, 10),
    };

    setRows((prev) => {
      const next = [...prev];
      next.splice(index + 1, 0, newRow);
      return next;
    });
  };

  const handleRemoveSplitRow = (index) => {
    setRows((prev) => prev.filter((_, i) => i !== index));
  };

  const handleFillAllRemaining = () => {
    setRows((prev) =>
      prev.map((r) => (r.isSplitRow ? r : { ...r, quantityReceivedNow: r.quantityRemaining })),
    );
    setSubmitError('');
  };

  const receivedNowByPoItem = useMemo(() => {
    return rows.reduce((acc, r) => {
      acc[r.poItemId] = (acc[r.poItemId] || 0) + (Number(r.quantityReceivedNow) || 0);
      return acc;
    }, {});
  }, [rows]);

  const summary = useMemo(() => {
    let totalOrdered = 0;
    let totalReceivedOld = 0;
    let totalRemaining = 0;
    let totalReceiveNow = 0;
    let totalReceiveValue = 0;

    rows.forEach((r) => {
      const qtyNow = Math.max(0, Number(r.quantityReceivedNow) || 0);
      totalReceiveNow += qtyNow;
      totalReceiveValue += qtyNow * (Number(r.unitPrice) || 0);
      if (!r.isSplitRow) {
        totalOrdered += Number(r.quantityOrdered || 0);
        totalReceivedOld += Number(r.quantityReceivedOld || 0);
        totalRemaining += Number(r.quantityRemaining || 0);
      }
    });

    const hasOverReceiving = rows.some((r) => {
      if (r.isSplitRow) return false;
      const totalNow = receivedNowByPoItem[r.poItemId] || 0;
      return Number(r.quantityReceivedOld) + totalNow > Number(r.quantityOrdered);
    });

    return {
      totalOrdered,
      totalReceivedOld,
      totalRemaining,
      totalReceiveNow,
      totalReceiveValue,
      hasOverReceiving,
    };
  }, [rows, receivedNowByPoItem]);

  const handleSubmit = async (e) => {
    if (e) e.preventDefault();
    if (!trip || isCompletedTrip) return;

    setSubmitError('');
    const negativeRow = rows.find((r) => Number(r.quantityReceivedNow) < 0);
    if (negativeRow) {
      setSubmitError(
        `Sản phẩm [${negativeRow.productSku}] không được nhập số lượng thực nhận âm.`,
      );
      return;
    }

    const activeRows = rows.filter((r) => Number(r.quantityReceivedNow) > 0);
    if (activeRows.length === 0) {
      setSubmitError('Vui lòng nhập số lượng thực nhận (> 0) cho ít nhất 1 sản phẩm.');
      return;
    }

    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);
    const todayEnd = new Date();
    todayEnd.setHours(23, 59, 59, 999);

    for (const r of activeRows) {
      if (!r.lotNumber || !r.lotNumber.trim()) {
        setSubmitError(`Sản phẩm [${r.productSku}] thiếu Số lô (Batch).`);
        return;
      }
      if (!r.expDate) {
        setSubmitError(`Sản phẩm [${r.productSku}] (Lô ${r.lotNumber}) bắt buộc nhập Hạn sử dụng.`);
        return;
      }
      if (r.mfgDate && new Date(r.mfgDate) > todayEnd) {
        setSubmitError(
          `Sản phẩm [${r.productSku}] (Lô ${r.lotNumber}): Ngày sản xuất không được lớn hơn ngày hiện tại.`,
        );
        return;
      }
      if (new Date(r.expDate) <= todayStart) {
        setSubmitError(
          `Sản phẩm [${r.productSku}] (Lô ${r.lotNumber}): Không được nhập kho lô hàng đã hết hạn sử dụng.`,
        );
        return;
      }
      if (r.mfgDate && r.expDate && new Date(r.expDate) <= new Date(r.mfgDate)) {
        setSubmitError(
          `Sản phẩm [${r.productSku}] (Lô ${r.lotNumber}): Hạn sử dụng phải lớn hơn Ngày sản xuất.`,
        );
        return;
      }
    }

    setSubmitting(true);
    try {
      const payload = {
        distributorId: trip.distributorId || getActiveDistributorId(undefined, { allowAll: false }),
        notes: notes.trim() || null,
        receivedItems: activeRows.map((r) => ({
          poItemId: r.poItemId,
          quantityReceivedNow: Number(r.quantityReceivedNow),
          lotNumber: r.lotNumber.trim(),
          mfgDate: r.mfgDate || null,
          expDate: r.expDate || null,
          locationCode: r.locationCode?.trim() || 'KHO-A1',
        })),
      };

      const res = await receiveTripGoods(trip.id, payload);
      notify.success(res.message || 'Nhập kho thành công!');
      navigate('/purchase/receiving');
    } catch (err) {
      setSubmitError(err.message || 'Lỗi khi nhập kho');
    } finally {
      setSubmitting(false);
    }
  };

  if (loadingPage) {
    return (
      <div className="po-receive-page">
        <div className="po-receive-state-box">Đang tải thông tin phiếu nhập kho...</div>
      </div>
    );
  }

  if (loadError || !trip) {
    return (
      <div className="po-receive-page">
        <div className="po-receive-state-box is-error">
          <AlertCircle size={28} />
          <p>{loadError || 'Không tìm thấy chuyến xe nhập kho'}</p>
          <Link to="/purchase/receiving" className="dms-btn dms-btn-outline">
            <ArrowLeft size={14} /> Quay lại danh sách nhập kho
          </Link>
        </div>
      </div>
    );
  }

  const poCodes = Array.from(
    new Set((trip.items || []).map((it) => it.poCode).filter(Boolean)),
  ).join(', ');

  return (
    <div className="po-receive-page">
      <div className="po-receive-topbar">
        <div className="po-receive-nav">
          <button
            type="button"
            className="dms-btn dms-btn-outline"
            onClick={() => navigate('/purchase/receiving')}
          >
            <ArrowLeft size={14} /> Danh sách nhập kho
          </button>
          <Link to="/purchase/purchase-orders" className="po-receive-list-link">
            Đơn đặt hàng PO
          </Link>
        </div>

        <div className="po-receive-actions">
          {!isCompletedTrip && (
            <>
              <button
                type="button"
                className="dms-btn dms-btn-outline"
                onClick={handleFillAllRemaining}
                disabled={submitting}
              >
                <RotateCcw size={14} /> Điền đủ phần còn lại
              </button>
              <button
                type="button"
                className="dms-btn dms-btn-green"
                onClick={handleSubmit}
                disabled={submitting || summary.totalReceiveNow === 0}
              >
                <PackageCheck size={15} />
                {submitting ? 'Đang cập nhật tồn kho...' : 'Xác nhận Nhập kho'}
              </button>
            </>
          )}
        </div>
      </div>

      <DmsSectionPanel
        title={`Nhận hàng & Nhập kho • ${trip.tripCode}${poCodes ? ` (${poCodes})` : ''}`}
        subtitle={`Ngày giao dự kiến: ${trip.expectedDeliveryDate || 'Chưa đặt'} • Kiểm đếm thực nhận và lưu Lô - Hạn dùng`}
        badge={
          <span
            className={`po-receive-status-badge ${isCompletedTrip ? 'is-completed' : 'is-waiting'}`}
          >
            {isCompletedTrip ? 'Đã hoàn tất nhập kho' : 'Chờ nhập kho'}
          </span>
        }
      >
        <div className="po-receive-meta-grid">
          <div className="po-receive-meta-card">
            <span className="po-receive-meta-label">Mã chuyến / Đơn PO</span>
            <strong className="po-receive-meta-value is-primary">
              {trip.tripCode}
              {poCodes ? ` • ${poCodes}` : ''}
            </strong>
          </div>
          <div className="po-receive-meta-card">
            <span className="po-receive-meta-label">Nhà cung cấp</span>
            <strong className="po-receive-meta-value">
              {trip.supplier?.name || 'Chưa cập nhật'}
            </strong>
          </div>
          <div className="po-receive-meta-card">
            <span className="po-receive-meta-label">Tiến độ nhận hàng</span>
            <strong className="po-receive-meta-value">
              Đã nhận {summary.totalReceivedOld} / {summary.totalOrdered} (Còn {summary.totalRemaining})
            </strong>
          </div>
          <div className="po-receive-meta-card">
            <span className="po-receive-meta-label">Giá trị nhập đợt này</span>
            <strong className="po-receive-meta-value is-primary">
              {formatCurrency(summary.totalReceiveValue)} đ
            </strong>
          </div>
        </div>

        {submitError && (
          <div className="po-receive-error-banner">
            <AlertCircle size={18} />
            <span>{submitError}</span>
          </div>
        )}

        {!isCompletedTrip && summary.hasOverReceiving && (
          <div className="po-receive-warning-banner">
            <AlertTriangle size={18} />
            <div>
              <strong>Cảnh báo vượt số lượng đặt:</strong> Có mặt hàng đang nhập vượt quá số lượng đặt ban đầu. Vui lòng kiểm tra kỹ trước khi xác nhận.
            </div>
          </div>
        )}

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
                  <th className="text-right" style={{ width: '112px' }}>Thực nhận *</th>
                  <th style={{ width: '160px' }}>Số lô (Lot) *</th>
                  <th style={{ width: '132px' }}>Ngày SX</th>
                  <th style={{ width: '132px' }}>Hạn dùng *</th>
                  <th style={{ width: '96px' }}>Vị trí kho</th>
                  <th style={{ width: '115px' }}>Đối chiếu</th>
                  {!isCompletedTrip && <th className="text-center" style={{ width: '64px' }}>Tách lô</th>}
                </tr>
              </thead>
              <tbody>
                {rows.map((row, idx) => {
                  const totalAfter =
                    Number(row.quantityReceivedOld) + (receivedNowByPoItem[row.poItemId] || 0);
                  const diff = totalAfter - Number(row.quantityOrdered);

                  return (
                    <tr key={row.rowKey} className={row.isSplitRow ? 'po-receive-split-row' : ''}>
                      <td className="text-center">{idx + 1}</td>
                      <td>
                        <div className="po-receive-sku-line">
                          <code>{row.productSku}</code>
                          {row.isSplitRow && <span className="po-receive-split-tag">Lô tách</span>}
                        </div>
                        <div className="po-receive-prod-name">{row.productName}</div>
                      </td>
                      <td className="text-center">{row.unit}</td>
                      <td className="text-right" style={{ fontWeight: 600 }}>
                        {row.isSplitRow ? '—' : row.quantityOrdered}
                      </td>
                      <td className="text-right" style={{ color: '#059669', fontWeight: 600 }}>
                        {row.isSplitRow ? '—' : row.quantityReceivedOld}
                      </td>
                      <td
                        className="text-right"
                        style={{
                          color: row.quantityRemaining > 0 ? '#d97706' : '#64748b',
                          fontWeight: 600,
                        }}
                      >
                        {row.isSplitRow ? '—' : row.quantityRemaining}
                      </td>
                      <td>
                        <input
                          type="number"
                          min="0"
                          disabled={isCompletedTrip || submitting}
                          className="po-receive-input is-qty"
                          value={row.quantityReceivedNow}
                          onChange={(e) =>
                            handleRowChange(idx, 'quantityReceivedNow', e.target.value)
                          }
                        />
                      </td>
                      <td>
                        <input
                          type="text"
                          disabled={isCompletedTrip || submitting}
                          className="po-receive-input"
                          placeholder="Số lô..."
                          value={row.lotNumber}
                          onChange={(e) => handleRowChange(idx, 'lotNumber', e.target.value)}
                        />
                      </td>
                      <td>
                        <input
                          type="date"
                          disabled={isCompletedTrip || submitting}
                          className="po-receive-input"
                          value={row.mfgDate}
                          onChange={(e) => handleRowChange(idx, 'mfgDate', e.target.value)}
                        />
                      </td>
                      <td>
                        <input
                          type="date"
                          disabled={isCompletedTrip || submitting}
                          className="po-receive-input"
                          value={row.expDate}
                          onChange={(e) => handleRowChange(idx, 'expDate', e.target.value)}
                        />
                      </td>
                      <td>
                        <input
                          type="text"
                          disabled={isCompletedTrip || submitting}
                          className="po-receive-input"
                          placeholder="KHO-A1"
                          value={row.locationCode}
                          onChange={(e) => handleRowChange(idx, 'locationCode', e.target.value)}
                        />
                      </td>
                      <td>
                        {row.isSplitRow ? (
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
                      {!isCompletedTrip && (
                        <td className="text-center">
                          {row.isSplitRow ? (
                            <button
                              type="button"
                              className="po-receive-lot-btn is-remove"
                              onClick={() => handleRemoveSplitRow(idx)}
                              disabled={submitting}
                              title="Xoá dòng lô tách"
                            >
                              <Trash2 size={14} />
                            </button>
                          ) : (
                            <button
                              type="button"
                              className="po-receive-lot-btn is-add"
                              onClick={() => handleSplitLotRow(idx)}
                              disabled={submitting}
                              title="Tách thêm số lô khác"
                            >
                              <Plus size={14} />
                            </button>
                          )}
                        </td>
                      )}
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
                  <td colSpan={isCompletedTrip ? 5 : 6} />
                </tr>
              </tfoot>
            </table>
          </div>

          {!isCompletedTrip && (
            <div className="po-receive-notes-box">
              <label htmlFor="trip-receive-notes">Ghi chú biên bản nhập kho (tuỳ chọn):</label>
              <input
                id="trip-receive-notes"
                type="text"
                disabled={submitting}
                placeholder="VD: Giao đủ hàng theo chuyến xe..."
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </div>
          )}

          <div className="po-receive-footer">
            <button
              type="button"
              className="dms-btn dms-btn-outline"
              onClick={() => navigate('/purchase/receiving')}
              disabled={submitting}
            >
              <ArrowLeft size={14} /> Quay lại danh sách
            </button>
            {!isCompletedTrip && (
              <button
                type="submit"
                className="dms-btn dms-btn-green"
                disabled={submitting || summary.totalReceiveNow === 0}
              >
                <PackageCheck size={16} />
                {submitting ? 'Đang cập nhật tồn kho...' : 'Xác nhận Nhập kho'}
              </button>
            )}
          </div>
        </form>
      </DmsSectionPanel>
    </div>
  );
}
