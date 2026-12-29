import { useEffect, useMemo, useState, useCallback, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Building2,
  Edit3,
  Search,
  Shield,
  ToggleLeft,
  ToggleRight,
  UserPlus,
  X,
} from 'lucide-react';
import {
  createUser,
  getDistributors,
  getRoles,
  getUsers,
  toggleUserStatus,
  updateUser,
} from '../../../services/api';
import { getAdminSelectedDistributorId } from '../../../utils/activeDistributor';
import { useNotification } from '../../../components/Common/NotificationContext';
import './UserManagement.css';

const EMPTY_FORM = {
  username: '',
  fullName: '',
  email: '',
  phone: '',
  password: '',
  roleId: '',
  distributorId: '',
};

const UserManagement = () => {
  const { notify, confirm } = useNotification();
  const [searchParams] = useSearchParams();
  const initialDistParam = searchParams.get('distributorId');

  const [users, setUsers] = useState([]);
  const [roles, setRoles] = useState([]);
  const [distributors, setDistributors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [filterDistId, setFilterDistId] = useState(() => {
    if (initialDistParam) return initialDistParam;
    const topSelected = getAdminSelectedDistributorId();
    return topSelected && topSelected !== 'ALL' ? topSelected : '';
  });
  const [filterRoleCode, setFilterRoleCode] = useState('');
  const [searchText, setSearchText] = useState('');

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState(null);
  const [formData, setFormData] = useState(EMPTY_FORM);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  const searchTextRef = useRef(searchText);
  useEffect(() => {
    searchTextRef.current = searchText;
  }, [searchText]);

  const loadMasterOptions = useCallback(async () => {
    try {
      const [rolesRes, distRes] = await Promise.all([getRoles(), getDistributors()]);
      const roleList = rolesRes?.data || rolesRes || [];
      const distList = distRes?.data || [];
      setRoles(roleList);
      setDistributors(distList);
      return { roleList, distList };
    } catch (err) {
      setError(err.message || 'Không thể tải danh mục vai trò / NPP');
      return { roleList: [], distList: [] };
    }
  }, []);

  const loadUsers = useCallback(async () => {
    try {
      setLoading(true);
      setError('');
      const res = await getUsers({
        distributorId: filterDistId || undefined,
        roleCode: filterRoleCode || undefined,
        search: searchTextRef.current.trim() || undefined,
      });
      setUsers(res?.data || res || []);
    } catch (err) {
      setError(err.message || 'Lỗi khi tải danh sách người dùng');
    } finally {
      setLoading(false);
    }
  }, [filterDistId, filterRoleCode]);

  useEffect(() => {
    Promise.resolve().then(() => loadMasterOptions());
  }, [loadMasterOptions]);

  useEffect(() => {
    Promise.resolve().then(() => loadUsers());
  }, [loadUsers]);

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

  const selectedRole = useMemo(
    () => roles.find((r) => String(r.id) === String(formData.roleId)),
    [roles, formData.roleId],
  );
  const isSelectedRoleAdmin = selectedRole?.code === 'ADMIN';

  const openCreateModal = () => {
    const defaultRole = roles.find((r) => r.code === 'ACCOUNTANT') || roles[0];
    const defaultDist = filterDistId && filterDistId !== 'ALL' && filterDistId !== 'HQ'
      ? filterDistId
      : distributors[0]?.id || '';
    setEditingUser(null);
    setFormData({
      ...EMPTY_FORM,
      roleId: defaultRole ? String(defaultRole.id) : '',
      distributorId: defaultRole?.code === 'ADMIN' ? '' : String(defaultDist),
    });
    setFormError('');
    setIsModalOpen(true);
  };

  const openEditModal = (u) => {
    setEditingUser(u);
    setFormData({
      username: u.username || '',
      fullName: u.fullName || '',
      email: u.email || '',
      phone: u.phone || '',
      password: '',
      roleId: u.roleId ? String(u.roleId) : '',
      distributorId: u.distributorId ? String(u.distributorId) : '',
    });
    setFormError('');
    setIsModalOpen(true);
  };

  const handleSubmitModal = async (e) => {
    e.preventDefault();
    if (!formData.fullName.trim()) {
      setFormError('Vui lòng nhập họ và tên');
      return;
    }
    if (!editingUser && (!formData.username.trim() || !formData.password.trim())) {
      setFormError('Vui lòng nhập đầy đủ tên đăng nhập và mật khẩu');
      return;
    }
    if (!editingUser && formData.password.trim().length < 6) {
      setFormError('Mật khẩu khởi tạo phải có tối thiểu 6 ký tự');
      return;
    }
    if (editingUser && formData.password.length > 0 && formData.password.trim().length < 6) {
      setFormError('Mật khẩu mới phải có tối thiểu 6 ký tự');
      return;
    }
    if (!formData.roleId) {
      setFormError('Vui lòng chọn vai trò cho tài khoản');
      return;
    }
    if (!isSelectedRoleAdmin && !formData.distributorId) {
      setFormError('Tài khoản nhân sự NPP bắt buộc phải trực thuộc một Nhà Phân Phối');
      return;
    }

    try {
      setSaving(true);
      setFormError('');
      const payload = {
        fullName: formData.fullName.trim(),
        email: formData.email.trim() || null,
        phone: formData.phone.trim() || null,
        roleId: formData.roleId,
        distributorId: isSelectedRoleAdmin ? null : formData.distributorId,
      };

      if (editingUser) {
        if (formData.password.trim()) {
          payload.password = formData.password.trim();
        }
        await updateUser(editingUser.id, payload);
      } else {
        await createUser({
          ...payload,
          username: formData.username.trim(),
          password: formData.password.trim(),
        });
      }

      setIsModalOpen(false);
      await loadUsers();
    } catch (err) {
      setFormError(err.message || 'Không thể lưu thông tin tài khoản');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStatus = async (user) => {
    const isLocking = Boolean(user.status);
    const ok = await confirm({
      title: isLocking ? 'Xác nhận khóa tài khoản' : 'Xác nhận mở khóa tài khoản',
      message: isLocking
        ? `Bạn có chắc chắn muốn khóa tài khoản "${user.fullName}" (@${user.username})? Người dùng này sẽ không thể tiếp tục đăng nhập vào hệ thống.`
        : `Bạn có chắc chắn muốn mở khóa tài khoản "${user.fullName}" (@${user.username})?`,
      confirmText: isLocking ? 'Khóa tài khoản' : 'Mở khóa',
      cancelText: 'Hủy bỏ',
      variant: isLocking ? 'danger' : 'primary',
    });
    if (!ok) return;

    try {
      await toggleUserStatus(user.id);
      notify.success(
        isLocking
          ? `Đã khóa tài khoản @${user.username}`
          : `Đã mở khóa tài khoản @${user.username}`,
      );
      await loadUsers();
    } catch (err) {
      const msg = err.message || 'Lỗi khi thay đổi trạng thái tài khoản';
      setError(msg);
      notify.error(msg);
    }
  };

  return (
    <div className="users-management-page">
      <div className="um-header">
        <div className="um-title-group">
          <h1>Quản lý Người dùng & Cấp tài khoản theo NPP</h1>
          <p>
            Công ty chủ quản (Admin) cấp và phân bổ tài khoản Kế toán, Thủ kho, NVBH, Giao hàng cho từng Đại lý NPP
          </p>
        </div>
        <button type="button" className="um-add-btn" onClick={openCreateModal}>
          <UserPlus size={16} />
          <span>Cấp tài khoản mới</span>
        </button>
      </div>

      {error && <div className="um-error-box">{error}</div>}

      <div className="um-filter-bar">
        <form
          className="um-search-group"
          onSubmit={(e) => {
            e.preventDefault();
            loadUsers();
          }}
        >
          <Search size={15} />
          <input
            type="text"
            placeholder="Tìm theo họ tên, username, email, SĐT..."
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
          />
          <button type="submit" className="um-filter-btn">
            Tìm
          </button>
        </form>

        <div className="um-filter-selects">
          <select value={filterDistId} onChange={(e) => setFilterDistId(e.target.value)}>
            <option value="">Tất cả đơn vị (Công ty & Các NPP)</option>
            <option value="HQ">Công ty chủ quản (HQ)</option>
            {distributors.map((d) => (
              <option key={d.id} value={d.id}>
                {d.code} — {d.name}
              </option>
            ))}
          </select>

          <select value={filterRoleCode} onChange={(e) => setFilterRoleCode(e.target.value)}>
            <option value="">Tất cả vai trò</option>
            {roles.map((r) => (
              <option key={r.id} value={r.code}>
                {r.name} ({r.code})
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="um-table-card">
        <table className="um-table">
          <thead>
            <tr>
              <th>Tài khoản</th>
              <th>Đơn vị / NPP trực thuộc</th>
              <th>Vai trò</th>
              <th>Liên hệ</th>
              <th>Trạng thái</th>
              <th style={{ textAlign: 'right' }}>Thao tác</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan="6" style={{ textAlign: 'center', padding: '28px' }}>
                  Đang tải danh sách người dùng...
                </td>
              </tr>
            ) : users.length === 0 ? (
              <tr>
                <td colSpan="6" style={{ textAlign: 'center', padding: '28px', color: '#64748b' }}>
                  Không tìm thấy tài khoản nào phù hợp.
                </td>
              </tr>
            ) : (
              users.map((u) => {
                const isCompanyAdmin = u.roleCode === 'ADMIN' || !u.distributorId;
                return (
                  <tr key={u.id}>
                    <td>
                      <div className="um-user-cell">
                        <div className="um-avatar-circle">
                          {(u.fullName || u.username || 'U').charAt(0).toUpperCase()}
                        </div>
                        <div>
                          <div style={{ fontWeight: 600, color: '#0f172a' }}>{u.fullName}</div>
                          <div style={{ fontSize: 12, color: '#64748b' }}>@{u.username}</div>
                        </div>
                      </div>
                    </td>
                    <td>
                      {isCompanyAdmin ? (
                        <span className="um-dist-pill hq">
                          <Shield size={12} />
                          <span>Công ty chủ quản (Masan)</span>
                        </span>
                      ) : (
                        <span className="um-dist-pill npp">
                          <Building2 size={12} />
                          <span>
                            {u.distributorCode ? `${u.distributorCode} — ` : ''}
                            {u.distributorName}
                          </span>
                        </span>
                      )}
                    </td>
                    <td>
                      <span className={`um-role-badge role-${(u.roleCode || '').toLowerCase()}`}>
                        {u.roleName || u.roleCode}
                      </span>
                    </td>
                    <td>
                      <div>{u.email || '—'}</div>
                      <div style={{ fontSize: 12, color: '#64748b' }}>{u.phone || '—'}</div>
                    </td>
                    <td>
                      <span className={`um-status-pill ${u.status ? 'active' : 'inactive'}`}>
                        {u.status ? 'Đang hoạt động' : 'Đã khóa'}
                      </span>
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      <div className="um-row-actions">
                        <button
                          type="button"
                          className="um-action-edit"
                          onClick={() => openEditModal(u)}
                          title="Chỉnh sửa vai trò / NPP trực thuộc"
                        >
                          <Edit3 size={14} />
                          <span>Sửa</span>
                        </button>
                        <button
                          type="button"
                          className="um-action-toggle"
                          onClick={() => handleToggleStatus(u)}
                          title={u.status ? 'Khóa tài khoản' : 'Mở khóa tài khoản'}
                        >
                          {u.status ? <ToggleRight size={18} color="#059669" /> : <ToggleLeft size={18} color="#94a3b8" />}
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
        <div className="um-modal-overlay">
          <div className="um-modal-box">
            <div className="um-modal-header">
              <h3>{editingUser ? `Cập nhật tài khoản: @${editingUser.username}` : 'Cấp tài khoản mới'}</h3>
              <button type="button" className="um-modal-close" onClick={() => setIsModalOpen(false)}>
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleSubmitModal}>
              <div className="um-modal-body">
                {formError && <div className="um-error-box">{formError}</div>}

                <div className="um-form-row-2">
                  <div className="um-form-group">
                    <label>Tên đăng nhập *</label>
                    <input
                      type="text"
                      value={formData.username}
                      disabled={Boolean(editingUser)}
                      onChange={(e) => setFormData({ ...formData, username: e.target.value })}
                      placeholder="VD: ketoan_hcm01"
                      required
                    />
                  </div>
                  <div className="um-form-group">
                    <label>Họ và tên *</label>
                    <input
                      type="text"
                      value={formData.fullName}
                      onChange={(e) => setFormData({ ...formData, fullName: e.target.value })}
                      placeholder="Nguyễn Văn A"
                      required
                    />
                  </div>
                </div>

                <div className="um-form-row-2">
                  <div className="um-form-group">
                    <label>Vai trò *</label>
                    <select
                      value={formData.roleId}
                      onChange={(e) => {
                        const nextRoleId = e.target.value;
                        const nextRole = roles.find((r) => String(r.id) === String(nextRoleId));
                        setFormData({
                          ...formData,
                          roleId: nextRoleId,
                          distributorId:
                            nextRole?.code === 'ADMIN'
                              ? ''
                              : formData.distributorId || (distributors[0]?.id ? String(distributors[0].id) : ''),
                        });
                      }}
                      required
                    >
                      <option value="">-- Chọn vai trò --</option>
                      {roles.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.name} ({r.code})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="um-form-group">
                    <label>Thuộc Nhà Phân Phối *</label>
                    {isSelectedRoleAdmin ? (
                      <input type="text" value="Công ty chủ quản (Toàn hệ thống)" disabled />
                    ) : (
                      <select
                        value={formData.distributorId}
                        onChange={(e) => setFormData({ ...formData, distributorId: e.target.value })}
                        required
                      >
                        <option value="">-- Chọn NPP trực thuộc --</option>
                        {distributors.map((d) => (
                          <option key={d.id} value={d.id}>
                            {d.code} — {d.name}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                </div>

                <div className="um-form-row-2">
                  <div className="um-form-group">
                    <label>Email</label>
                    <input
                      type="email"
                      value={formData.email}
                      onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                      placeholder="email@npp.vn"
                    />
                  </div>
                  <div className="um-form-group">
                    <label>Số điện thoại</label>
                    <input
                      type="text"
                      value={formData.phone}
                      onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                      placeholder="090xxxxxxx"
                    />
                  </div>
                </div>

                <div className="um-form-group">
                  <label>
                    {editingUser ? 'Đổi mật khẩu mới (Để trống nếu giữ nguyên)' : 'Mật khẩu khởi tạo *'}
                  </label>
                  <input
                    type="password"
                    value={formData.password}
                    onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                    placeholder={editingUser ? 'Nhập nếu muốn reset mật khẩu (tối thiểu 6 ký tự)' : 'Tối thiểu 6 ký tự'}
                    minLength={6}
                    required={!editingUser}
                  />
                </div>
              </div>

              <div className="um-modal-footer">
                <button type="button" className="um-btn-cancel" onClick={() => setIsModalOpen(false)}>
                  Hủy
                </button>
                <button type="submit" className="um-btn-submit" disabled={saving}>
                  {saving ? 'Đang lưu...' : editingUser ? 'Lưu thay đổi' : 'Cấp tài khoản'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default UserManagement;
