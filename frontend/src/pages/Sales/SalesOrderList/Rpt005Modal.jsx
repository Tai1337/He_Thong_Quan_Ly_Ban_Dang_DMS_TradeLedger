import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  X,
  Download,
  AlertTriangle,
  CheckCircle,
  Edit2,
  Check,
  RefreshCw,
  Search,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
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

const PAGE_SIZE = 50;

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

  // Tìm nhanh & phân trang nhẹ phía client để bảng không giật khi có nhiều dòng
  const [quickSearch, setQuickSearch] = useState('');
  const [page, setPage] = useState(1);

  // State phục vụ inline edit số lượng
  const [editingItemId, setEditingItemId] = useState(null);
  const [editQty, setEditQty] = useState('');
  const [editReason, setEditReason] = useState('');
  const [savingItemId, setSavingItemId] = useState(null);

  const requestIdRef = useRef(0);
  const prevOpenRef = useRef(false);

  const fetchReport = useCallback(
    async (targetStockFilter = stockFilter, targetMode = mode) => {
      const reqId = ++requestIdRef.current;
      setLoading(true);
      setError('');
      try {
        const res = await getReportRpt005({
          ...appliedFilters,
          stockFilter: targetStockFilter,
          mode: targetMode,
        });
        if (reqId !== requestIdRef.current) return;
        setData(res.data || []);
        setPage(1);
      } catch (err) {
        if (reqId !== requestIdRef.current) return;
        setError(err.message || 'Lỗi tải dữ liệu báo cáo');
      } finally {
        if (reqId === requestIdRef.current) {
          setLoading(false);
        }
      }
    },
    [appliedFilters, stockFilter, mode],
  );

  // Chỉ gọi 1 lần API khi mở modal (đồng bộ stockFilter/mode trước khi fetch, tránh double-fetch)
  useEffect(() => {
    if (!isOpen) {
      prevOpenRef.current = false;
      return undefined;
    }

    const justOpened = !prevOpenRef.current;
    prevOpenRef.current = true;
    const nextStock = appliedFilters.stockFilter || 'all';
    const nextMode = nextStock === 'shortage' ? 'missing_only' : 'all';

    let active = true;
    Promise.resolve().then(() => {
      if (!active) return;
      setEditingItemId(null);
      if (justOpened) {
        setQuickSearch('');
        setPage(1);
        setStockFilter(nextStock);
        setMode(nextMode);
        fetchReport(nextStock, nextMode);
      }
    });

    return () => {
      active = false;
    };
  }, [isOpen, appliedFilters.stockFilter, fetchReport]);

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

  const filteredData = useMemo(() => {
    const q = quickSearch.trim().toLowerCase();
    if (!q) return data;
    return data.filter(
      (row) =>
        String(row.orderCode || '').toLowerCase().includes(q) ||
        String(row.sku || '').toLowerCase().includes(q) ||
        String(row.productName || '').toLowerCase().includes(q) ||
        String(row.retailerName || '').toLowerCase().includes(q) ||
        String(row.retailerCode || '').toLowerCase().includes(q),
    );
  }, [data, quickSearch]);

  const shortageCount = useMemo(
    () => filteredData.reduce((acc, r) => acc + (r.isShortage ? 1 : 0), 0),
    [filteredData],
  );

  const totalPages = Math.max(1, Math.ceil(filteredData.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);

  const pagedData = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredData.slice(start, start + PAGE_SIZE);
  }, [filteredData, safePage]);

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
      await fetchReport(stockFilter, mode);
      if (onOrderUpdated) onOrderUpdated();
    } catch (err) {
      alert(err.message || 'Lỗi khi cập nhật số lượng');
    } finally {
      setSavingItemId(null);
    }
  };

  const handleSelectMode = (nextMode) => {
    const nextStock = nextMode === 'all' && stockFilter === 'shortage' ? 'all' : stockFilter;
    setMode(nextMode);
    setStockFilter(nextStock);
    setPage(1);
    setEditingItemId(null);
    fetchReport(nextStock, nextMode);
  };

  const handleQuickSearchChange = (e) => {
    setQuickSearch(e.target.value);
    setPage(1);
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
  const isInitialLoading = loading && data.length === 0;
  const isRefreshing = loading && data.length > 0;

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

          <div className="rpt005-search-box">
            <Search size={14} />
            <input
              type="text"
              value={quickSearch}
              onChange={handleQuickSearchChange}
              placeholder="Tìm nhanh mã đơn, SKU, sản phẩm, đại lý..."
            />
            {quickSearch && (
              <button
                type="button"
                className="rpt005-search-clear"
                onClick={() => {
                  setQuickSearch('');
                  setPage(1);
                }}
                title="Xoá tìm kiếm"
              >
                <X size={13} />
              </button>
            )}
          </div>

          <div className="rpt005-actions">
            <button
              type="button"
              className="btn-secondary"
              onClick={() => fetchReport(stockFilter, mode)}
              disabled={loading}
              title="Làm mới"
            >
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
        <div className={`rpt005-table-wrap ${isRefreshing ? 'rpt005-refreshing' : ''}`}>
          {isInitialLoading ? (
            <div className="rpt005-loading">Đang tổng hợp dữ liệu báo cáo...</div>
          ) : filteredData.length === 0 ? (
            <div className="rpt005-empty">
              {quickSearch.trim()
                ? `Không tìm thấy dòng hàng khớp từ khoá "${quickSearch.trim()}".`
                : mode === 'missing_only'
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
                {pagedData.map((row) => {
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
                      <td style={{ maxWidth: '220px' }}>{row.productName}</td>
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

        {/* Footer info & Pagination */}
        <div className="rpt005-footer">
          <div className="rpt005-footer-stats">
            Hiển thị <strong>{pagedData.length}</strong> / <strong>{filteredData.length}</strong> dòng hàng
            {isRefreshing && <span className="rpt005-refreshing-pill">Đang cập nhật...</span>}
            <span>
              | Phát hiện <strong>{shortageCount}</strong> dòng thiếu tồn kho
            </span>
          </div>

          <div className="rpt005-footer-right">
            {totalPages > 1 && (
              <div className="rpt005-pagination">
                <button
                  type="button"
                  className="rpt005-page-btn"
                  disabled={safePage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  title="Trang trước"
                >
                  <ChevronLeft size={14} />
                </button>
                <span>
                  Trang <strong>{safePage}</strong> / {totalPages}
                </span>
                <button
                  type="button"
                  className="rpt005-page-btn"
                  disabled={safePage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  title="Trang sau"
                >
                  <ChevronRight size={14} />
                </button>
              </div>
            )}
            <button type="button" className="btn-secondary" onClick={onClose}>
              Đóng
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Rpt005Modal;
