import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  RefreshCw,
  ShoppingCart,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import {
  createDraftPoFromReplenishment,
  getReorderSuggestions,
  getWmsWarehouses,
} from '../../../services/api';
import { useNotification } from '../../../components/Common/NotificationContext';
import { getCurrentUser } from '../../../utils/activeDistributor';
import DmsSectionPanel from '../../../components/DmsUi/DmsSectionPanel';
import './AutoReplenishment.css';

const WMS_WRITE_ROLES = ['ADMIN', 'ACCOUNTANT', 'WAREHOUSE_KEEPER'];

const formatMoney = (v) =>
  `${new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 0 }).format(Number(v) || 0)} đ`;

export default function AutoReplenishment({ user }) {
  const { notify } = useNotification();
  const navigate = useNavigate();
  const currentUser = user || getCurrentUser();
  const canCreatePo = WMS_WRITE_ROLES.includes(
    String(currentUser?.roleCode || '').toUpperCase(),
  );

  const [warehouses, setWarehouses] = useState([]);
  const [warehouseId, setWarehouseId] = useState('');
  const [leadTimeDays, setLeadTimeDays] = useState(3);
  const [safetyStockDays, setSafetyStockDays] = useState(4);
  const [onlySuggested, setOnlySuggested] = useState(true);
  const [skuSearch, setSkuSearch] = useState('');

  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [selectedIds, setSelectedIds] = useState([]);
  const [creatingPo, setCreatingPo] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [whRes, repRes] = await Promise.all([
        getWmsWarehouses({ type: 'SALES' }),
        getReorderSuggestions({
          warehouseId: warehouseId || undefined,
          leadTimeDays,
          safetyStockDays,
          onlySuggested: onlySuggested ? 'true' : 'false',
        }),
      ]);
      const whs = whRes?.data || [];
      setWarehouses(whs);
      setReport(repRes);
      if (!warehouseId && repRes?.warehouseId) {
        setWarehouseId(repRes.warehouseId);
      }
      setSelectedIds((repRes?.data || []).filter((r) => r.suggestedOrderQty > 0).slice(0, 10).map((r) => r.productId));
    } catch (err) {
      notify.error(err.message || 'Không thể tính toán đề xuất đặt hàng tự động');
    } finally {
      setLoading(false);
    }
  }, [warehouseId, leadTimeDays, safetyStockDays, onlySuggested, notify]);

  useEffect(() => {
    Promise.resolve().then(() => loadData());
  }, [loadData]);

  const allRows = report?.data || [];
  const rows = skuSearch.trim()
    ? allRows.filter((r) => {
        const q = skuSearch.trim().toLowerCase();
        return (
          String(r.sku || '').toLowerCase().includes(q) ||
          String(r.productName || '').toLowerCase().includes(q)
        );
      })
    : allRows;
  const summary = report?.summary;
  const pickedRows = rows.filter(
    (r) => selectedIds.includes(r.productId) && r.suggestedOrderQty > 0,
  );

  const toggleProduct = (pid) => {
    setSelectedIds((prev) =>
      prev.includes(pid) ? prev.filter((id) => id !== pid) : [...prev, pid],
    );
  };

  const handleCreateDraftPo = async () => {
    if (pickedRows.length === 0) {
      notify.error('Vui lòng chọn ít nhất 1 sản phẩm có số lượng đề xuất > 0');
      return;
    }
    setCreatingPo(true);
    try {
      const res = await createDraftPoFromReplenishment({
        warehouseId: warehouseId || report?.warehouseId,
        items: pickedRows.map((p) => ({
          productId: p.productId,
          quantity: p.suggestedOrderQty,
          unitPrice: p.unitPrice,
        })),
      });
      notify.success(res.message || `Đã tạo PO nháp ${res.poCode}`);
      navigate('/purchase/purchase-orders');
    } catch (err) {
      notify.error(err.message || 'Không thể tạo PO nháp');
    } finally {
      setCreatingPo(false);
    }
  };

  return (
    <div className="rep-page">
      <div className="dms-page-title-bar">
        <div>
          <h2>Đề Xuất Đặt Hàng Tự Động Từ Nhà Cung Cấp (Auto-Replenishment)</h2>
          <p className="dms-page-subtitle">
            Tự tính số lượng cần đặt thêm dựa trên Tồn khả dụng + Hàng PO đang về + Tốc độ bán TB/ngày (30 ngày) + Lead Time hãng.
          </p>
        </div>
        <div className="rep-actions">
          <button type="button" className="dms-btn dms-btn-outline" onClick={loadData}>
            <RefreshCw size={14} /> Tính toán lại
          </button>
          {canCreatePo && (
            <button
              type="button"
              className="dms-btn dms-btn-steel"
              disabled={creatingPo || pickedRows.length === 0}
              onClick={handleCreateDraftPo}
            >
              <ShoppingCart size={15} />
              <span>{creatingPo ? 'Đang tạo PO...' : `Tạo PO Nháp (${pickedRows.length} SKU)`}</span>
            </button>
          )}
        </div>
      </div>

      {/* KPI STRIP */}
      <div className="rep-kpi-grid">
        <div className="rep-kpi red">
          <span>Cần đặt khẩn (DOC ≤ Lead Time)</span>
          <strong>{summary?.criticalCount || 0} SKU</strong>
        </div>
        <div className="rep-kpi amber">
          <span>Sắp chạm ngưỡng tồn an toàn</span>
          <strong>{summary?.warningCount || 0} SKU</strong>
        </div>
        <div className="rep-kpi blue">
          <span>Tổng SL đề xuất đặt thêm</span>
          <strong>{summary?.totalSuggestedQty || 0} ĐV</strong>
        </div>
        <div className="rep-kpi">
          <span>Ước tính giá trị PO</span>
          <strong>{formatMoney(summary?.totalEstimatedPoValue || 0)}</strong>
        </div>
      </div>

      {/* PARAMETERS BAR */}
      <div className="rep-params-bar">
        <label>
          <span>Kho hàng bán:</span>
          <select value={warehouseId} onChange={(e) => setWarehouseId(e.target.value)}>
            {warehouses.map((w) => (
              <option key={w.id} value={w.id}>[{w.code}] {w.name}</option>
            ))}
          </select>
        </label>
        <label>
          <span>Lead time NCC (ngày):</span>
          <input type="number" min="1" max="30" value={leadTimeDays} onChange={(e) => setLeadTimeDays(Number(e.target.value) || 3)} />
        </label>
        <label>
          <span>Tồn an toàn (ngày):</span>
          <input type="number" min="0" max="30" value={safetyStockDays} onChange={(e) => setSafetyStockDays(Number(e.target.value) || 0)} />
        </label>
        <label className="rep-chk">
          <input type="checkbox" checked={onlySuggested} onChange={(e) => setOnlySuggested(e.target.checked)} />
          <span>Chỉ hiện mã cần đặt thêm</span>
        </label>
        <label>
          <span>Tìm mã SKU:</span>
          <input
            type="text"
            value={skuSearch}
            onChange={(e) => setSkuSearch(e.target.value)}
            placeholder="Gõ mã SKU hoặc tên SP..."
            style={{ width: 200 }}
          />
        </label>
      </div>

      <DmsSectionPanel title="Bảng Gợi Ý Đặt Hàng PO Tự Động" count={rows.length} noPadding>
        <div className="dms-ledger-table-wrap" style={{ border: 'none' }}>
          {loading ? (
            <div className="rep-empty">Đang phân tích tốc độ bán và tồn kho...</div>
          ) : rows.length === 0 ? (
            <div className="rep-empty">
              <Sparkles size={18} /> Tất cả sản phẩm hiện đang đủ tồn bán cho chu kỳ Lead Time + Tồn an toàn!
            </div>
          ) : (
            <table className="dms-ledger-table">
              <thead>
                <tr>
                  {canCreatePo && <th className="text-center" style={{ width: 38 }}>Chọn</th>}
                  <th>Mã SKU</th>
                  <th>Sản phẩm</th>
                  <th className="text-right">Tồn khả dụng</th>
                  <th className="text-right">Đang về (PO)</th>
                  <th className="text-right">Bán TB/ngày</th>
                  <th className="text-right">Đủ bán (DOC)</th>
                  <th className="text-right">Định mức đích</th>
                  <th className="text-right">Đề xuất đặt</th>
                  <th className="text-right">Ước tính tiền</th>
                  <th>Mức độ</th>
                </tr>
              </thead>
              <tbody>
                {rows.slice(0, 100).map((r) => (
                  <tr key={r.productId}>
                    {canCreatePo && (
                      <td className="text-center">
                        <input
                          type="checkbox"
                          disabled={r.suggestedOrderQty <= 0}
                          checked={selectedIds.includes(r.productId)}
                          onChange={() => toggleProduct(r.productId)}
                        />
                      </td>
                    )}
                    <td><code>{r.sku}</code></td>
                    <td>
                      <strong>{r.productName}</strong>
                      <div className="rep-sub">{r.categoryName} • {r.unit}</div>
                    </td>
                    <td className="text-right">{r.availableStock}</td>
                    <td className="text-right">{r.inTransitQty}</td>
                    <td className="text-right">
                      <span className="rep-vel">
                        <TrendingUp size={11} /> {r.avgDailySales}
                      </span>
                    </td>
                    <td className="text-right">
                      {r.daysOfCoverage !== null ? `${r.daysOfCoverage} ngày` : '-'}
                    </td>
                    <td className="text-right">{r.targetStock}</td>
                    <td className="text-right">
                      <strong className="rep-suggest-qty">{r.suggestedOrderQty}</strong>
                    </td>
                    <td className="text-right">{formatMoney(r.estimatedPoValue)}</td>
                    <td>
                      {r.urgency === 'CRITICAL' ? (
                        <span className="rep-urg red">
                          <AlertTriangle size={11} /> Khẩn cấp
                        </span>
                      ) : r.urgency === 'WARNING' ? (
                        <span className="rep-urg amber">Cần đặt</span>
                      ) : (
                        <span className="rep-urg green">Đủ hàng</span>
                      )}
                    </td>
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
