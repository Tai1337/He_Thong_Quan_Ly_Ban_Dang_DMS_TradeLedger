import { useEffect, useState, useCallback, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Building2,
  Plus,
  Search,
  Edit3,
  Power,
  Users,
  Warehouse,
  ShoppingCart,
  PackageCheck,
  Receipt,
  ArrowRightCircle,
  Globe,
  X,
} from 'lucide-react';
import {
  createDistributor,
  getDistributors,
  toggleDistributorStatus,
  updateDistributor,
} from '../../../services/api';
import {
  getAdminSelectedDistributorId,
  setAdminSelectedDistributorId,
} from '../../../utils/activeDistributor';
import { useNotification } from '../../../components/Common/NotificationContext';
import './DistributorManagement.css';

const formatCurrency = (val) =>
  new Intl.NumberFormat('vi-VN').format(Math.round(Number(val || 0))) + ' đ';

const INITIAL_FORM = {
  code: '',
  name: '',
  address: '',
  phone: '',
  channel: 'GT',
  region: 'Toàn quốc',
  warehouseName: '',
  initialAccountUsername: '',
  initialAccountFullName: '',
  initialAccountPassword: '',
};

const DistributorManagement = () => {
  const { notify, confirm } = useNotification();
  const navigate = useNavigate();
  const [distributors, setDistributors] = useState([]);
  const [overview, setOverview] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [activeDistId, setActiveDistId] = useState(() => getAdminSelectedDistributorId());

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingDist, setEditingDist] = useState(null);
  const [formData, setFormData] = useState(INITIAL_FORM);
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const searchRef = useRef(search);
  useEffect(() => {
    searchRef.current = search;
  }, [search]);

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      setError('');
      const res = await getDistributors({ search: searchRef.current, status: statusFilter });
      setDistributors(res?.data || []);
      setOverview(res?.overview || null);
    } catch (err) {
      setError(err.message || 'Không thể tải danh sách Nhà Phân Phối');
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    Promise.resolve().then(() => loadData());
  }, [loadData]);

  useEffect(() => {
    const onSwitch = (e) => {
      setActiveDistId(String(e?.detail?.distributorId || getAdminSelectedDistributorId()));
    };
    window.addEventListener('dms:distributor-changed', onSwitch);
    return () => window.removeEventListener('dms:distributor-changed', onSwitch);
  }, []);

  useEffect(() => {
    if (!isModalOpen) return undefined;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setIsModalOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isModalOpen]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    loadData();
  };

  const openCreateModal = () => {
    setEditingDist(null);
    setFormData(INITIAL_FORM);
    setFormError('');
    setIsModalOpen(true);
  };

  const openEditModal = (dist) => {
    setEditingDist(dist);
    setFormData({
      code: dist.code || '',
      name: dist.name || '',
      address: dist.address || '',
      phone: dist.phone || '',
      channel: dist.channel || 'GT',
      region: dist.region || 'Toàn quốc',
      warehouseName: '',
      initialAccountUsername: '',
      initialAccountFullName: '',
      initialAccountPassword: '',
    });
    setFormError('');
    setIsModalOpen(true);
  };

  const handleSubmitModal = async (e) => {
    e.preventDefault();
    if (!formData.name.trim()) {
      setFormError('Vui lòng nhập Tên Nhà Phân Phối');
      return;
    }
    if (!editingDist && !formData.code.trim()) {
      setFormError('Vui lòng nhập Mã Nhà Phân Phối');
      return;
    }

    try {
      setSubmitting(true);
      setFormError('');
      if (editingDist) {
        await updateDistributor(editingDist.id, {
          name: formData.name,
          address: formData.address,
          phone: formData.phone,
          channel: formData.channel,
          region: formData.region,
        });
      } else {
        await createDistributor(formData);
      }
      setIsModalOpen(false);
      window.dispatchEvent(new Event('dms:distributors-updated'));
      await loadData();
    } catch (err) {
      setFormError(err.message || 'Không thể lưu thông tin Nhà Phân Phối');
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleStatus = async (dist) => {
    const isDeactivating = Boolean(dist.status);
    const ok = await confirm({
      title: isDeactivating ? 'Xác nhận ngưng hoạt động NPP' : 'Xác nhận kích hoạt lại NPP',
      message: isDeactivating
        ? `Bạn có chắc chắn muốn ngưng hoạt động Đại lý NPP "${dist.name}" (${dist.code})? Thao tác này sẽ ảnh hưởng đến nhân sự và luồng kinh doanh của NPP.`
        : `Bạn có chắc chắn muốn kích hoạt lại Đại lý NPP "${dist.name}" (${dist.code})?`,
      confirmText: isDeactivating ? 'Ngưng hoạt động' : 'Kích hoạt lại',
      cancelText: 'Hủy bỏ',
      variant: isDeactivating ? 'danger' : 'primary',
    });
    if (!ok) return;

    try {
      await toggleDistributorStatus(dist.id);
      notify.success(
        isDeactivating
          ? `Đã ngưng hoạt động NPP ${dist.code} — ${dist.name}`
          : `Đã kích hoạt lại NPP ${dist.code} — ${dist.name}`,
      );
      window.dispatchEvent(new Event('dms:distributors-updated'));
      await loadData();
    } catch (err) {
      const msg = err.message || 'Lỗi khi thay đổi trạng thái NPP';
      setError(msg);
      notify.error(msg);
    }
  };

  const handleSwitchContext = (distId) => {
    setAdminSelectedDistributorId(distId);
    setActiveDistId(String(distId));
  };

  return (
    <div className="npp-mgr-page">
      <div className="npp-mgr-header">
        <div className="npp-mgr-title">
          <h1>Quản trị Hệ thống Đại lý Nhà Phân Phối (NPP)</h1>
          <p>
            Cổng quản trị Công ty chủ quản (Masan) — Quản lý toàn bộ NPP trực thuộc, tài khoản vận hành và đối soát khuyến mãi
          </p>
        </div>
        <div className="npp-mgr-actions">
          {activeDistId !== 'ALL' && (
            <button
              type="button"
              className="npp-btn-secondary"
              onClick={() => handleSwitchContext('ALL')}
            >
              <Globe size={15} />
              <span>Xem Toàn hệ thống</span>
            </button>
          )}
          <button type="button" className="npp-btn-primary" onClick={openCreateModal}>
            <Plus size={16} />
            <span>Thêm Đại lý NPP mới</span>
          </button>
        </div>
      </div>

      {error && <div className="npp-error-banner">{error}</div>}

      {overview && (
        <div className="npp-kpi-grid">
          <div className="npp-kpi-card">
            <div className="npp-kpi-icon blue">
              <Building2 size={18} />
            </div>
            <div>
              <div className="npp-kpi-label">Tổng Đại lý NPP</div>
              <div className="npp-kpi-value">
                {overview.activeDistributors}/{overview.totalDistributors}
              </div>
              <div className="npp-kpi-sub">Đang hoạt động</div>
            </div>
          </div>

          <div className="npp-kpi-card">
            <div className="npp-kpi-icon indigo">
              <Users size={18} />
            </div>
            <div>
              <div className="npp-kpi-label">Tài khoản toàn hệ thống</div>
              <div className="npp-kpi-value">{overview.totalUsers}</div>
              <div className="npp-kpi-sub">Admin + Nhân sự các NPP</div>
            </div>
          </div>

          <div className="npp-kpi-card">
            <div className="npp-kpi-icon emerald">
              <ShoppingCart size={18} />
            </div>
            <div>
              <div className="npp-kpi-label">Doanh thu đã đóng (Toàn HT)</div>
              <div className="npp-kpi-value">{formatCurrency(overview.totalClosedRevenue)}</div>
              <div className="npp-kpi-sub">
                {overview.totalSalesOrders} SO • {overview.totalPurchaseOrders} PO
              </div>
            </div>
          </div>

          <div className="npp-kpi-card">
            <div className="npp-kpi-icon amber">
              <Receipt size={18} />
            </div>
            <div>
              <div className="npp-kpi-label">Thu hồi KM chờ duyệt</div>
              <div className="npp-kpi-value">{overview.pendingClaimsCount}</div>
              <div className="npp-kpi-sub">{overview.activePromotionsCount} CTKM đang chạy</div>
            </div>
          </div>
        </div>
      )}

      <div className="npp-toolbar">
        <form className="npp-search-form" onSubmit={handleSearchSubmit}>
          <div className="npp-search-input-wrap">
            <Search size={15} />
            <input
              type="text"
              placeholder="Tìm mã NPP, tên NPP, khu vực, SĐT..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <button type="submit" className="npp-btn-secondary">
            Tìm kiếm
          </button>
        </form>

        <select
          className="npp-filter-select"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
        >
          <option value="">Tất cả trạng thái</option>
          <option value="true">Đang hoạt động</option>
          <option value="false">Ngưng hợp tác</option>
        </select>
      </div>

      <div className="npp-table-card">
        <table className="npp-table">
          <thead>
            <tr>
              <th>Đại lý NPP</th>
              <th>Khu vực & Kênh</th>
              <th>Kho hàng trực thuộc</th>
              <th>Nhân sự & Giao dịch</th>
              <th>Dư KM chờ bù trừ PO</th>
              <th>Trạng thái</th>
              <th className="text-right">Thao tác</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan="7" className="npp-empty-cell">
                  Đang tải danh sách Nhà Phân Phối...
                </td>
              </tr>
            ) : distributors.length === 0 ? (
              <tr>
                <td colSpan="7" className="npp-empty-cell">
                  Chưa có Nhà Phân Phối phù hợp với bộ lọc.
                </td>
              </tr>
            ) : (
              distributors.map((dist) => {
                const isSelectedContext = String(activeDistId) === String(dist.id);
                return (
                  <tr key={dist.id} className={isSelectedContext ? 'npp-row-active' : ''}>
                    <td>
                      <div className="npp-name-cell">
                        <span className="npp-code-pill">{dist.code}</span>
                        <div>
                          <div className="npp-name-text">{dist.name}</div>
                          <div className="npp-sub-text">
                            {dist.address || 'Chưa cập nhật địa chỉ'} {dist.phone ? `• ${dist.phone}` : ''}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td>
                      <div className="npp-name-text">{dist.region || 'Toàn quốc'}</div>
                      <span className="npp-channel-tag">Kênh {dist.channel || 'GT'}</span>
                    </td>
                    <td>
                      <div className="npp-wh-list">
                        {(dist.warehouses || []).map((wh) => (
                          <span key={wh.id} className="npp-wh-chip">
                            <Warehouse size={11} />
                            {wh.code} ({wh.name})
                          </span>
                        ))}
                      </div>
                    </td>
                    <td>
                      <div className="npp-stats-mini">
                        <span>{dist.stats?.usersCount ?? 0} tài khoản</span>
                        <span>{dist.stats?.retailersCount ?? 0} cửa hàng</span>
                        <span>
                          {dist.stats?.salesOrdersCount ?? 0} SO / {dist.stats?.purchaseOrdersCount ?? 0} PO
                        </span>
                      </div>
                    </td>
                    <td>
                      <div className="npp-promo-balance">
                        {formatCurrency(dist.stats?.availablePromoCash || 0)}
                      </div>
                    </td>
                    <td>
                      <span className={`npp-status-badge ${dist.status ? 'active' : 'inactive'}`}>
                        {dist.status ? 'Hoạt động' : 'Tạm ngưng'}
                      </span>
                    </td>
                    <td>
                      <div className="npp-row-actions">
                        <button
                          type="button"
                          className={`npp-action-btn ${isSelectedContext ? 'selected' : ''}`}
                          onClick={() => handleSwitchContext(dist.id)}
                          title="Chuyển toàn bộ hệ thống sang NPP này"
                        >
                          <ArrowRightCircle size={13} />
                          <span>{isSelectedContext ? 'Đang chọn' : 'Vào NPP'}</span>
                        </button>
                        <button
                          type="button"
                          className="npp-action-btn"
                          onClick={() => {
                            handleSwitchContext(dist.id);
                            navigate(`/admin/users?distributorId=${dist.id}`);
                          }}
                          title="Quản lý & cấp tài khoản cho NPP này"
                        >
                          <Users size={13} />
                          <span>Tài khoản</span>
                        </button>
                        <button
                          type="button"
                          className="npp-icon-btn"
                          onClick={() => openEditModal(dist)}
                          title="Chỉnh sửa thông tin NPP"
                        >
                          <Edit3 size={14} />
                        </button>
                        <button
                          type="button"
                          className={`npp-icon-btn ${dist.status ? 'danger' : 'success'}`}
                          onClick={() => handleToggleStatus(dist)}
                          title={dist.status ? 'Ngưng hoạt động NPP' : 'Kích hoạt lại NPP'}
                        >
                          <Power size={14} />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {isModalOpen && (
        <div className="npp-modal-overlay">
          <div className="npp-modal-card">
            <div className="npp-modal-header">
              <h3>{editingDist ? `Cập nhật NPP: ${editingDist.code}` : 'Thêm Đại lý Nhà Phân Phối mới'}</h3>
              <button type="button" className="npp-modal-close" onClick={() => setIsModalOpen(false)}>
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleSubmitModal}>
              <div className="npp-modal-body">
                {formError && <div className="npp-error-banner">{formError}</div>}

                <div className="npp-form-grid">
                  <div className="npp-form-field">
                    <label>Mã NPP *</label>
                    <input
                      type="text"
                      placeholder="VD: NPP-HCM-01"
                      value={formData.code}
                      disabled={Boolean(editingDist)}
                      onChange={(e) => setFormData({ ...formData, code: e.target.value.toUpperCase() })}
                      required
                    />
                  </div>
                  <div className="npp-form-field">
                    <label>Tên Nhà Phân Phối *</label>
                    <input
                      type="text"
                      placeholder="VD: NPP Minh Phát Sài Gòn"
                      value={formData.name}
                      onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                      required
                    />
                  </div>
                </div>

                <div className="npp-form-grid">
                  <div className="npp-form-field">
                    <label>Khu vực</label>
                    <input
                      type="text"
                      placeholder="VD: TP. Hồ Chí Minh, Miền Tây..."
                      value={formData.region}
                      onChange={(e) => setFormData({ ...formData, region: e.target.value })}
                    />
                  </div>
                  <div className="npp-form-field">
                    <label>Kênh phân phối</label>
                    <select
                      value={formData.channel}
                      onChange={(e) => setFormData({ ...formData, channel: e.target.value })}
                    >
                      <option value="GT">GT (Bán lẻ truyền thống)</option>
                      <option value="MT">MT (Siêu thị / Chuỗi hiện đại)</option>
                      <option value="KA">KA (Key Account / Horeca)</option>
                    </select>
                  </div>
                </div>

                <div className="npp-form-grid">
                  <div className="npp-form-field">
                    <label>Số điện thoại liên hệ</label>
                    <input
                      type="text"
                      placeholder="090xxxxxxx"
                      value={formData.phone}
                      onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                    />
                  </div>
                  <div className="npp-form-field">
                    <label>Địa chỉ trụ sở / kho</label>
                    <input
                      type="text"
                      placeholder="Số nhà, đường, quận/huyện..."
                      value={formData.address}
                      onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                    />
                  </div>
                </div>

                {!editingDist && (
                  <>
                    <div className="npp-form-field">
                      <label>Tên Kho chính (tự khởi tạo cho NPP)</label>
                      <input
                        type="text"
                        placeholder="Mặc định: Kho chính <Tên NPP>"
                        value={formData.warehouseName}
                        onChange={(e) => setFormData({ ...formData, warehouseName: e.target.value })}
                      />
                    </div>

                    <div className="npp-section-divider">
                      <PackageCheck size={14} />
                      <span>Cấp tài khoản Kế toán NPP ban đầu (Không bắt buộc)</span>
                    </div>

                    <div className="npp-form-grid three-cols">
                      <div className="npp-form-field">
                        <label>Username Kế toán</label>
                        <input
                          type="text"
                          placeholder="VD: kt_minhphat"
                          value={formData.initialAccountUsername}
                          onChange={(e) =>
                            setFormData({ ...formData, initialAccountUsername: e.target.value })
                          }
                        />
                      </div>
                      <div className="npp-form-field">
                        <label>Họ tên Kế toán</label>
                        <input
                          type="text"
                          placeholder="Nguyễn Văn A"
                          value={formData.initialAccountFullName}
                          onChange={(e) =>
                            setFormData({ ...formData, initialAccountFullName: e.target.value })
                          }
                        />
                      </div>
                      <div className="npp-form-field">
                        <label>Mật khẩu khởi tạo</label>
                        <input
                          type="password"
                          placeholder="Mặc định: 123456"
                          value={formData.initialAccountPassword}
                          onChange={(e) =>
                            setFormData({ ...formData, initialAccountPassword: e.target.value })
                          }
                        />
                      </div>
                    </div>
                  </>
                )}
              </div>

              <div className="npp-modal-footer">
                <button type="button" className="npp-btn-secondary" onClick={() => setIsModalOpen(false)}>
                  Hủy
                </button>
                <button type="submit" className="npp-btn-primary" disabled={submitting}>
                  {submitting ? 'Đang lưu...' : editingDist ? 'Lưu cập nhật' : 'Khởi tạo NPP'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default DistributorManagement;
