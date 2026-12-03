import { useEffect, useState, useCallback } from 'react';
import { Download, RotateCw } from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { exportFinanceReportExcel, getPurchasePromoReport, getSuppliers } from '../../../services/api';
import FinanceChartCard from '../../../components/Charts/FinanceChartCard';
import DonutBreakdownChart from '../../../components/Charts/DonutBreakdownChart';
import DmsSectionPanel from '../../../components/DmsUi/DmsSectionPanel';
import { formatCompactVnd, formatVnd } from '../../../utils/chartFormatters';
import './PurchasePromoReport.css';

const PO_STATUS_MAP = {
  DRAFT: { label: 'Nháp', cls: 'unpaid' },
  PENDING_APPROVAL: { label: 'Chờ Admin duyệt', cls: 'unpaid' },
  WAITING_RECEIVE: { label: 'Admin đã duyệt', cls: 'partial' },
  PARTIALLY_RECEIVED: { label: 'Nhận 1 phần', cls: 'partial' },
  COMPLETED: { label: 'Hoàn tất', cls: 'paid' },
  REJECTED: { label: 'Không duyệt', cls: 'overdue' },
  CANCELLED: { label: 'Đã hủy', cls: 'overdue' },
};

const PurchasePromoReport = () => {
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [supplierId, setSupplierId] = useState('');
  const [status, setStatus] = useState('ALL');
  const [suppliers, setSuppliers] = useState([]);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    getSuppliers()
      .then((res) => setSuppliers(Array.isArray(res) ? res : res?.data || []))
      .catch(() => {});
  }, []);

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      setError('');
      const res = await getPurchasePromoReport({
        dateFrom: dateFrom || undefined,
        dateTo: dateTo || undefined,
        supplierId: supplierId || undefined,
        status,
      });
      setData(res);
    } catch (err) {
      setError(err.message || 'Không thể tải báo cáo mua hàng & bù trừ khuyến mãi');
    } finally {
      setLoading(false);
    }
  }, [dateFrom, dateTo, supplierId, status]);

  useEffect(() => {
    Promise.resolve().then(() => loadData());
  }, [loadData]);

  const summary = data?.summary || {};
  const bySupplier = data?.bySupplier || [];
  const statusBreakdown = (data?.statusBreakdown || []).map((s) => ({
    ...s,
    name: PO_STATUS_MAP[s.status]?.label || s.status,
  }));
  const rows = data?.rows || [];

  return (
    <div className="fin-rpt-page">
      <div className="fin-rpt-header">
        <div className="fin-rpt-title">
          <h1>Báo cáo Hiệu quả Mua hàng (PO) & Bù trừ Khuyến mãi</h1>
          <p>Theo dõi tổng giá trị đặt PO, mức khấu trừ tiền & hàng KM thu hồi theo NCC và trạng thái duyệt của Công ty chủ quản</p>
        </div>
        <div className="fin-rpt-actions">
          <button type="button" className="fin-btn-outline" onClick={loadData}>
            <RotateCw size={14} />
            <span>Làm mới</span>
          </button>
          <button
            type="button"
            className="fin-btn-primary"
            onClick={() =>
              exportFinanceReportExcel('purchase-promo', { dateFrom, dateTo, supplierId, status })
            }
          >
            <Download size={14} />
            <span>Xuất Excel</span>
          </button>
        </div>
      </div>

      {error && <div className="fin-error-box">{error}</div>}

      <div className="fin-kpi-grid">
        <div className="fin-kpi-card">
          <span className="fin-kpi-label">Tổng giá trị PO gốc</span>
          <strong className="fin-kpi-val">{formatVnd(summary.grossPoAmount || 0)}</strong>
          <span className="fin-kpi-sub">
            {summary.totalPoCount || 0} PO ({summary.pendingApprovalCount || 0} chờ duyệt • {summary.rejectedCount || 0} từ chối)
          </span>
        </div>
        <div className="fin-kpi-card green">
          <span className="fin-kpi-label">Tổng KM đã bù trừ vào PO</span>
          <strong className="fin-kpi-val green">{formatVnd(summary.totalPromoDeducted || 0)}</strong>
          <span className="fin-kpi-sub">
            Tiền: {formatVnd(summary.promoCashDeducted || 0)} • Hàng: {formatVnd(summary.promoGoodsDeducted || 0)}
          </span>
        </div>
        <div className="fin-kpi-card">
          <span className="fin-kpi-label">Thực thanh toán NCC</span>
          <strong className="fin-kpi-val blue">{formatVnd(summary.netPayableAmount || 0)}</strong>
          <span className="fin-kpi-sub">Tỷ lệ tiết kiệm qua thu hồi KM: {summary.savingsRate || 0}%</span>
        </div>
        <div className="fin-kpi-card amber">
          <span className="fin-kpi-label">Dư thu hồi KM chờ trừ tiếp</span>
          <strong className="fin-kpi-val amber">{formatVnd(summary.remainingClaimCash || 0)}</strong>
          <span className="fin-kpi-sub">Hàng KM chờ bù: {summary.remainingClaimFreeQty || 0} ĐVT</span>
        </div>
      </div>

      <div className="fin-filter-bar">
        <div className="fin-filter-field">
          <label>Từ ngày:</label>
          <input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} />
        </div>
        <div className="fin-filter-field">
          <label>Đến ngày:</label>
          <input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} />
        </div>
        <div className="fin-filter-field">
          <label>Nhà cung cấp:</label>
          <select value={supplierId} onChange={(e) => setSupplierId(e.target.value)}>
            <option value="">Tất cả NCC</option>
            {suppliers.map((s) => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </select>
        </div>
        <div className="fin-filter-field">
          <label>Trạng thái PO:</label>
          <select value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="ALL">Tất cả trạng thái</option>
            <option value="PENDING_APPROVAL">Chờ Admin duyệt</option>
            <option value="WAITING_RECEIVE">Admin đã duyệt</option>
            <option value="COMPLETED">Hoàn tất</option>
            <option value="REJECTED">Không duyệt</option>
            <option value="CANCELLED">Đã hủy</option>
          </select>
        </div>
      </div>

      <div className="fin-charts-grid">
        <FinanceChartCard
          title="So sánh Giá trị PO & Bù trừ KM theo Nhà cung cấp"
          subtitle="Tổng tiền đặt hàng gốc, giá trị đã trừ KM và thực thanh toán NCC"
          isEmpty={!loading && bySupplier.length === 0}
        >
          <div className="fin-chart-box">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={bySupplier} margin={{ top: 12, right: 16, left: 8, bottom: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="supplierName" tick={{ fontSize: 12, fill: '#475569' }} />
                <YAxis tickFormatter={formatCompactVnd} tick={{ fontSize: 12, fill: '#64748b' }} />
                <Tooltip formatter={(val) => formatVnd(val)} />
                <Legend />
                <Bar dataKey="netPayable" name="Thực trả NCC" fill="#0066da" stackId="po" />
                <Bar dataKey="promoDeducted" name="Đã bù trừ KM" fill="#059669" stackId="po" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </FinanceChartCard>

        <FinanceChartCard
          title="Cơ cấu Trạng thái Đơn PO"
          subtitle="Số lượng đơn theo từng bước phê duyệt & nhập kho"
          isEmpty={!loading && statusBreakdown.length === 0}
        >
          <DonutBreakdownChart
            items={statusBreakdown}
            centerTitle="Tổng PO"
            centerValue={`${summary.totalPoCount || 0} đơn`}
            valueFormatter={(v) => `${v} đơn`}
          />
        </FinanceChartCard>
      </div>

      <DmsSectionPanel title="Bảng kê Chi tiết PO & Khấu trừ Thu hồi Khuyến mãi" count={rows.length} noPadding>
        <div className="dms-ledger-table-wrap">
          <table className="dms-ledger-table">
            <thead>
              <tr>
                <th>Mã PO</th>
                <th>Ngày lập</th>
                <th>NPP</th>
                <th>Nhà cung cấp</th>
                <th className="text-right">Tiền gốc</th>
                <th className="text-right">Trừ hàng KM</th>
                <th className="text-right">Trừ tiền KM</th>
                <th className="text-right">Thực trả NCC</th>
                <th>Hồ sơ KM / Ghi chú</th>
                <th>Trạng thái</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan="10" className="fin-empty-row">Đang tải dữ liệu báo cáo PO & Khuyến mãi...</td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan="10" className="fin-empty-row">Chưa có đơn PO phù hợp với điều kiện lọc.</td>
                </tr>
              ) : (
                rows.map((r) => {
                  const st = PO_STATUS_MAP[r.status] || { label: r.status, cls: 'unpaid' };
                  return (
                    <tr key={r.id}>
                      <td><strong>{r.poCode}</strong></td>
                      <td>{r.createdAt}</td>
                      <td>{r.distributorName}</td>
                      <td>{r.supplierName}</td>
                      <td className="text-right">{formatVnd(r.grossAmount)}</td>
                      <td className="text-right" style={{ color: r.promoGoodsDeducted > 0 ? '#059669' : '#64748b' }}>
                        {r.promoGoodsDeducted > 0 ? `-${formatVnd(r.promoGoodsDeducted)}` : '0'}
                      </td>
                      <td className="text-right" style={{ color: r.promoCashDeducted > 0 ? '#059669' : '#64748b' }}>
                        {r.promoCashDeducted > 0 ? `-${formatVnd(r.promoCashDeducted)}` : '0'}
                      </td>
                      <td className="text-right" style={{ fontWeight: 700, color: '#0066da' }}>
                        {formatVnd(r.netPayableAmount)}
                      </td>
                      <td>
                        {r.claimCodes || (r.rejectionReason ? `Lý do từ chối: ${r.rejectionReason}` : '—')}
                      </td>
                      <td><span className={`fin-badge ${st.cls}`}>{st.label}</span></td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </DmsSectionPanel>
    </div>
  );
};

export default PurchasePromoReport;
