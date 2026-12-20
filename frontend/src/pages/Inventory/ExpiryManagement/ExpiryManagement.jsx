import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRightLeft,
  CalendarClock,
  CheckCircle2,
  Clock,
  Flame,
  Gift,
  RefreshCw,
  Search,
  ShieldAlert,
  SlidersHorizontal,
} from 'lucide-react';
import {
  getExpiryMonitor,
  getWmsWarehouses,
  triggerExpiryScan,
} from '../../../services/api';
import { useNotification } from '../../../components/Common/NotificationContext';
import { getCurrentUser } from '../../../utils/activeDistributor';
import DmsSectionPanel from '../../../components/DmsUi/DmsSectionPanel';
import './ExpiryManagement.css';

const WMS_WRITE_ROLES = ['ADMIN', 'ACCOUNTANT', 'WAREHOUSE_KEEPER'];

const formatMoney = (v) =>
  `${new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 0 }).format(Number(v) || 0)} đ`;

export default function ExpiryManagement({ user }) {
  const { notify } = useNotification();
  const [searchParams] = useSearchParams();
  const currentUser = user || getCurrentUser();
  const canManageExpiry = WMS_WRITE_ROLES.includes(
    String(currentUser?.roleCode || '').toUpperCase(),
  );

  const [warehouses, setWarehouses] = useState([]);
  const [warehouseId, setWarehouseId] = useState('');
  const [alertLevel, setAlertLevel] = useState(() => searchParams.get('alertLevel') || 'ALL');
  const [search, setSearch] = useState('');
  const [monitor, setMonitor] = useState(null);
  const [loading, setLoading] = useState(true);
  const [scanning, setScanning] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [whRes, monRes] = await Promise.all([
        getWmsWarehouses(),
        getExpiryMonitor({ warehouseId, alertLevel, search }),
      ]);
      setWarehouses(whRes?.data || []);
      setMonitor(monRes);
    } catch (err) {
      notify.error(err.message || 'Không thể tải dữ liệu hạn sử dụng');
    } finally {
      setLoading(false);
    }
  }, [warehouseId, alertLevel, search, notify]);

  useEffect(() => {
    Promise.resolve().then(() => loadData());
  }, [loadData]);

  const handleManualScan = async () => {
    setScanning(true);
    try {
      const res = await triggerExpiryScan();
      notify.success(
        res.transitionedLotsCount > 0
          ? `Đã chuyển ${res.transitionedLotsCount} lô quá hạn sang EXPIRED (${res.createdAdjustmentCodes?.join(', ')})`
          : `Quét hoàn tất: không có lô GOOD mới bị quá hạn (đang có ${res.nearExpiry30Count || 0} lô cận date ≤ 30 ngày).`,
      );
      await loadData();
    } catch (err) {
      notify.error(err.message || 'Quét hàng hết hạn thất bại');
    } finally {
      setScanning(false);
    }
  };

  const summary = monitor?.summary;
  const rows = monitor?.data || [];

  return (
    <div className="exp-page">
      <div className="dms-page-title-bar">
        <div>
          <h2>Kiểm Soát Lô – Hạn Sử Dụng (FEFO) & Cảnh Báo Cận Date</h2>
          <p className="dms-page-subtitle">
            Tự động chuyển trạng thái lô quá hạn hằng ngày lúc 00:05 và cảnh báo sớm hàng cận date để Kinh doanh đẩy hàng.
          </p>
        </div>
        <div className="exp-head-actions">
          <Link to="/promotions" className="dms-btn dms-btn-outline">
            <Gift size={14} /> Tạo KM Đẩy Hàng
          </Link>
          {canManageExpiry && (
            <button
              type="button"
              className="dms-btn dms-btn-steel"
              onClick={handleManualScan}
              disabled={scanning}
            >
              <RefreshCw size={14} className={scanning ? 'exp-spin' : ''} />
              <span>{scanning ? 'Đang quét...' : 'Quét Hết Hạn Ngay'}</span>
            </button>
          )}
        </div>
      </div>

      {/* 4 TIER KPI CARDS */}
      <div className="exp-kpi-grid">
        <button
          type="button"
          className={`exp-kpi red ${alertLevel === 'EXPIRED' ? 'active' : ''}`}
          onClick={() => setAlertLevel(alertLevel === 'EXPIRED' ? 'ALL' : 'EXPIRED')}
        >
          <div className="exp-kpi-top">
            <ShieldAlert size={18} />
            <span>Đã hết hạn (EXPIRED)</span>
          </div>
          <strong>{summary?.expired?.lots || 0} lô</strong>
          <small>{formatMoney(summary?.expired?.value || 0)}</small>
        </button>

        <button
          type="button"
          className={`exp-kpi orange ${alertLevel === 'CRITICAL_30' ? 'active' : ''}`}
          onClick={() => setAlertLevel(alertLevel === 'CRITICAL_30' ? 'ALL' : 'CRITICAL_30')}
        >
          <div className="exp-kpi-top">
            <Flame size={18} />
            <span>Cận date ≤ 30 ngày</span>
          </div>
          <strong>{summary?.critical30?.lots || 0} lô</strong>
          <small>{formatMoney(summary?.critical30?.value || 0)}</small>
        </button>

        <button
          type="button"
          className={`exp-kpi amber ${alertLevel === 'WARNING_60' ? 'active' : ''}`}
          onClick={() => setAlertLevel(alertLevel === 'WARNING_60' ? 'ALL' : 'WARNING_60')}
        >
          <div className="exp-kpi-top">
            <Clock size={18} />
            <span>Theo dõi 31 – 60 ngày</span>
          </div>
          <strong>{summary?.warning60?.lots || 0} lô</strong>
          <small>{formatMoney(summary?.warning60?.value || 0)}</small>
        </button>

        <button
          type="button"
          className={`exp-kpi green ${alertLevel === 'SAFE' ? 'active' : ''}`}
          onClick={() => setAlertLevel(alertLevel === 'SAFE' ? 'ALL' : 'SAFE')}
        >
          <div className="exp-kpi-top">
            <CheckCircle2 size={18} />
            <span>An toàn (&gt; 60 ngày)</span>
          </div>
          <strong>{summary?.safe?.lots || 0} lô</strong>
          <small>{formatMoney(summary?.safe?.value || 0)}</small>
        </button>

        <button
          type="button"
          className={`exp-kpi slate ${alertLevel === 'DEFECTIVE' ? 'active' : ''}`}
          onClick={() => setAlertLevel(alertLevel === 'DEFECTIVE' ? 'ALL' : 'DEFECTIVE')}
        >
          <div className="exp-kpi-top">
            <AlertTriangle size={18} />
            <span>Hàng lỗi (DEFECTIVE)</span>
          </div>
          <strong>{summary?.defective?.lots || 0} lô</strong>
          <small>{formatMoney(summary?.defective?.value || 0)}</small>
        </button>
      </div>

      {/* FILTER BAR */}
      <div className="exp-filter-bar">
        <select value={warehouseId} onChange={(e) => setWarehouseId(e.target.value)}>
          <option value="">-- Tất cả kho --</option>
          {warehouses.map((w) => (
            <option key={w.id} value={w.id}>
              [{w.code}] {w.name}
            </option>
          ))}
        </select>

        <div className="exp-search-box">
          <Search size={14} />
          <input
            type="text"
            placeholder="Tìm theo SKU, tên sản phẩm, số lô..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <div className="exp-scan-meta">
          <CalendarClock size={14} />
          <span>
            Lịch tự động: <strong>00:05 hằng ngày</strong>
            {monitor?.lastScanAt
              ? ` • Quét gần nhất: ${new Date(monitor.lastScanAt).toLocaleTimeString('vi-VN')}`
              : ''}
          </span>
        </div>
      </div>

      <DmsSectionPanel title="Danh sách Lô Hàng Theo Thứ Tự FEFO" count={rows.length} noPadding>
        <div className="dms-ledger-table-wrap" style={{ border: 'none' }}>
          {loading ? (
            <div className="exp-empty">Đang tải danh sách lô hàng...</div>
          ) : rows.length === 0 ? (
            <div className="exp-empty">Không có lô hàng nào phù hợp điều kiện lọc.</div>
          ) : (
            <table className="dms-ledger-table">
              <thead>
                <tr>
                  <th>Kho</th>
                  <th>Mã SKU</th>
                  <th>Sản phẩm</th>
                  <th>Số lô</th>
                  <th>Vị trí Pallet</th>
                  <th>Hạn sử dụng</th>
                  <th>Cảnh báo FEFO</th>
                  <th>Trạng thái</th>
                  <th className="text-right">Tồn (Chẵn + Lẻ)</th>
                  <th className="text-right">Giá trị tồn</th>
                  {canManageExpiry && <th className="text-center">Xử lý nhanh</th>}
                </tr>
              </thead>
              <tbody>
                {rows.slice(0, 120).map((row) => (
                  <tr key={row.id}>
                    <td>
                      <strong>{row.warehouseCode}</strong>
                    </td>
                    <td><code>{row.sku}</code></td>
                    <td>{row.productName}</td>
                    <td><code>{row.lotNumber}</code></td>
                    <td>{row.palletCode ? <code className="exp-pallet">{row.palletCode}</code> : '-'}</td>
                    <td><strong>{row.expDate || '-'}</strong></td>
                    <td>
                      {row.alertLevel === 'EXPIRED' ? (
                        <span className="exp-badge red">
                          Quá hạn {Math.abs(row.daysUntilExpiry || 0)} ngày
                        </span>
                      ) : row.alertLevel === 'CRITICAL_30' ? (
                        <span className="exp-badge orange">Còn {row.daysUntilExpiry} ngày</span>
                      ) : row.alertLevel === 'WARNING_60' ? (
                        <span className="exp-badge amber">Còn {row.daysUntilExpiry} ngày</span>
                      ) : (
                        <span className="exp-badge green">
                          {row.daysUntilExpiry != null ? `Còn ${row.daysUntilExpiry} ngày` : 'An toàn'}
                        </span>
                      )}
                    </td>
                    <td>
                      <span className={`exp-st ${String(row.status).toLowerCase()}`}>{row.status}</span>
                    </td>
                    <td className="text-right">
                      <strong>{row.qtyBig}</strong> {row.unit}
                      {row.qtySmall > 0 ? ` + ${row.qtySmall} ${row.retailUnit}` : ''}
                    </td>
                    <td className="text-right">{formatMoney(row.estimatedValue)}</td>
                    {canManageExpiry && (
                      <td className="text-center">
                        <div className="exp-row-actions">
                          <Link
                            to={`/inventory/adjustments?warehouseId=${row.warehouseId}&lotId=${row.id}`}
                            className="exp-act-btn"
                            title="Tách trạng thái / Lập phiếu xuất hủy"
                          >
                            <SlidersHorizontal size={12} /> Điều chỉnh
                          </Link>
                          <Link
                            to={`/inventory/transfers?fromWarehouseId=${row.warehouseId}&lotId=${row.id}`}
                            className="exp-act-btn"
                            title="Chuyển sang kho cách ly / vị trí khác"
                          >
                            <ArrowRightLeft size={12} /> Chuyển kho
                          </Link>
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </DmsSectionPanel>
    </div>
  );
}
