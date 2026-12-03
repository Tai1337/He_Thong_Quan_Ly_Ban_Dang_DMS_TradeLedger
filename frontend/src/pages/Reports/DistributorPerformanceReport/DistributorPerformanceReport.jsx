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
import { exportFinanceReportExcel, getDistributorPerformanceReport } from '../../../services/api';
import FinanceChartCard from '../../../components/Charts/FinanceChartCard';
import DonutBreakdownChart from '../../../components/Charts/DonutBreakdownChart';
import DmsSectionPanel from '../../../components/DmsUi/DmsSectionPanel';
import { formatCompactVnd, formatVnd } from '../../../utils/chartFormatters';
import './DistributorPerformanceReport.css';

const DistributorPerformanceReport = () => {
  const [fiscalYear, setFiscalYear] = useState(() => new Date().getFullYear());
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      setError('');
      const res = await getDistributorPerformanceReport({ fiscalYear });
      setData(res);
    } catch (err) {
      setError(err.message || 'Không thể tải báo cáo hiệu suất hệ thống NPP');
    } finally {
      setLoading(false);
    }
  }, [fiscalYear]);

  useEffect(() => {
    Promise.resolve().then(() => loadData());
  }, [loadData]);

  const summary = data?.summary || {};
  const rows = data?.rows || [];
  const donutItems = rows
    .filter((r) => r.netRevenue > 0)
    .map((r) => ({ name: `${r.code} — ${r.name}`, value: r.netRevenue }));

  return (
    <div className="fin-rpt-page">
      <div className="fin-rpt-header">
        <div className="fin-rpt-title">
          <h1>Báo cáo So sánh Hiệu suất Hệ thống Đa NPP</h1>
          <p>Xếp hạng doanh thu thuần, lợi nhuận, công nợ và quy mô nhập hàng PO của tất cả Đại lý NPP trực thuộc Công ty chủ quản</p>
        </div>
        <div className="fin-rpt-actions">
          <div className="fin-filter-field">
            <select value={fiscalYear} onChange={(e) => setFiscalYear(Number(e.target.value))}>
              <option value={2025}>Năm 2025</option>
              <option value={2026}>Năm 2026</option>
              <option value={2027}>Năm 2027</option>
            </select>
          </div>
          <button type="button" className="fin-btn-outline" onClick={loadData}>
            <RotateCw size={14} />
            <span>Làm mới</span>
          </button>
          <button
            type="button"
            className="fin-btn-primary"
            onClick={() => exportFinanceReportExcel('distributor-performance', { fiscalYear })}
          >
            <Download size={14} />
            <span>Xuất Excel</span>
          </button>
        </div>
      </div>

      {error && <div className="fin-error-box">{error}</div>}

      <div className="fin-kpi-grid">
        <div className="fin-kpi-card">
          <span className="fin-kpi-label">Tổng Doanh thu Toàn hệ thống</span>
          <strong className="fin-kpi-val blue">{formatVnd(summary.totalNetRevenue || 0)}</strong>
          <span className="fin-kpi-sub">{summary.totalDistributors || 0} Đại lý NPP trực thuộc</span>
        </div>
        <div className="fin-kpi-card green">
          <span className="fin-kpi-label">Tổng Lợi nhuận thuần</span>
          <strong className="fin-kpi-val green">{formatVnd(summary.totalNetProfit || 0)}</strong>
          <span className="fin-kpi-sub">Lợi nhuận gộp: {formatVnd(summary.totalGrossProfit || 0)}</span>
        </div>
        <div className="fin-kpi-card amber">
          <span className="fin-kpi-label">Tổng Công nợ Phải thu ĐL</span>
          <strong className="fin-kpi-val amber">{formatVnd(summary.totalReceivableDebt || 0)}</strong>
          <span className="fin-kpi-sub">Công nợ hóa đơn chưa tất toán</span>
        </div>
        <div className="fin-kpi-card">
          <span className="fin-kpi-label">Tổng Giá trị Đặt PO Toàn HT</span>
          <strong className="fin-kpi-val">{formatVnd(summary.totalPoSpend || 0)}</strong>
          <span className="fin-kpi-sub">Thực trả sau bù trừ khuyến mãi</span>
        </div>
      </div>

      <div className="fin-charts-grid">
        <FinanceChartCard
          title={`So sánh Doanh thu & Lợi nhuận giữa các NPP — Năm ${fiscalYear}`}
          subtitle="Đơn vị: VNĐ"
          isEmpty={!loading && rows.length === 0}
        >
          <div className="fin-chart-box">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={rows} margin={{ top: 12, right: 16, left: 8, bottom: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="code" tick={{ fontSize: 12, fill: '#475569' }} />
                <YAxis tickFormatter={formatCompactVnd} tick={{ fontSize: 12, fill: '#64748b' }} />
                <Tooltip formatter={(val) => formatVnd(val)} />
                <Legend />
                <Bar dataKey="netRevenue" name="Doanh thu thuần" fill="#0066da" radius={[4, 4, 0, 0]} />
                <Bar dataKey="netProfit" name="Lợi nhuận thuần" fill="#059669" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </FinanceChartCard>

        <FinanceChartCard
          title="Đóng góp Doanh thu theo NPP"
          subtitle="Tỷ trọng doanh thu toàn hệ thống"
          isEmpty={!loading && donutItems.length === 0}
        >
          <DonutBreakdownChart
            items={donutItems}
            centerTitle="Toàn hệ thống"
            centerValue={formatCompactVnd(summary.totalNetRevenue || 0)}
          />
        </FinanceChartCard>
      </div>

      <DmsSectionPanel title="Bảng Xếp hạng Hiệu suất Kinh doanh & Tài chính từng NPP" count={rows.length} noPadding>
        <div className="dms-ledger-table-wrap">
          <table className="dms-ledger-table">
            <thead>
              <tr>
                <th>#</th>
                <th>Mã NPP</th>
                <th>Tên Nhà Phân Phối</th>
                <th>Khu vực / Kênh</th>
                <th className="text-right">Đơn SO (Đóng/Tổng)</th>
                <th className="text-right">Doanh thu thuần</th>
                <th className="text-right">Giá vốn COGS</th>
                <th className="text-right">Chi phí VH</th>
                <th className="text-right">Lợi nhuận thuần</th>
                <th className="text-right">Biên LN</th>
                <th className="text-right">Công nợ ĐL</th>
                <th className="text-right">Đặt PO (Thực trả)</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan="12" className="fin-empty-row">Đang tổng hợp dữ liệu toàn hệ thống NPP...</td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan="12" className="fin-empty-row">Chưa có dữ liệu Nhà Phân Phối.</td>
                </tr>
              ) : (
                rows.map((r, idx) => (
                  <tr key={r.distributorId}>
                    <td><strong>{idx + 1}</strong></td>
                    <td><strong>{r.code}</strong></td>
                    <td>{r.name}</td>
                    <td>{r.region} • {r.channel}</td>
                    <td className="text-right">{r.closedOrders} / {r.totalOrders}</td>
                    <td className="text-right" style={{ fontWeight: 700, color: '#0066da' }}>
                      {formatVnd(r.netRevenue)}
                    </td>
                    <td className="text-right">{formatVnd(r.cogs)}</td>
                    <td className="text-right">{formatVnd(r.operatingExpense)}</td>
                    <td className="text-right" style={{ fontWeight: 700, color: r.netProfit >= 0 ? '#059669' : '#dc2626' }}>
                      {formatVnd(r.netProfit)}
                    </td>
                    <td className="text-right">{r.profitMargin}%</td>
                    <td className="text-right">{formatVnd(r.receivableDebt)}</td>
                    <td className="text-right">{formatVnd(r.poSpend)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </DmsSectionPanel>
    </div>
  );
};

export default DistributorPerformanceReport;
