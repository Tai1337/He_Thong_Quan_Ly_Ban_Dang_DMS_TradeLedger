import { useState, useEffect, useCallback } from 'react';
import { X, Download, AlertTriangle, CheckCircle, Edit2, Check, RefreshCw } from 'lucide-react';
import { getReportRpt005, updateSalesOrderItemQty, exportReportExcel } from '../../../services/api';
import { useNotification } from '../../../components/Common/NotificationContext';
import './Rpt005Modal.css';

const STOCK_FILTER_LABELS = {
  all: 'Tất cả đơn hàng',
  enough: 'Đơn đủ tồn',
  shortage: 'Đơn thiếu tồn',
};

const STATUS_LABELS = {
  PENDING: 'Chờ duyệt',
  SUBMITTED: 'Chờ phân bổ',
  ALLOCATED: 'Chờ giao',
  SHIPPED: 'Đang giao',
  DELIVERED: 'Đã giao',
  DELIVERY_FAILED: 'Giao thất bại',
  INVOICED: 'Đã lập HĐ',
  PAID: 'Đã đóng',
  CANCELLED: 'Đã huỷ',
};

const Rpt005Modal = ({ isOpen, onClose, appliedFilters = {}, onOrderUpdated }) => {
  const { confirm } = useNotification();
  const initialStockFilter = appliedFilters.stockFilter || 'all';
  const [stockFilter, setStockFilter] = useState(initialStockFilter);
  const [mode, setMode] = useState(() =>
    initialStockFilter === 'shortage' ? 'missing_only' : 'all',
  );
  const [data, setData] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // State phục vụ inline edit số lượng
  const [editingItemId, setEditingItemId] = useState(null);
  const [editQty, setEditQty] = useState('');
  const [editReason, setEditReason] = useState('');
  const [savingItemId, setSavingItemId] = useState(null);

  const fetchReport = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await getReportRpt005({
        ...appliedFilters,
        stockFilter,
        mode,
      });
      setData(res.data || []);
    } catch (err) {
      setError(err.message || 'Lỗi tải dữ liệu báo cáo');
    } finally {
      setLoading(false);
    }
  }, [appliedFilters, stockFilter, mode]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const nextStock = appliedFilters.stockFilter || 'all';
    const nextMode = nextStock === 'shortage' ? 'missing_only' : 'all';
    Promise.resolve().then(() => {
      setStockFilter(nextStock);
      setMode(nextMode);
    });
    return undefined;
  }, [isOpen, appliedFilters.stockFilter]);

  useEffect(() => {
    if (!isOpen) return undefined;
    let active = true;
    Promise.resolve().then(() => {
      if (!active) return;
      setEditingItemId(null);
      fetchReport();
    });
    return () => {
      active = false;
    };
  }, [isOpen, fetchReport]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && !e.defaultPrevented) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const handleStartEdit = (row) => {
    setEditingItemId(row.itemId);
    setEditQty(row.orderQty);
    setEditReason('Kế toán điều chỉnh do thiếu tồn kho');
  };

  const handleSaveEdit = async (row) => {
    const qtyNum = Number(editQty);
    if (isNaN(qtyNum) || qtyNum < 0) {
      alert('Số lượng không hợp lệ (phải từ 0 trở lên)');
      return;
    }

    if (qtyNum === 0) {
      const confirmZero = await confirm({
        title: 'Cắt giảm sản phẩm về 0',
        message: `Sản phẩm "${row.productName}" sẽ được cắt giảm số lượng về 0 (do hết tồn kho). Bạn có chắc chắn muốn lưu?`,
        confirmText: 'Xác nhận lưu',
        variant: 'warning',
      });
      if (!confirmZero) return;
    }

    setSavingItemId(row.itemId);
    try {
      await updateSalesOrderItemQty(row.orderId, row.itemId, {
        newQuantity: qtyNum,
        reason: editReason || (qtyNum === 0 ? 'Cắt giảm về 0 do hết hàng' : 'Điều chỉnh số lượng do thiếu tồn'),
      });
      setSuccessMsg(
        qtyNum === 0
          ? `Đã cắt giảm dòng ${row.sku} về 0 thành công (hết tồn kho)`
          : `Đã cập nhật số lượng dòng ${row.sku} thành ${qtyNum}`,
      );
      setEditingItemId(null);
      await fetchReport();
      if (onOrderUpdated) onOrderUpdated();
    } catch (err) {
      alert(err.message || 'Lỗi khi cập nhật số lượng');
    } finally {
      setSavingItemId(null);
    }
  };

  const handleSelectMode = (nextMode) => {
    setMode(nextMode);
    if (nextMode === 'all' && stockFilter === 'shortage') {
      setStockFilter('all');
    }
  };

  const handleExport = () => {
    exportReportExcel('rpt005', {
      ...appliedFilters,
      stockFilter,
      mode,
    });
  };

  if (!isOpen) return null;

  const stockScopeLabel = STOCK_FILTER_LABELS[stockFilter] || STOCK_FILTER_LABELS.all;

  return (
    <div className="modal-overlay">
      <div className="rpt005-modal-container">
        {/* Header */}
        <div className="rpt005-header">
          <div>
            <h3>RPT005 - Báo cáo đơn hàng thiếu tồn kho</h3>
            <p className="rpt005-sub">
              Đang tổng hợp theo danh sách hiện tại: <strong>{stockScopeLabel}</strong>
            </p>
          </div>
          <button className="btn-close-modal" onClick={onClose}>
            <X size={20} />
          </button>
        </div>

        {/* Toolbar & Mode Selector */}
        <div className="rpt005-toolbar">
          <div className="mode-toggle-group">
            <button
              type="button"
              className={`btn-mode ${mode === 'missing_only' ? 'active' : ''}`}
              onClick={() => handleSelectMode('missing_only')}
            >
              <AlertTriangle size={15} /> Chỉ hàng thiếu tồn
            </button>
            <button
              type="button"
              className={`btn-mode ${mode === 'all' ? 'active' : ''}`}
              onClick={() => handleSelectMode('all')}
            >
              <CheckCircle size={15} /> In tất cả (Cho phép sửa SL)
            </button>
          </div>

          <div className="rpt005-actions">
            <button type="button" className="btn-secondary" onClick={fetchReport} title="Làm mới">
              <RefreshCw size={15} /> Làm mới
            </button>
            <button type="button" className="btn-export-excel" onClick={handleExport}>
              <Download size={15} /> Xuất Excel ({mode === 'missing_only' ? 'Hàng thiếu' : 'Tất cả'})
            </button>
          </div>
        </div>

        {successMsg && <div className="rpt005-alert-success">{successMsg}</div>}

        {error && <div className="rpt005-alert-error">{error}</div>}

        {/* Table Content */}
        <div className="rpt005-table-wrap">
          {loading ? (
            <div className="rpt005-loading">Đang tổng hợp dữ liệu báo cáo...</div>
          ) : data.length === 0 ? (
            <div className="rpt005-empty">
              {mode === 'missing_only'
                ? `Không có dòng hàng nào thiếu tồn kho trong danh sách "${stockScopeLabel}".`
                : `Không tìm thấy dòng hàng nào trong danh sách "${stockScopeLabel}".`}
            </div>
          ) : (
            <table className="rpt005-table">
              <thead>
                <tr>
                  <th>Mã đơn</th>
                  <th>Ngày đặt</th>
                  <th>Khách hàng</th>
                  <th>Mã SKU</th>
                  <th>Tên sản phẩm</th>
                  <th>ĐVT</th>
                  <th style={{ textAlign: 'right' }}>Số lượng đặt</th>
                  <th style={{ textAlign: 'right' }}>Tồn khả dụng</th>
                  <th style={{ textAlign: 'right' }}>Thiếu tồn</th>
                  <th style={{ textAlign: 'center' }}>Trạng thái đơn</th>
                  <th style={{ textAlign: 'center' }}>Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {data.map((row) => {
                  const isEditing = editingItemId === row.itemId;
                  return (
                    <tr key={row.itemId} className={row.isShortage ? 'shortage-row' : ''}>
                      <td style={{ fontWeight: 600 }}>{row.orderCode}</td>
                      <td>{row.orderDate}</td>
                      <td>
                        <div style={{ fontWeight: 500 }}>{row.retailerName}</div>
                        <div style={{ fontSize: '11px', color: '#64748b' }}>[{row.retailerCode}]</div>
                      </td>
                      <td>
                        <code>{row.sku}</code>
                      </td>
                      <td className="rpt005-product-name col-name">{row.productName}</td>
                      <td>{row.unit}</td>
                      <td style={{ textAlign: 'right' }}>
                        {isEditing ? (
                          <input
                            type="number"
                            className="inline-qty-input"
                            value={editQty}
                            onChange={(e) => setEditQty(e.target.value)}
                            min="0"
                            autoFocus
                          />
                        ) : (
                          <span style={{ fontWeight: 600, color: row.isShortage ? '#dc2626' : '#1e293b' }}>
                            {row.orderQty}
                          </span>
                        )}
                      </td>
                      <td style={{ textAlign: 'right', fontWeight: 500, color: '#059669' }}>
                        {row.availableQty}
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        {row.shortageQty > 0 ? (
                          <span className="badge-shortage">-{row.shortageQty}</span>
                        ) : (
                          <span style={{ color: '#64748b' }}>-</span>
                        )}
                      </td>
                      <td style={{ textAlign: 'center' }}>
                        <span className={`status-badge ${row.status.toLowerCase()}`}>
                          {STATUS_LABELS[row.status] || row.status}
                        </span>
                      </td>
                      <td style={{ textAlign: 'center' }}>
                        {row.status === 'PENDING' ? (
                          isEditing ? (
                            <div style={{ display: 'flex', gap: '6px', justifyContent: 'center' }}>
                              <button
                                type="button"
                                className="btn-save-inline"
                                onClick={() => handleSaveEdit(row)}
                                disabled={savingItemId === row.itemId}
                                title="Lưu số lượng"
                              >
                                <Check size={14} /> Lưu
                              </button>
                              <button
                                type="button"
                                className="btn-cancel-inline"
                                onClick={() => setEditingItemId(null)}
                                title="Huỷ"
                              >
                                <X size={14} />
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              className="btn-edit-inline"
                              onClick={() => handleStartEdit(row)}
                              title="Sửa số lượng đặt"
                            >
                              <Edit2 size={13} /> Sửa SL
                            </button>
                          )
                        ) : (
                          <span style={{ fontSize: '11px', color: '#94a3b8' }}>Không thể sửa</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>

        {/* Footer info */}
        <div className="rpt005-footer">
          <div style={{ fontSize: '13px', color: '#64748b' }}>
            Hiển thị <strong>{data.length}</strong> dòng hàng | Phát hiện{' '}
            <strong>{data.filter((r) => r.isShortage).length}</strong> dòng thiếu tồn kho
          </div>
          <button type="button" className="btn-secondary" onClick={onClose}>
            Đóng
          </button>
        </div>
      </div>
    </div>
  );
};

export default Rpt005Modal;
