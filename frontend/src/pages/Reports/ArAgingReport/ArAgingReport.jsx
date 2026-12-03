import { useEffect, useState, useCallback, useRef } from 'react';
import { Download, RotateCw, Search } from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Cell,
} from 'recharts';
import { exportFinanceReportExcel, getArAgingReport } from '../../../services/api';
import FinanceChartCard from '../../../components/Charts/FinanceChartCard';
import DonutBreakdownChart from '../../../components/Charts/DonutBreakdownChart';
import DmsSectionPanel from '../../../components/DmsUi/DmsSectionPanel';
import { formatCompactVnd, formatVnd } from '../../../utils/chartFormatters';
import './ArAgingReport.css';

const BUCKET_COLORS = ['#059669', '#0066da', '#d97706', '#dc2626'];

const STATUS_BADGE = {
  PAID: { label: 'Đã tất toán', cls: 'paid' },
  PARTIALLY_PAID: { label: 'Thu một phần', cls: 'partial' },
  UNPAID: { label: 'Chưa thu', cls: 'unpaid' },
  OVERDUE: { label: 'Quá hạn', cls: 'overdue' },
};

const ArAgingReport = () => {
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [status, setStatus] = useState('ALL');
  const [search, setSearch] = useState('');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const searchRef = useRef(search);
  useEffect(() => {
    searchRef.current = search;
  }, [search]);

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      setError('');
      const res = await getArAgingReport({
        dateFrom: dateFrom || undefined,
        dateTo: dateTo || undefined,
        status,
        search: searchRef.current.trim() || undefined,
      });
      setData(res);
    } catch (err) {
      setError(err.message || 'Không thể tải báo cáo công nợ & tuổi nợ');
    } finally {
      setLoading(false);
    }
  }, [dateFrom, dateTo, status]);

  useEffect(() => {
    Promise.resolve().then(() => loadData());
  }, [loadData]);

  const summary = data?.summary || {};
  const agingBuckets = data?.agingBuckets || [];
  const statusBreakdown = (data?.statusBreakdown || []).filter((s) => s.value > 0);
  const rows = data?.rows || [];
  const retailerSummary = data?.retailerSummary || [];

  return (
    <div className="fin-rpt-page">
      <div className="fin-rpt-header">
        <div className="fin-rpt-title">
          <h1>RPT084 - Báo cáo Công nợ Phải thu & Tuổi nợ Đại lý</h1>
          <p>Theo dõi công nợ hóa đơn bán hàng (AR), phân nhóm tuổi nợ quá hạn và tỷ lệ thu hồi tiền từ đại lý</p>
        </div>
        <div className="fin-rpt-actions">
          <button type="button" className="fin-btn-outline" onClick={loadData}>
            <RotateCw size={14} />
            <span>Làm mới</span>
          </button>
          <button
            type="button"
            className="fin-btn-primary"
            onClick={() => exportFinanceReportExcel('ar-aging', { dateFrom, dateTo, status, search })}
          >
            <Download size={14} />
            <span>Xuất Excel</span>
          </button>
        </div>
      </div>

      {error && <div className="fin-error-box">{error}</div>}

      <div className="fin-kpi-grid">
        <div className="fin-kpi-card">
          <span className="fin-kpi-label">Tổng phát sinh hóa đơn</span>
          <strong className="fin-kpi-val">{formatVnd(summary.totalInvoiced || 0)}</strong>
          <span className="fin-kpi-sub">{summary.totalInvoices || 0} hóa đơn trong kỳ</span>
        </div>
        <div className="fin-kpi-card green">
          <span className="fin-kpi-label">Đã thu hồi</span>
          <strong className="fin-kpi-val green">{formatVnd(summary.totalCollected || 0)}</strong>
          <span className="fin-kpi-sub">Tỷ lệ thu hồi: {summary.collectionRate || 0}%</span>
        </div>
        <div className="fin-kpi-card amber">
          <span className="fin-kpi-label">Còn phải thu (AR)</span>
          <strong className="fin-kpi-val blue">{formatVnd(summary.totalReceivable || 0)}</strong>
          <span className="fin-kpi-sub">Dư nợ hiện tại trên hệ thống</span>
        </div>
        <div className="fin-kpi-card red">
          <span className="fin-kpi-label">Nợ quá hạn thanh toán</span>
          <strong className="fin-kpi-val red">{formatVnd(summary.totalOverdue || 0)}</strong>
          <span className="fin-kpi-sub">{summary.overdueInvoicesCount || 0} hóa đơn đã quá hạn</span>
        </div>
      </div>

      <form
        className="fin-filter-bar"
        onSubmit={(e) => {
          e.preventDefault();
          loadData();
        }}
      >
        <div className="fin-filter-field">
          <Search size={14} color="#64748b" />
          <input
            type="text"
            placeholder="Tìm mã HĐ, mã SO, tên cửa hàng..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <div className="fin-filter-field">
          <label>Từ ngày:</label>
          <input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} />
        </div>
        <div className="fin-filter-field">
          <label>Đến ngày:</label>
          <input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} />
        </div>
        <div className="fin-filter-field">
          <label>Trạng thái:</label>
          <select value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="ALL">Tất cả trạng thái</option>
            <option value="OVERDUE">Quá hạn</option>
            <option value="UNPAID">Chưa thanh toán</option>
            <option value="PARTIALLY_PAID">Thu một phần</option>
            <option value="PAID">Đã tất toán</option>
          </select>
        </div>
        <button type="submit" className="fin-btn-primary">Áp dụng</button>
      </form>

      <div className="fin-charts-grid">
        <FinanceChartCard
          title="Phân bổ Dư nợ theo Nhóm Tuổi nợ"
          subtitle="Số tiền còn phải thu theo số ngày quá hạn so với hạn thanh toán"
          isEmpty={!loading && agingBuckets.every((b) => b.amount === 0)}
        >
          <div className="fin-chart-box">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={agingBuckets} margin={{ top: 12, right: 16, left: 8, bottom: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 12, fill: '#475569' }} />
                <YAxis tickFormatter={formatCompactVnd} tick={{ fontSize: 12, fill: '#64748b' }} />
                <Tooltip
                  formatter={(value) => [formatVnd(value), 'Dư nợ']}
                  labelStyle={{ fontWeight: 700 }}
                />
                <Bar dataKey="amount" radius={[5, 5, 0, 0]} maxBarSize={64}>
                  {agingBuckets.map((entry, idx) => (
                    <Cell key={entry.key} fill={BUCKET_COLORS[idx % BUCKET_COLORS.length]} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </FinanceChartCard>

        <FinanceChartCard
          title="Cơ cấu Trạng thái Hóa đơn"
          subtitle="Phân bổ theo trạng thái thanh toán"
          isEmpty={!loading && statusBreakdown.length === 0}
        >
          <DonutBreakdownChart
            items={statusBreakdown}
            centerTitle="Tổng phải thu"
            centerValue={formatCompactVnd(summary.totalReceivable || 0)}
          />
        </FinanceChartCard>
      </div>

      {retailerSummary.length > 0 && (
        <DmsSectionPanel title="Top Đại lý / Cửa hàng có Dư nợ lớn nhất" count={retailerSummary.length} noPadding>
          <div className="dms-ledger-table-wrap">
            <table className="dms-ledger-table">
              <thead>
                <tr>
                  <th>Mã ĐL</th>
                  <th>Tên Cửa hàng / Đại lý</th>
                  <th className="text-right">Số HĐ</th>
                  <th className="text-right">Tổng hóa đơn</th>
                  <th className="text-right">Đã thu</th>
                  <th className="text-right">Còn phải thu</th>
                  <th className="text-right">Nợ quá hạn</th>
                  <th className="text-right">Quá hạn lâu nhất</th>
                </tr>
              </thead>
              <tbody>
                {retailerSummary.map((r) => (
                  <tr key={r.retailerId}>
                    <td><strong>{r.retailerCode}</strong></td>
                    <td>{r.retailerName}</td>
                    <td className="text-right">{r.invoiceCount}</td>
                    <td className="text-right">{formatVnd(r.totalInvoiced)}</td>
                    <td className="text-right">{formatVnd(r.totalPaid)}</td>
                    <td className="text-right" style={{ fontWeight: 700, color: '#0066da' }}>
                      {formatVnd(r.remainingDebt)}
                    </td>
                    <td className="text-right" style={{ fontWeight: 700, color: r.overdueDebt > 0 ? '#dc2626' : '#64748b' }}>
                      {formatVnd(r.overdueDebt)}
                    </td>
                    <td className="text-right">{r.maxDaysOverdue > 0 ? `${r.maxDaysOverdue} ngày` : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </DmsSectionPanel>
      )}

      <DmsSectionPanel title="Bảng kê Chi tiết Hóa đơn & Công nợ" count={rows.length} noPadding>
        <div className="dms-ledger-table-wrap">
          <table className="dms-ledger-table">
            <thead>
              <tr>
                <th>Mã Hóa đơn</th>
                <th>Mã Đơn bán</th>
                <th>Đại lý / Cửa hàng</th>
                <th>NPP</th>
                <th>Ngày HĐ / Hạn TT</th>
                <th className="text-right">Tổng tiền</th>
                <th className="text-right">Đã thu</th>
                <th className="text-right">Còn lại</th>
                <th>Tuổi nợ / Trạng thái</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan="9" className="fin-empty-row">Đang tải dữ liệu công nợ...</td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan="9" className="fin-empty-row">Không có hóa đơn công nợ phù hợp.</td>
                </tr>
              ) : (
                rows.map((row) => {
                  const st = STATUS_BADGE[row.status] || { label: row.status, cls: 'unpaid' };
                  return (
                    <tr key={row.id}>
                      <td><strong>{row.invoiceCode}</strong></td>
                      <td>{row.orderCode}</td>
                      <td>{row.retailerName}</td>
                      <td>{row.distributorName}</td>
                      <td>
                        <div>{row.invoiceDate}</div>
                        <div style={{ fontSize: 11.5, color: '#64748b' }}>Hạn: {row.dueDate}</div>
                      </td>
                      <td className="text-right">{formatVnd(row.totalAmount)}</td>
                      <td className="text-right">{formatVnd(row.paidAmount)}</td>
                      <td className="text-right" style={{ fontWeight: 700, color: row.remainingDebt > 0 ? '#0066da' : '#059669' }}>
                        {formatVnd(row.remainingDebt)}
                      </td>
                      <td>
                        <span className={`fin-badge ${st.cls}`}>{st.label}</span>
                        {row.daysOverdue > 0 && (
                          <div style={{ fontSize: 11.5, color: '#dc2626', marginTop: 2 }}>
                            Quá hạn {row.daysOverdue} ngày
                          </div>
                        )}
                      </td>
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

export default ArAgingReport;
