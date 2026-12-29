import { useEffect, useState, useCallback } from 'react';
import { Download, Plus, RotateCw, Trash2, X } from 'lucide-react';
import {
  ResponsiveContainer,
  ComposedChart,
  Bar,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import {
  createOperatingExpense,
  deleteOperatingExpense,
  exportFinanceReportExcel,
  getCashFlowReport,
} from '../../../services/api';
import FinanceChartCard from '../../../components/Charts/FinanceChartCard';
import DonutBreakdownChart from '../../../components/Charts/DonutBreakdownChart';
import DmsSectionPanel from '../../../components/DmsUi/DmsSectionPanel';
import { useNotification } from '../../../components/Common/NotificationContext';
import { useEscapeKey } from '../../../hooks/useEscapeKey';
import { getActiveDistributorId } from '../../../utils/activeDistributor';
import { formatCompactVnd, formatVnd } from '../../../utils/chartFormatters';
import './CashFlowReport.css';

const CashFlowReport = () => {
  const { notify, confirm } = useNotification();
  const [fiscalYear, setFiscalYear] = useState(() => new Date().getFullYear());
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [savingExpense, setSavingExpense] = useState(false);

  useEscapeKey(isModalOpen, () => setIsModalOpen(false));
  const [expenseForm, setExpenseForm] = useState(() => ({
    category: 'LOGISTICS',
    amount: '',
    expenseDate: new Date().toISOString().slice(0, 10),
    description: '',
  }));

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      setError('');
      const res = await getCashFlowReport({ fiscalYear });
      setData(res);
    } catch (err) {
      setError(err.message || 'Không thể tải báo cáo dòng tiền');
    } finally {
      setLoading(false);
    }
  }, [fiscalYear]);

  useEffect(() => {
    Promise.resolve().then(() => loadData());
  }, [loadData]);

  const handleSaveExpense = async (e) => {
    e.preventDefault();
    const specificDistId = getActiveDistributorId(undefined, { allowAll: false });
    if (!specificDistId) {
      notify.error('Vui lòng chọn 1 Nhà Phân Phối cụ thể trên thanh trên trước khi ghi nhận chi phí');
      return;
    }
    try {
      setSavingExpense(true);
      await createOperatingExpense({
        distributorId: specificDistId,
        category: expenseForm.category,
        amount: Number(expenseForm.amount),
        expenseDate: expenseForm.expenseDate,
        description: expenseForm.description.trim(),
      });
      notify.success('Đã ghi nhận khoản chi phí vận hành!');
      setIsModalOpen(false);
      setExpenseForm({
        category: 'LOGISTICS',
        amount: '',
        expenseDate: new Date().toISOString().slice(0, 10),
        description: '',
      });
      loadData();
    } catch (err) {
      notify.error(err.message || 'Lỗi khi lưu khoản chi phí');
    } finally {
      setSavingExpense(false);
    }
  };

  const handleDeleteExpense = async (exp) => {
    const ok = await confirm({
      title: 'Xóa khoản chi phí vận hành',
      message: `Bạn có chắc chắn muốn xóa khoản chi phí ${exp.expenseCode || `#${exp.id}`} (${formatVnd(exp.amount)})?`,
      confirmText: 'Xóa',
      variant: 'danger',
    });
    if (!ok) return;
    try {
      await deleteOperatingExpense(exp.id);
      notify.success('Đã xóa khoản chi phí');
      loadData();
    } catch (err) {
      notify.error(err.message || 'Không thể xóa khoản chi phí');
    }
  };

  const summary = data?.summary || {};
  const monthlySeries = data?.monthlySeries || [];
  const expenseCategories = data?.expenseCategoryBreakdown || [];
  const paymentMethods = data?.paymentMethodBreakdown || [];
  const expenses = data?.expenses || [];

  return (
    <div className="fin-rpt-page">
      <div className="fin-rpt-header">
        <div className="fin-rpt-title">
          <h1>Báo cáo Dòng tiền Thu - Chi & Chi phí Vận hành</h1>
          <p>Theo dõi dòng tiền thực thu từ thanh toán, thực chi đặt hàng PO, và chi phí vận hành theo tháng</p>
        </div>
        <div className="fin-rpt-actions">
          <div className="fin-filter-field">
            <select value={fiscalYear} onChange={(e) => setFiscalYear(Number(e.target.value))}>
              <option value={2025}>Năm 2025</option>
              <option value={2026}>Năm 2026</option>
              <option value={2027}>Năm 2027</option>
            </select>
          </div>
          <button type="button" className="fin-btn-outline" onClick={() => setIsModalOpen(true)}>
            <Plus size={14} />
            <span>Ghi nhận Chi phí</span>
          </button>
          <button type="button" className="fin-btn-outline" onClick={loadData}>
            <RotateCw size={14} />
            <span>Làm mới</span>
          </button>
          <button
            type="button"
            className="fin-btn-primary"
            onClick={() => exportFinanceReportExcel('cash-flow', { fiscalYear })}
          >
            <Download size={14} />
            <span>Xuất Excel</span>
          </button>
        </div>
      </div>

      {error && <div className="fin-error-box">{error}</div>}

      <div className="fin-kpi-grid">
        <div className="fin-kpi-card green">
          <span className="fin-kpi-label">Tổng Dòng tiền Thu (Cash In)</span>
          <strong className="fin-kpi-val green">{formatVnd(summary.totalCashIn || 0)}</strong>
          <span className="fin-kpi-sub">{summary.paymentsCount || 0} giao dịch thu tiền</span>
        </div>
        <div className="fin-kpi-card amber">
          <span className="fin-kpi-label">Thực chi Nhập hàng PO</span>
          <strong className="fin-kpi-val">{formatVnd(summary.totalPoOut || 0)}</strong>
          <span className="fin-kpi-sub">Đã trừ {formatVnd(summary.totalPromoSavings || 0)} thu hồi KM</span>
        </div>
        <div className="fin-kpi-card red">
          <span className="fin-kpi-label">Chi phí Vận hành (OPEX)</span>
          <strong className="fin-kpi-val red">{formatVnd(summary.totalExpenseOut || 0)}</strong>
          <span className="fin-kpi-sub">{summary.expensesCount || 0} khoản chi ghi nhận</span>
        </div>
        <div className="fin-kpi-card">
          <span className="fin-kpi-label">Dòng tiền Thuần (Net Cash Flow)</span>
          <strong className={`fin-kpi-val ${(summary.netCashFlow || 0) >= 0 ? 'blue' : 'red'}`}>
            {formatVnd(summary.netCashFlow || 0)}
          </strong>
          <span className="fin-kpi-sub">Thu vào − (Chi PO + Chi phí vận hành)</span>
        </div>
      </div>

      <FinanceChartCard
        title={`Biểu đồ Dòng tiền 12 Tháng — Năm ${fiscalYear}`}
        subtitle="So sánh Thu tiền khách hàng, Chi đặt PO thực trả, Chi phí vận hành và Dòng tiền thuần"
        isEmpty={!loading && monthlySeries.every((m) => m.cashIn === 0 && m.totalOut === 0)}
      >
        <div className="fin-chart-box">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={monthlySeries} margin={{ top: 12, right: 16, left: 8, bottom: 8 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
              <XAxis dataKey="period" tick={{ fontSize: 12, fill: '#475569' }} />
              <YAxis tickFormatter={formatCompactVnd} tick={{ fontSize: 12, fill: '#64748b' }} />
              <Tooltip formatter={(val) => formatVnd(val)} />
              <Legend />
              <Bar dataKey="cashIn" name="Tiền thu (Cash In)" fill="#059669" radius={[4, 4, 0, 0]} />
              <Bar dataKey="poOut" name="Chi đặt PO" fill="#0066da" radius={[4, 4, 0, 0]} />
              <Bar dataKey="expenseOut" name="Chi phí vận hành" fill="#f59e0b" radius={[4, 4, 0, 0]} />
              <Line
                type="monotone"
                dataKey="netCashFlow"
                name="Dòng tiền thuần"
                stroke="#dc2626"
                strokeWidth={2.2}
                dot={{ r: 3 }}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </FinanceChartCard>

      <div className="fin-charts-grid">
        <FinanceChartCard
          title="Cơ cấu Chi phí Vận hành (OPEX)"
          subtitle="Tỷ trọng chi phí theo hạng mục"
          isEmpty={!loading && expenseCategories.length === 0}
        >
          <DonutBreakdownChart
            items={expenseCategories}
            centerTitle="Tổng chi phí"
            centerValue={formatCompactVnd(summary.totalExpenseOut || 0)}
          />
        </FinanceChartCard>

        <FinanceChartCard
          title="Phương thức Thu tiền"
          subtitle="Tỷ trọng dòng tiền vào theo phương thức thanh toán"
          isEmpty={!loading && paymentMethods.length === 0}
        >
          <DonutBreakdownChart
            items={paymentMethods}
            centerTitle="Tổng thu"
            centerValue={formatCompactVnd(summary.totalCashIn || 0)}
          />
        </FinanceChartCard>
      </div>

      <DmsSectionPanel title="Sổ Chi phí Vận hành đã ghi nhận" count={expenses.length} noPadding>
        <div className="dms-ledger-table-wrap">
          <table className="dms-ledger-table">
            <thead>
              <tr>
                <th>Mã chứng từ</th>
                <th>Ngày chi</th>
                <th>NPP</th>
                <th>Hạng mục</th>
                <th>Nội dung chi phí</th>
                <th className="text-right">Số tiền</th>
                <th className="text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan="7" className="fin-empty-row">Đang tải sổ chi phí...</td>
                </tr>
              ) : expenses.length === 0 ? (
                <tr>
                  <td colSpan="7" className="fin-empty-row">Chưa có khoản chi phí nào trong năm {fiscalYear}.</td>
                </tr>
              ) : (
                expenses.map((exp) => (
                  <tr key={exp.id}>
                    <td><strong>{exp.expenseCode}</strong></td>
                    <td>{exp.expenseDate}</td>
                    <td>{exp.distributorName}</td>
                    <td><span className="fin-badge unpaid">{exp.categoryLabel}</span></td>
                    <td>{exp.description || '—'}</td>
                    <td className="text-right" style={{ fontWeight: 700, color: '#dc2626' }}>
                      {formatVnd(exp.amount)}
                    </td>
                    <td className="text-right">
                      <button
                        type="button"
                        className="cf-del-btn"
                        title="Xóa khoản chi phí"
                        onClick={() => handleDeleteExpense(exp)}
                      >
                        <Trash2 size={14} />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </DmsSectionPanel>

      {isModalOpen && (
        <div className="cf-modal-overlay" onClick={() => setIsModalOpen(false)}>
          <div className="cf-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="cf-modal-header">
              <h3>Ghi nhận Chi phí Vận hành mới</h3>
              <button type="button" className="cf-modal-close" onClick={() => setIsModalOpen(false)}>
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleSaveExpense}>
              <div className="cf-modal-body">
                <div className="cf-field">
                  <label>Hạng mục chi phí *</label>
                  <select
                    value={expenseForm.category}
                    onChange={(e) => setExpenseForm({ ...expenseForm, category: e.target.value })}
                  >
                    <option value="RENT">Thuê kho & Mặt bằng</option>
                    <option value="SALARY">Lương nhân sự & Hoa hồng</option>
                    <option value="LOGISTICS">Vận chuyển & Xăng dầu</option>
                    <option value="MARKETING">Marketing & Trưng bày</option>
                    <option value="UTILITY">Điện nước & Vận hành</option>
                    <option value="OTHER">Chi phí khác</option>
                  </select>
                </div>
                <div className="cf-field">
                  <label>Số tiền (VNĐ) *</label>
                  <input
                    type="number"
                    min="1000"
                    step="1000"
                    placeholder="VD: 5000000"
                    value={expenseForm.amount}
                    onChange={(e) => setExpenseForm({ ...expenseForm, amount: e.target.value })}
                    required
                  />
                </div>
                <div className="cf-field">
                  <label>Ngày chi *</label>
                  <input
                    type="date"
                    value={expenseForm.expenseDate}
                    onChange={(e) => setExpenseForm({ ...expenseForm, expenseDate: e.target.value })}
                    required
                  />
                </div>
                <div className="cf-field">
                  <label>Diễn giải chi tiết</label>
                  <input
                    type="text"
                    placeholder="VD: Thanh toán tiền thuê kho tháng 11..."
                    value={expenseForm.description}
                    onChange={(e) => setExpenseForm({ ...expenseForm, description: e.target.value })}
                  />
                </div>
              </div>
              <div className="cf-modal-footer">
                <button type="button" className="fin-btn-outline" onClick={() => setIsModalOpen(false)}>
                  Hủy
                </button>
                <button type="submit" className="fin-btn-primary" disabled={savingExpense}>
                  {savingExpense ? 'Đang lưu...' : 'Lưu khoản chi'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default CashFlowReport;
