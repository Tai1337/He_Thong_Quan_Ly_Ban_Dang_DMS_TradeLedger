import { useState, useEffect, useCallback } from 'react';
import {
  Search,
  Download,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
  Eye,
  X,
  AlertCircle,
} from 'lucide-react';
import {
  getInventoryTransactions,
  exportInventoryTransactions,
  getWarehouses,
} from '../../../services/api';
import { getActiveDistributorId } from '../../../utils/activeDistributor';
import { useEscapeKey } from '../../../hooks/useEscapeKey';
import DmsSectionPanel from '../../../components/DmsUi/DmsSectionPanel';
import './InventoryTransactions.css';

const REFERENCE_LABELS = {
  PURCHASE_ORDER: 'Nhập mua hàng NCC',
  SALES_ORDER: 'Xuất kho bán hàng',
  INVENTORY_COUNT: 'Cân đối kiểm kê',
  INVENTORY_ADJUSTMENT: 'Điều chỉnh kho',
  STOCK_TRANSFER: 'Điều chuyển kho',
  SALES_RETURN: 'Đổi trả điểm bán',
  PURCHASE_RETURN: 'Trả hàng NCC',
};

const getReferenceLabel = (type) => REFERENCE_LABELS[type] || type || 'Thủ công';

export default function InventoryTransactions() {
  const [warehouses, setWarehouses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [transactions, setTransactions] = useState([]);
  const [summary, setSummary] = useState({
    totalTransactions: 0,
    totalInQty: 0,
    totalInCount: 0,
    totalOutQty: 0,
    totalOutCount: 0,
  });

  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(25);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  const [warehouseId, setWarehouseId] = useState('');
  const [direction, setDirection] = useState('');
  const [referenceType, setReferenceType] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [datePreset, setDatePreset] = useState('ALL');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [activeDistributorId, setActiveDistributorId] = useState(() => getActiveDistributorId());

  const [selectedTxn, setSelectedTxn] = useState(null);
  const closeTxnModal = useCallback(() => {
    setSelectedTxn(null);
  }, []);
  useEscapeKey(Boolean(selectedTxn), closeTxnModal);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchTerm);
      setPage(1);
    }, 350);
    return () => clearTimeout(timer);
  }, [searchTerm]);

  useEffect(() => {
    const onDistributorChanged = (event) => {
      setWarehouseId('');
      setPage(1);
      setActiveDistributorId(event?.detail?.distributorId || getActiveDistributorId());
    };
    window.addEventListener('dms:distributor-changed', onDistributorChanged);
    return () => window.removeEventListener('dms:distributor-changed', onDistributorChanged);
  }, []);

  useEffect(() => {
    getWarehouses(activeDistributorId)
      .then((data) => setWarehouses(Array.isArray(data) ? data : data.data || []))
      .catch((err) => console.error('Lỗi tải danh sách kho:', err));
  }, [activeDistributorId]);

  const applyDatePreset = (preset) => {
    setDatePreset(preset);
    setPage(1);
    const now = new Date();

    if (preset === 'TODAY') {
      const todayStr = now.toISOString().slice(0, 10);
      setFromDate(todayStr);
      setToDate(todayStr);
    } else if (preset === '7DAYS') {
      const past7 = new Date();
      past7.setDate(past7.getDate() - 7);
      setFromDate(past7.toISOString().slice(0, 10));
      setToDate(now.toISOString().slice(0, 10));
    } else if (preset === 'THIS_MONTH') {
      const firstDay = new Date(now.getFullYear(), now.getMonth(), 1);
      setFromDate(firstDay.toISOString().slice(0, 10));
      setToDate(now.toISOString().slice(0, 10));
    } else if (preset === 'ALL') {
      setFromDate('');
      setToDate('');
    }
  };

  const fetchTransactions = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const res = await getInventoryTransactions({
        distributorId: activeDistributorId,
        page,
        limit,
        warehouseId: warehouseId || undefined,
        direction: direction || undefined,
        referenceType: referenceType || undefined,
        search: debouncedSearch || undefined,
        fromDate: fromDate || undefined,
        toDate: toDate || undefined,
      });

      setTransactions(res.data || []);
      setSummary(
        res.summary || {
          totalTransactions: 0,
          totalInQty: 0,
          totalInCount: 0,
          totalOutQty: 0,
          totalOutCount: 0,
        },
      );
      if (res.pagination) {
        setTotal(res.pagination.total || 0);
        setTotalPages(res.pagination.totalPages || 1);
      }
    } catch (err) {
      console.error('Lỗi khi tải giao dịch kho:', err);
      setLoadError(err.message || 'Không thể tải dữ liệu nhật ký giao dịch kho.');
    } finally {
      setLoading(false);
    }
  }, [
    activeDistributorId,
    page,
    limit,
    warehouseId,
    direction,
    referenceType,
    debouncedSearch,
    fromDate,
    toDate,
  ]);

  useEffect(() => {
    Promise.resolve().then(() => fetchTransactions());
  }, [fetchTransactions]);

  const handleExportExcel = () => {
    exportInventoryTransactions({
      distributorId: activeDistributorId,
      warehouseId: warehouseId || undefined,
      direction: direction || undefined,
      referenceType: referenceType || undefined,
      search: debouncedSearch || undefined,
      fromDate: fromDate || undefined,
      toDate: toDate || undefined,
    });
  };

  const handleResetFilters = () => {
    setWarehouseId('');
    setDirection('');
    setReferenceType('');
    setSearchTerm('');
    setDebouncedSearch('');
    setDatePreset('ALL');
    setFromDate('');
    setToDate('');
    setPage(1);
  };

  const hasActiveFilters = Boolean(
    warehouseId || direction || referenceType || searchTerm || fromDate || toDate,
  );
  const netQty = summary.totalInQty - summary.totalOutQty;

  return (
    <div className="inventory-transactions-page">
      {/* 1. Header */}
      <div className="dms-page-title-bar">
        <div>
          <h2>Nhật Ký Giao Dịch Kho</h2>
          <p className="dms-page-subtitle">
            Theo dõi lịch sử nhập, xuất, số lô và chứng từ gốc (PO / SO / Kiểm kê)
          </p>
        </div>

        <div className="it-header-actions">
          <button
            type="button"
            className="dms-btn dms-btn-outline"
            onClick={fetchTransactions}
            disabled={loading}
          >
            <RefreshCw size={14} className={loading ? 'spin-icon' : ''} />
            <span>Làm mới</span>
          </button>

          <button
            type="button"
            className="dms-btn dms-btn-primary"
            onClick={handleExportExcel}
          >
            <Download size={14} />
            <span>Xuất Excel</span>
          </button>
        </div>
      </div>

      {/* 2. Summary Strip */}
      <div className="it-summary-strip">
        <div className="it-summary-item">
          <span className="it-summary-label">Tổng giao dịch</span>
          <strong className="it-summary-val">
            {summary.totalTransactions.toLocaleString('vi-VN')}
          </strong>
          <span className="it-summary-note">lượt biến động</span>
        </div>

        <div className="it-summary-item">
          <span className="it-summary-label">Tổng nhập (IN)</span>
          <strong className="it-summary-val is-in">
            +{summary.totalInQty.toLocaleString('vi-VN')}
          </strong>
          <span className="it-summary-note">{summary.totalInCount} lượt nhập</span>
        </div>

        <div className="it-summary-item">
          <span className="it-summary-label">Tổng xuất (OUT)</span>
          <strong className="it-summary-val is-out">
            -{summary.totalOutQty.toLocaleString('vi-VN')}
          </strong>
          <span className="it-summary-note">{summary.totalOutCount} lượt xuất</span>
        </div>

        <div className="it-summary-item">
          <span className="it-summary-label">Biến động ròng</span>
          <strong className={`it-summary-val ${netQty >= 0 ? 'is-in' : 'is-out'}`}>
            {netQty > 0 ? `+${netQty.toLocaleString('vi-VN')}` : netQty.toLocaleString('vi-VN')}
          </strong>
          <span className="it-summary-note">
            {netQty >= 0 ? 'Tăng tồn kho kỳ' : 'Giảm tồn kho kỳ'}
          </span>
        </div>
      </div>

      {/* 3. Filter Section */}
      <DmsSectionPanel title="Bộ lọc tìm kiếm">
        <div className="it-filter-top-row">
          <div className="it-search-box">
            <Search size={15} className="it-search-icon" />
            <input
              type="text"
              placeholder="Tìm mã GD, tên sản phẩm, mã SKU hoặc số lô..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
            {searchTerm && (
              <button
                type="button"
                className="it-search-clear"
                onClick={() => setSearchTerm('')}
                title="Xoá từ khoá"
              >
                <X size={14} />
              </button>
            )}
          </div>

          <div className="it-filter-dropdowns">
            <select
              value={warehouseId}
              onChange={(e) => {
                setWarehouseId(e.target.value);
                setPage(1);
              }}
              className="it-select"
            >
              <option value="">Tất cả kho</option>
              {warehouses.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name} ({w.code})
                </option>
              ))}
            </select>

            <select
              value={direction}
              onChange={(e) => {
                setDirection(e.target.value);
                setPage(1);
              }}
              className="it-select"
            >
              <option value="">Tất cả chiều</option>
              <option value="IN">Nhập kho (IN)</option>
              <option value="OUT">Xuất kho (OUT)</option>
            </select>

            <select
              value={referenceType}
              onChange={(e) => {
                setReferenceType(e.target.value);
                setPage(1);
              }}
              className="it-select"
            >
              <option value="">Tất cả nghiệp vụ</option>
              <option value="PURCHASE_ORDER">Nhập mua hàng NCC (PO)</option>
              <option value="SALES_ORDER">Xuất kho bán hàng (SO)</option>
              <option value="INVENTORY_COUNT">Cân đối kiểm kê</option>
              <option value="INVENTORY_ADJUSTMENT">Điều chỉnh kho</option>
              <option value="STOCK_TRANSFER">Điều chuyển kho</option>
              <option value="SALES_RETURN">Đổi trả điểm bán</option>
              <option value="PURCHASE_RETURN">Trả hàng NCC</option>
            </select>
          </div>
        </div>

        <div className="it-filter-date-row">
          <div className="it-preset-chips">
            <span className="it-preset-label">Thời gian:</span>
            {[
              { key: 'ALL', label: 'Tất cả' },
              { key: 'TODAY', label: 'Hôm nay' },
              { key: '7DAYS', label: '7 ngày qua' },
              { key: 'THIS_MONTH', label: 'Tháng này' },
              { key: 'CUSTOM', label: 'Tuỳ chọn' },
            ].map((item) => (
              <button
                key={item.key}
                type="button"
                className={`it-date-chip ${datePreset === item.key ? 'active' : ''}`}
                onClick={() =>
                  item.key === 'CUSTOM' ? setDatePreset('CUSTOM') : applyDatePreset(item.key)
                }
              >
                {item.label}
              </button>
            ))}
          </div>

          {datePreset === 'CUSTOM' && (
            <div className="it-custom-date-inputs">
              <input
                type="date"
                value={fromDate}
                onChange={(e) => {
                  setFromDate(e.target.value);
                  setPage(1);
                }}
                className="it-date-input"
              />
              <span className="it-date-dash">đến</span>
              <input
                type="date"
                value={toDate}
                onChange={(e) => {
                  setToDate(e.target.value);
                  setPage(1);
                }}
                className="it-date-input"
              />
            </div>
          )}

          {hasActiveFilters && (
            <button
              type="button"
              className="dms-btn dms-btn-outline it-reset-btn"
              onClick={handleResetFilters}
            >
              <X size={13} />
              <span>Đặt lại</span>
            </button>
          )}
        </div>
      </DmsSectionPanel>

      {/* 4. Data Table */}
      <DmsSectionPanel title="Danh sách giao dịch" count={total} noPadding>
        {loadError && (
          <div className="it-error-banner">
            <AlertCircle size={16} />
            <span>{loadError}</span>
          </div>
        )}

        <div className="dms-ledger-table-wrap" style={{ border: 'none' }}>
          <table className="dms-ledger-table it-table">
            <thead>
              <tr>
                <th className="text-center" style={{ width: '46px' }}>STT</th>
                <th style={{ width: '108px' }}>Thời gian</th>
                <th style={{ width: '138px' }}>Mã GD</th>
                <th style={{ width: '175px' }}>Nghiệp vụ & Chứng từ</th>
                <th style={{ minWidth: '220px' }}>Sản phẩm</th>
                <th style={{ width: '142px' }}>Số lô & HSD</th>
                <th style={{ width: '125px' }}>Kho</th>
                <th className="text-right" style={{ width: '122px' }}>Số lượng</th>
                <th style={{ width: '118px' }}>Người tạo</th>
                <th className="text-center" style={{ width: '50px' }}>Xem</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={10} className="it-table-state">
                    Đang tải dữ liệu giao dịch kho...
                  </td>
                </tr>
              ) : transactions.length === 0 ? (
                <tr>
                  <td colSpan={10} className="it-table-state">
                    Chưa có giao dịch kho nào phù hợp với bộ lọc hiện tại.
                  </td>
                </tr>
              ) : (
                transactions.map((t, index) => {
                  const isIN = t.direction === 'IN';
                  const d = t.createdAt ? new Date(t.createdAt) : null;
                  const expDate = t.stockLot?.expiryDate ? new Date(t.stockLot.expiryDate) : null;

                  return (
                    <tr key={t.id} className="it-row" onClick={() => setSelectedTxn(t)}>
                      <td className="text-center it-cell-muted">
                        {(page - 1) * limit + index + 1}
                      </td>

                      <td className="it-cell-time">
                        {d ? (
                          <>
                            <span>{d.toLocaleDateString('vi-VN')}</span>
                            <small>
                              {d.toLocaleTimeString('vi-VN', {
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </small>
                          </>
                        ) : (
                          '—'
                        )}
                      </td>

                      <td>
                        <code className="it-mono-code">{t.transactionCode}</code>
                      </td>

                      <td>
                        <div className="it-ref-title">{getReferenceLabel(t.referenceType)}</div>
                        <div className="it-ref-sub">
                          {t.referenceCode || '—'}
                        </div>
                      </td>

                      <td>
                        <div className="it-prod-line">
                          <code className="it-sku-code">{t.product?.sku}</code>
                          <span className="it-prod-name" title={t.product?.name}>
                            {t.product?.name}
                          </span>
                        </div>
                        <div className="it-sub-meta">
                          ĐVT: {t.product?.unit || 'Thùng'}
                          {t.product?.conversionRate > 1 &&
                            ` (${t.product.conversionRate} ${t.product.retailUnit || 'lẻ'})`}
                        </div>
                      </td>

                      <td>
                        <code className="it-lot-code">{t.stockLot?.lotNumber || 'MẶC ĐỊNH'}</code>
                        <div className="it-sub-meta">
                          HSD: {expDate ? expDate.toLocaleDateString('vi-VN') : '—'}
                        </div>
                      </td>

                      <td className="it-cell-plain">{t.warehouse?.name || '—'}</td>

                      <td className="text-right">
                        <div className={`it-qty-val ${isIN ? 'is-in' : 'is-out'}`}>
                          {isIN
                            ? `+${Number(t.quantity || 0).toLocaleString('vi-VN')}`
                            : `-${Number(t.quantity || 0).toLocaleString('vi-VN')}`}
                        </div>
                        <div className="it-sub-meta">
                          {isIN ? 'Nhập' : 'Xuất'} • {t.product?.unit || 'thùng'}
                        </div>
                      </td>

                      <td className="it-cell-muted">{t.createdBy?.fullName || 'Hệ thống'}</td>

                      <td className="text-center">
                        <button
                          type="button"
                          className="it-action-btn"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedTxn(t);
                          }}
                          title="Xem chi tiết"
                        >
                          <Eye size={14} />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <div className="it-pagination-bar">
          <div className="it-pagination-info">
            <span>
              Hiển thị <strong>{transactions.length}</strong> / <strong>{total}</strong> giao dịch
            </span>
            <label className="it-limit-selector">
              <span>Mỗi trang:</span>
              <select
                value={limit}
                onChange={(e) => {
                  setLimit(Number(e.target.value));
                  setPage(1);
                }}
              >
                <option value={10}>10</option>
                <option value={25}>25</option>
                <option value={50}>50</option>
                <option value={100}>100</option>
              </select>
            </label>
          </div>

          <div className="it-pagination-controls">
            <button
              type="button"
              className="dms-btn dms-btn-outline"
              disabled={page <= 1}
              onClick={() => setPage(page - 1)}
            >
              <ChevronLeft size={14} /> Trước
            </button>

            <span className="it-page-display">
              Trang <strong>{page}</strong> / {totalPages || 1}
            </span>

            <button
              type="button"
              className="dms-btn dms-btn-outline"
              disabled={page >= totalPages}
              onClick={() => setPage(page + 1)}
            >
              Sau <ChevronRight size={14} />
            </button>
          </div>
        </div>
      </DmsSectionPanel>

      {/* 5. Detail Modal */}
      {selectedTxn && (
        <div className="it-modal-overlay" onClick={() => setSelectedTxn(null)}>
          <div className="it-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="it-modal-header">
              <div>
                <h3 className="it-modal-title">Chi tiết giao dịch • {selectedTxn.transactionCode}</h3>
                <span className="it-modal-sub">
                  {selectedTxn.direction === 'IN' ? 'Nhập kho (IN)' : 'Xuất kho (OUT)'} •{' '}
                  {getReferenceLabel(selectedTxn.referenceType)}
                </span>
              </div>
              <button
                type="button"
                className="it-modal-close"
                onClick={() => setSelectedTxn(null)}
                title="Đóng"
              >
                <X size={18} />
              </button>
            </div>

            <div className="it-modal-body">
              <div className="it-detail-grid">
                <div className="it-detail-item">
                  <span className="it-detail-lbl">Thời gian</span>
                  <strong className="it-detail-val">
                    {new Date(selectedTxn.createdAt).toLocaleDateString('vi-VN')}{' '}
                    {new Date(selectedTxn.createdAt).toLocaleTimeString('vi-VN')}
                  </strong>
                </div>

                <div className="it-detail-item">
                  <span className="it-detail-lbl">Chứng từ gốc</span>
                  <strong className="it-detail-val">{selectedTxn.referenceCode || '—'}</strong>
                </div>

                <div className="it-detail-item">
                  <span className="it-detail-lbl">Kho bãi</span>
                  <strong className="it-detail-val">
                    {selectedTxn.warehouse?.name} ({selectedTxn.warehouse?.code})
                  </strong>
                </div>

                <div className="it-detail-item">
                  <span className="it-detail-lbl">Người thực hiện</span>
                  <strong className="it-detail-val">
                    {selectedTxn.createdBy?.fullName || 'Hệ thống'}
                    {selectedTxn.createdBy?.email ? ` (${selectedTxn.createdBy.email})` : ''}
                  </strong>
                </div>

                <div className="it-detail-item full-col">
                  <span className="it-detail-lbl">Sản phẩm</span>
                  <strong className="it-detail-val">
                    [{selectedTxn.product?.sku}] {selectedTxn.product?.name}
                  </strong>
                </div>

                <div className="it-detail-item">
                  <span className="it-detail-lbl">Số lô (Batch)</span>
                  <strong className="it-detail-val">
                    {selectedTxn.stockLot?.lotNumber || 'MẶC ĐỊNH'}
                  </strong>
                </div>

                <div className="it-detail-item">
                  <span className="it-detail-lbl">Hạn sử dụng</span>
                  <strong className="it-detail-val">
                    {selectedTxn.stockLot?.expiryDate
                      ? new Date(selectedTxn.stockLot.expiryDate).toLocaleDateString('vi-VN')
                      : 'Không xác định'}
                  </strong>
                </div>

                <div className="it-detail-item">
                  <span className="it-detail-lbl">Số lượng biến động</span>
                  <strong
                    className={`it-detail-val it-detail-qty ${
                      selectedTxn.direction === 'IN' ? 'is-in' : 'is-out'
                    }`}
                  >
                    {selectedTxn.direction === 'IN'
                      ? `+${Number(selectedTxn.quantity || 0).toLocaleString('vi-VN')}`
                      : `-${Number(selectedTxn.quantity || 0).toLocaleString('vi-VN')}`}{' '}
                    {selectedTxn.product?.unit || 'thùng'}
                  </strong>
                </div>
              </div>
            </div>

            <div className="it-modal-footer">
              <button
                type="button"
                className="dms-btn dms-btn-outline"
                onClick={() => setSelectedTxn(null)}
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
