import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Building2,
  CheckCircle2,
  Clock,
  Image as ImageIcon,
  Landmark,
  Loader2,
  MapPin,
  Package,
  Plus,
  Search,
  ShieldCheck,
  Store,
  Trash2,
  Upload,
  User,
  UserCheck,
  XCircle,
} from 'lucide-react';
import LocationPickerMap from '../../../components/Map/LocationPickerMap';
import { useNotification } from '../../../components/Common/NotificationContext';
import {
  approveAdminShopRegistration,
  createAdminShopBanner,
  deleteAdminShopBanner,
  getAdminCategoriesMedia,
  getAdminProductsMedia,
  getAdminShopBanners,
  getAdminShopRegistrationDetail,
  getAdminShopRegistrations,
  getDistributors,
  rejectAdminShopRegistration,
  updateAdminCategoryImage,
  updateAdminDistributorBank,
  updateAdminProductImages,
  updateAdminShopBanner,
} from '../../../services/api';
import { getCloudinaryImageUrl, uploadImageToCloudinary } from '../../../utils/cloudinary';
import './CustomerApprovals.css';

const STATUS_META = {
  PENDING_APPROVAL: { label: 'Chờ duyệt', cls: 'pending' },
  APPROVED: { label: 'Đã duyệt', cls: 'approved' },
  REJECTED: { label: 'Đã từ chối', cls: 'rejected' },
  SUSPENDED: { label: 'Tạm khóa', cls: 'rejected' },
};

const BANK_CODES = [
  { code: 'MB', name: 'MB Bank (TMCP Quân Đội)' },
  { code: 'VCB', name: 'Vietcombank' },
  { code: 'TCB', name: 'Techcombank' },
  { code: 'ACB', name: 'ACB (Á Châu)' },
  { code: 'BIDV', name: 'BIDV' },
  { code: 'ICB', name: 'VietinBank' },
  { code: 'VPB', name: 'VPBank' },
  { code: 'TPB', name: 'TPBank' },
  { code: 'STB', name: 'Sacombank' },
];

const BANNER_PLACEMENTS = [
  {
    value: 'HERO_MAIN',
    label: 'Slider Quảng Cáo Chính (Trái — Tỷ lệ 2.5:1)',
    short: 'Slider Chính',
    hint: 'Hiển thị ô lớn bên trái đầu trang chủ, tự động trượt nếu có nhiều ảnh',
  },
  {
    value: 'HERO_SIDE',
    label: 'Banner Quảng Cáo Phụ (Phải — 2 ô xếp dọc)',
    short: 'Banner Phụ (Phải)',
    hint: 'Hiển thị 2 banner quảng cáo xếp dọc bên phải slider chính (tối đa 2 ô đầu)',
  },
  {
    value: 'SHORTCUT',
    label: 'Icon Chiến Dịch / Tiện Ích Nhanh (Hàng dưới banner)',
    short: 'Icon Chiến Dịch',
    hint: 'Hiển thị thành hàng icon vuông phía dưới banner chính (nên dùng ảnh vuông 1:1)',
  },
  {
    value: 'CAMPAIGN_STRIP',
    label: 'Banner Ngang Chiến Dịch Toàn Chiều Rộng',
    short: 'Banner Ngang',
    hint: 'Dải banner chiến dịch rộng 100% đặt ngay phía trên danh sách sản phẩm',
  },
];

const EMPTY_BANNER_FORM = {
  title: '',
  subtitle: '',
  badgeText: '',
  campaignTag: '',
  placement: 'HERO_MAIN',
  imageUrl: '',
  cloudinaryPublicId: '',
  linkUrl: '/shop',
  startDate: '',
  endDate: '',
  sortOrder: 0,
};

export default function CustomerApprovals() {
  const [searchParams] = useSearchParams();
  const { notify, confirm } = useNotification();

  const [mainTab, setMainTab] = useState(() => {
    const t = searchParams.get('tab');
    return t === 'banners' || t === 'products_bank' ? t : 'approvals';
  });

  useEffect(() => {
    const t = searchParams.get('tab');
    const resolved = t === 'banners' || t === 'products_bank' ? t : 'approvals';
    Promise.resolve().then(() => setMainTab(resolved));
  }, [searchParams]);

  // ==================== TAB 1: CUSTOMER APPROVALS ====================
  const [statusFilter, setStatusFilter] = useState('PENDING_APPROVAL');
  const [typeFilter, setTypeFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const [registrations, setRegistrations] = useState([]);
  const [summary, setSummary] = useState({
    pendingCount: 0,
    approvedCount: 0,
    rejectedCount: 0,
    totalCount: 0,
  });
  const [listLoading, setListLoading] = useState(true);

  const [selectedId, setSelectedId] = useState(() => searchParams.get('id') || '');
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailData, setDetailData] = useState(null);

  const [reviewForm, setReviewForm] = useState(null);
  const [rejectReason, setRejectReason] = useState('');
  const [actionLoading, setActionLoading] = useState(false);

  // ==================== TAB 2: CLOUDINARY BANNERS & CAMPAIGNS ====================
  const [banners, setBanners] = useState([]);
  const [bannerFilterSlot, setBannerFilterSlot] = useState('ALL');
  const [editingBannerId, setEditingBannerId] = useState('');
  const [bannerForm, setBannerForm] = useState(EMPTY_BANNER_FORM);
  const [bannerUploading, setBannerUploading] = useState(false);
  const [bannerSaving, setBannerSaving] = useState(false);

  // ==================== TAB 3: CATEGORY & PRODUCT IMAGES & DISTRIBUTOR BANK ====================
  const [categoriesMedia, setCategoriesMedia] = useState([]);
  const [uploadingCategoryId, setUploadingCategoryId] = useState('');
  const [productSearch, setProductSearch] = useState('');
  const [productsMedia, setProductsMedia] = useState([]);
  const [uploadingProductId, setUploadingProductId] = useState('');
  const [distributors, setDistributors] = useState([]);
  const [bankEdits, setBankEdits] = useState({});
  const [savingBankId, setSavingBankId] = useState('');

  const loadRegistrations = useCallback(async () => {
    setListLoading(true);
    try {
      const res = await getAdminShopRegistrations({
        status: statusFilter,
        accountType: typeFilter,
        search: search.trim() || undefined,
      });
      setRegistrations(res.data || []);
      if (res.summary) setSummary(res.summary);
      if (!selectedId && res.data?.length > 0) {
        setSelectedId(res.data[0].id);
      }
    } catch (err) {
      notify.error(err.message || 'Không thể tải danh sách hồ sơ');
    } finally {
      setListLoading(false);
    }
  }, [statusFilter, typeFilter, search, selectedId, notify]);

  useEffect(() => {
    if (mainTab === 'approvals') {
      Promise.resolve().then(() => loadRegistrations());
    }
  }, [mainTab, loadRegistrations]);

  const loadDetail = useCallback(async (id) => {
    if (!id) {
      setDetailData(null);
      setReviewForm(null);
      return;
    }
    setDetailLoading(true);
    try {
      const res = await getAdminShopRegistrationDetail(id);
      const cust = res.data?.customer;
      const dists = res.data?.distributors || [];
      setDetailData(res.data);
      const defaultDistId =
        cust?.distributor?.id ||
        cust?.preferredDistributorId ||
        dists[0]?.id ||
        '';
      setReviewForm({
        distributorId: defaultDistId,
        fullName: cust?.fullName || '',
        storeName: cust?.storeName || '',
        address: cust?.address || '',
        latitude: cust?.latitude ?? '',
        longitude: cust?.longitude ?? '',
        retailerCode: cust?.retailerCode || '',
        linkRetailerId: '',
        addressVerified: Boolean(cust?.addressVerified),
        coordinatesVerified: Boolean(cust?.coordinatesVerified),
      });
      setRejectReason(cust?.rejectionReason || '');
    } catch (err) {
      notify.error(err.message || 'Không thể tải chi tiết hồ sơ');
    } finally {
      setDetailLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    if (mainTab === 'approvals' && selectedId) {
      Promise.resolve().then(() => loadDetail(selectedId));
    }
  }, [mainTab, selectedId, loadDetail]);

  const loadBanners = useCallback(async () => {
    try {
      const res = await getAdminShopBanners();
      setBanners(res.data || []);
    } catch {
      setBanners([]);
    }
  }, []);

  const loadProductsAndBanks = useCallback(async () => {
    try {
      const [cRes, pRes, dRes] = await Promise.all([
        getAdminCategoriesMedia(),
        getAdminProductsMedia(productSearch.trim()),
        getDistributors(),
      ]);
      setCategoriesMedia(cRes.data || []);
      setProductsMedia(pRes.data || []);
      const dists = dRes.data || [];
      setDistributors(dists);
      const nextBank = {};
      dists.forEach((d) => {
        nextBank[d.id] = {
          bankCode: d.bankCode || 'MB',
          bankName: d.bankName || 'MB Bank (TMCP Quân Đội)',
          bankAccountNo: d.bankAccountNo || '',
          bankAccountName: d.bankAccountName || '',
        };
      });
      setBankEdits(nextBank);
    } catch {
      // ignore
    }
  }, [productSearch]);

  useEffect(() => {
    if (mainTab === 'banners') {
      Promise.resolve().then(() => loadBanners());
    } else if (mainTab === 'products_bank') {
      Promise.resolve().then(() => loadProductsAndBanks());
    }
  }, [mainTab, loadBanners, loadProductsAndBanks]);

  const reviewDistributorId = reviewForm?.distributorId || '';
  const selectedDistributorObj = useMemo(() => {
    if (!detailData?.distributors || !reviewDistributorId) return null;
    return detailData.distributors.find((d) => String(d.id) === String(reviewDistributorId));
  }, [detailData, reviewDistributorId]);

  const handleApprove = async () => {
    if (!reviewForm || !selectedId) return;
    if (!reviewForm.addressVerified || !reviewForm.coordinatesVerified) {
      notify.error('Vui lòng tick xác nhận đã kiểm tra thông tin, địa chỉ và tọa độ GPS trước khi duyệt');
      return;
    }
    if (!reviewForm.distributorId) {
      notify.error('Vui lòng chọn Nhà Phân Phối phụ trách');
      return;
    }
    if (reviewForm.latitude === '' || reviewForm.longitude === '') {
      notify.error('Vui lòng xác nhận tọa độ GPS trên bản đồ');
      return;
    }

    setActionLoading(true);
    try {
      await approveAdminShopRegistration(selectedId, {
        ...reviewForm,
        latitude: Number(reviewForm.latitude),
        longitude: Number(reviewForm.longitude),
        linkRetailerId: reviewForm.linkRetailerId || null,
      });
      notify.success('Đã duyệt hồ sơ khách hàng & tạo/cập nhật tọa độ Điểm bán thành công!');
      await loadRegistrations();
      await loadDetail(selectedId);
    } catch (err) {
      notify.error(err.message || 'Phê duyệt thất bại');
    } finally {
      setActionLoading(false);
    }
  };

  const handleReject = async () => {
    if (!selectedId) return;
    if (!rejectReason.trim()) {
      notify.error('Vui lòng nhập lý do từ chối để khách hàng chỉnh sửa');
      return;
    }
    setActionLoading(true);
    try {
      await rejectAdminShopRegistration(selectedId, rejectReason.trim());
      notify.success('Đã từ chối hồ sơ và gửi thông báo lý do cho khách hàng');
      await loadRegistrations();
      await loadDetail(selectedId);
    } catch (err) {
      notify.error(err.message || 'Từ chối hồ sơ thất bại');
    } finally {
      setActionLoading(false);
    }
  };

  // Cloudinary Banner / Campaign Upload (hỗ trợ chọn nhiều ảnh cùng lúc cho Slider Chính!)
  const handleBannerFileUpload = async (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;

    // Nếu chọn nhiều ảnh cùng lúc ở Slider Chính (và không phải đang sửa 1 banner cũ) -> tự động tạo lần lượt các slide!
    if (files.length > 1 && !editingBannerId && bannerForm.placement === 'HERO_MAIN') {
      setBannerUploading(true);
      let createdCount = 0;
      const baseOrder =
        banners
          .filter((b) => b.placement === 'HERO_MAIN')
          .reduce((max, b) => Math.max(max, Number(b.sortOrder || 0)), 0) + 1;

      try {
        for (let i = 0; i < files.length; i += 1) {
          const uploaded = await uploadImageToCloudinary(files[i], {
            mode: 'admin',
            folder: 'campaigns',
          });
          await createAdminShopBanner({
            placement: 'HERO_MAIN',
            imageUrl: uploaded.secureUrl || uploaded.url,
            cloudinaryPublicId: uploaded.publicId || '',
            linkUrl: bannerForm.linkUrl || '/shop',
            startDate: bannerForm.startDate || null,
            endDate: bannerForm.endDate || null,
            sortOrder: baseOrder + i,
          });
          createdCount += 1;
        }
        notify.success(`Đã tải lên và thêm ${createdCount} ảnh vào Slider Chính!`);
        await loadBanners();
      } catch (err) {
        notify.error(
          createdCount > 0
            ? `Đã thêm ${createdCount}/${files.length} ảnh. Lỗi: ${err.message}`
            : err.message || 'Tải nhiều ảnh thất bại',
        );
        if (createdCount > 0) await loadBanners();
      } finally {
        setBannerUploading(false);
      }
      return;
    }

    setBannerUploading(true);
    try {
      const uploaded = await uploadImageToCloudinary(files[0], {
        mode: 'admin',
        folder: 'campaigns',
      });
      setBannerForm((prev) => ({
        ...prev,
        imageUrl: uploaded.secureUrl || uploaded.url,
        cloudinaryPublicId: uploaded.publicId || '',
      }));
      notify.success('Đã tải ảnh quảng cáo lên Cloudinary!');
    } catch (err) {
      notify.error(err.message || 'Tải ảnh banner thất bại');
    } finally {
      setBannerUploading(false);
    }
  };

  const handleSaveBanner = async (e) => {
    e.preventDefault();
    setBannerSaving(true);
    try {
      const payload = {
        ...bannerForm,
        startDate: bannerForm.startDate || null,
        endDate: bannerForm.endDate || null,
      };
      if (editingBannerId) {
        await updateAdminShopBanner(editingBannerId, payload);
        notify.success('Đã cập nhật banner chiến dịch');
      } else {
        await createAdminShopBanner(payload);
        notify.success('Đã thêm banner quảng cáo / chiến dịch mới');
      }
      setEditingBannerId('');
      setBannerForm(EMPTY_BANNER_FORM);
      await loadBanners();
    } catch (err) {
      notify.error(err.message || 'Lưu banner thất bại');
    } finally {
      setBannerSaving(false);
    }
  };

  const handleEditBanner = (b) => {
    setEditingBannerId(b.id);
    setBannerForm({
      title: b.title || '',
      subtitle: b.subtitle || '',
      badgeText: b.badgeText || '',
      campaignTag: b.campaignTag || '',
      placement: b.placement || 'HERO_MAIN',
      imageUrl: b.imageUrl || '',
      cloudinaryPublicId: b.cloudinaryPublicId || '',
      linkUrl: b.linkUrl || '/shop',
      startDate: b.startDate ? new Date(b.startDate).toISOString().slice(0, 10) : '',
      endDate: b.endDate ? new Date(b.endDate).toISOString().slice(0, 10) : '',
      sortOrder: b.sortOrder ?? 0,
    });
  };

  const handleCategoryImageUpload = async (categoryId, file) => {
    if (!file) return;
    setUploadingCategoryId(categoryId);
    try {
      const uploaded = await uploadImageToCloudinary(file, {
        mode: 'admin',
        folder: 'categories',
      });
      const url = uploaded.secureUrl || uploaded.url;
      await updateAdminCategoryImage(categoryId, url);
      setCategoriesMedia((prev) =>
        prev.map((c) => (c.id === categoryId ? { ...c, imageUrl: url } : c)),
      );
      notify.success('Đã cập nhật ảnh danh mục trên Cloudinary');
    } catch (err) {
      notify.error(err.message || 'Tải ảnh danh mục thất bại');
    } finally {
      setUploadingCategoryId('');
    }
  };

  const filteredBanners = useMemo(
    () =>
      bannerFilterSlot === 'ALL'
        ? banners
        : banners.filter((b) => b.placement === bannerFilterSlot),
    [banners, bannerFilterSlot],
  );

  const handleDeleteBanner = async (id) => {
    const ok = await confirm('Bạn có chắc muốn xóa banner này khỏi Web Bán Hàng?');
    if (!ok) return;
    try {
      await deleteAdminShopBanner(id);
      notify.success('Đã xóa banner');
      await loadBanners();
    } catch (err) {
      notify.error(err.message || 'Xóa banner thất bại');
    }
  };

  const handleProductImageUpload = async (productId, field, file) => {
    if (!file) return;
    setUploadingProductId(`${productId}-${field}`);
    try {
      const uploaded = await uploadImageToCloudinary(file, {
        mode: 'admin',
        folder: 'products',
      });
      const url = uploaded.secureUrl || uploaded.url;
      await updateAdminProductImages(productId, { [field]: url });
      setProductsMedia((prev) =>
        prev.map((p) => (p.id === productId ? { ...p, [field]: url } : p)),
      );
      notify.success('Đã cập nhật ảnh sản phẩm trên Cloudinary');
    } catch (err) {
      notify.error(err.message || 'Tải ảnh sản phẩm thất bại');
    } finally {
      setUploadingProductId('');
    }
  };

  const handleSaveDistributorBank = async (distId) => {
    const payload = bankEdits[distId];
    if (!payload) return;
    setSavingBankId(distId);
    try {
      await updateAdminDistributorBank(distId, payload);
      notify.success('Đã lưu tài khoản nhận chuyển khoản VietQR cho NPP');
    } catch (err) {
      notify.error(err.message || 'Lưu tài khoản ngân hàng thất bại');
    } finally {
      setSavingBankId('');
    }
  };

  const customer = detailData?.customer;

  return (
    <div className="admin-approvals-page">
      <div className="approvals-header">
        <div>
          <h1>Quản trị Web Bán Hàng &amp; Duyệt Khách Hàng</h1>
          <p>
            Thẩm định hồ sơ đăng ký, xác nhận địa chỉ &amp; tọa độ GPS trên bản đồ, quản lý ảnh
            Cloudinary và tài khoản nhận VietQR theo NPP.
          </p>
        </div>
        <div className="approvals-main-tabs">
          <button
            type="button"
            className={mainTab === 'approvals' ? 'active' : ''}
            onClick={() => setMainTab('approvals')}
          >
            <UserCheck size={15} />
            <span>Duyệt Đăng Ký ({summary.pendingCount})</span>
          </button>
          <button
            type="button"
            className={mainTab === 'banners' ? 'active' : ''}
            onClick={() => setMainTab('banners')}
          >
            <ImageIcon size={15} />
            <span>Quảng Cáo &amp; Chiến Dịch</span>
          </button>
          <button
            type="button"
            className={mainTab === 'products_bank' ? 'active' : ''}
            onClick={() => setMainTab('products_bank')}
          >
            <Package size={15} />
            <span>Ảnh Danh Mục, SP &amp; Bank</span>
          </button>
        </div>
      </div>

      {/* ==================== TAB 1: DUYỆT ĐĂNG KÝ ==================== */}
      {mainTab === 'approvals' && (
        <>
          <div className="approvals-kpi-bar">
            <button
              type="button"
              className={`kpi-pill ${statusFilter === 'PENDING_APPROVAL' ? 'active warn' : ''}`}
              onClick={() => setStatusFilter('PENDING_APPROVAL')}
            >
              <Clock size={15} />
              <span>Chờ duyệt:</span>
              <strong>{summary.pendingCount}</strong>
            </button>
            <button
              type="button"
              className={`kpi-pill ${statusFilter === 'APPROVED' ? 'active ok' : ''}`}
              onClick={() => setStatusFilter('APPROVED')}
            >
              <CheckCircle2 size={15} />
              <span>Đã duyệt:</span>
              <strong>{summary.approvedCount}</strong>
            </button>
            <button
              type="button"
              className={`kpi-pill ${statusFilter === 'REJECTED' ? 'active danger' : ''}`}
              onClick={() => setStatusFilter('REJECTED')}
            >
              <XCircle size={15} />
              <span>Từ chối:</span>
              <strong>{summary.rejectedCount}</strong>
            </button>
            <button
              type="button"
              className={`kpi-pill ${statusFilter === 'ALL' ? 'active' : ''}`}
              onClick={() => setStatusFilter('ALL')}
            >
              <span>Tất cả:</span>
              <strong>{summary.totalCount}</strong>
            </button>

            <div className="kpi-filters-right">
              <select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)}>
                <option value="ALL">Mọi loại TK</option>
                <option value="STORE">Cửa hàng (STORE)</option>
                <option value="CONSUMER">Cá nhân (CONSUMER)</option>
              </select>
              <div className="approvals-search-box">
                <Search size={14} />
                <input
                  type="text"
                  placeholder="Tìm tên, SĐT, CCCD, địa chỉ..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>
            </div>
          </div>

          <div className="approvals-split-grid">
            {/* Left Queue */}
            <aside className="approvals-queue-card">
              {listLoading ? (
                <div className="queue-empty">Đang tải hồ sơ...</div>
              ) : registrations.length === 0 ? (
                <div className="queue-empty">Không có hồ sơ nào trong mục này</div>
              ) : (
                registrations.map((item) => {
                  const st = STATUS_META[item.approvalStatus] || STATUS_META.PENDING_APPROVAL;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      className={`queue-item ${String(selectedId) === String(item.id) ? 'selected' : ''}`}
                      onClick={() => setSelectedId(item.id)}
                    >
                      <div className="queue-item-top">
                        <span className="queue-type-ico">
                          {item.accountType === 'STORE' ? <Store size={14} /> : <User size={14} />}
                          <strong>{item.storeName || item.fullName}</strong>
                        </span>
                        <span className={`q-status ${st.cls}`}>{st.label}</span>
                      </div>
                      <div className="queue-item-sub">
                        <span>{item.fullName} • {item.phone}</span>
                        <small>{item.address || 'Chưa có địa chỉ'}</small>
                      </div>
                    </button>
                  );
                })
              )}
            </aside>

            {/* Right Verification Workbench */}
            <section className="approvals-detail-card">
              {detailLoading ? (
                <div className="queue-empty">
                  <Loader2 size={22} className="loc-spin" /> Đang tải chi tiết hồ sơ...
                </div>
              ) : !customer || !reviewForm ? (
                <div className="queue-empty">Chọn một hồ sơ bên trái để kiểm duyệt thông tin &amp; tọa độ GPS</div>
              ) : (
                <div className="workbench-body">
                  <div className="wb-head">
                    <div>
                      <div className="wb-badges">
                        <span className="wb-type-tag">
                          {customer.accountType === 'STORE' ? 'Cửa hàng / Điểm bán B2B' : 'Khách cá nhân B2C'}
                        </span>
                        <span
                          className={`q-status ${(STATUS_META[customer.approvalStatus] || STATUS_META.PENDING_APPROVAL).cls}`}
                        >
                          {(STATUS_META[customer.approvalStatus] || STATUS_META.PENDING_APPROVAL).label}
                        </span>
                      </div>
                      <h2>{customer.storeName || customer.fullName}</h2>
                      <small>
                        Đăng ký lúc {new Date(customer.createdAt).toLocaleString('vi-VN')} • SĐT:{' '}
                        <strong>{customer.phone}</strong>
                      </small>
                    </div>
                  </div>

                  {/* Block 1: Applicant Info + Storefront Photo */}
                  <div className="wb-section">
                    <h3>1. Thông tin định danh &amp; kinh doanh</h3>
                    <div className="wb-info-grid">
                      <div>
                        <span>Người đại diện:</span>
                        <strong>{customer.fullName}</strong>
                      </div>
                      <div>
                        <span>Số CCCD / CMND:</span>
                        <strong>{customer.idCardNumber || 'Chưa cung cấp'}</strong>
                      </div>
                      <div>
                        <span>Email:</span>
                        <strong>{customer.email || 'Chưa cung cấp'}</strong>
                      </div>
                      <div>
                        <span>SĐT liên hệ phụ:</span>
                        <strong>{customer.contactPhone || 'Không có'}</strong>
                      </div>
                      {customer.accountType === 'STORE' && (
                        <>
                          <div>
                            <span>Loại hình điểm bán:</span>
                            <strong>{customer.storeCategory || 'Chưa phân loại'}</strong>
                          </div>
                          <div>
                            <span>MST / GPKD:</span>
                            <strong>{customer.taxCode || 'Không có'}</strong>
                          </div>
                        </>
                      )}
                      <div>
                        <span>Ghi chú khách hàng:</span>
                        <strong>{customer.registrationNotes || 'Không có'}</strong>
                      </div>
                    </div>

                    {customer.storePhotoUrl && (
                      <div className="wb-photo-box">
                        <span>Ảnh mặt tiền / bảng hiệu khách gửi (Cloudinary):</span>
                        <a
                          href={customer.storePhotoUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          <img
                            src={getCloudinaryImageUrl(customer.storePhotoUrl, {
                              width: 560,
                              height: 260,
                              crop: 'fill',
                            })}
                            alt="Ảnh mặt tiền điểm bán"
                          />
                        </a>
                      </div>
                    )}
                  </div>

                  {/* Block 2: Verify & Adjust Address + GPS Map */}
                  <div className="wb-section">
                    <h3>
                      <MapPin size={15} /> 2. Kiểm tra &amp; Hiệu chỉnh Địa chỉ + Tọa độ GPS
                    </h3>
                    <div className="wb-form-grid">
                      <div className="wb-field full">
                        <label>Địa chỉ giao hàng đã chuẩn hóa *</label>
                        <input
                          type="text"
                          value={reviewForm.address}
                          onChange={(e) =>
                            setReviewForm((p) => ({ ...p, address: e.target.value }))
                          }
                        />
                      </div>
                      <div className="wb-field">
                        <label>Vĩ độ (Latitude) *</label>
                        <input
                          type="text"
                          value={reviewForm.latitude}
                          onChange={(e) =>
                            setReviewForm((p) => ({ ...p, latitude: e.target.value }))
                          }
                        />
                      </div>
                      <div className="wb-field">
                        <label>Kinh độ (Longitude) *</label>
                        <input
                          type="text"
                          value={reviewForm.longitude}
                          onChange={(e) =>
                            setReviewForm((p) => ({ ...p, longitude: e.target.value }))
                          }
                        />
                      </div>
                    </div>

                    <LocationPickerMap
                      latitude={reviewForm.latitude}
                      longitude={reviewForm.longitude}
                      searchQuery={reviewForm.address}
                      height="290px"
                      referencePoint={
                        selectedDistributorObj?.warehouse?.latitude != null
                          ? {
                              lat: selectedDistributorObj.warehouse.latitude,
                              lng: selectedDistributorObj.warehouse.longitude,
                              label: `Kho ${selectedDistributorObj.name}`,
                            }
                          : null
                      }
                      onChange={({ latitude, longitude }) =>
                        setReviewForm((prev) => ({
                          ...prev,
                          latitude: String(latitude),
                          longitude: String(longitude),
                        }))
                      }
                    />
                  </div>

                  {/* Block 3: Assign Distributor & Retailer */}
                  <div className="wb-section">
                    <h3>
                      <Building2 size={15} /> 3. Phân bổ Nhà Phân Phối &amp; Điểm bán trong DMS
                    </h3>
                    <div className="wb-form-grid">
                      <div className="wb-field full">
                        <label>Nhà Phân Phối phụ trách (sắp xếp theo khoảng cách gần nhất) *</label>
                        <select
                          value={reviewForm.distributorId}
                          onChange={(e) =>
                            setReviewForm((p) => ({
                              ...p,
                              distributorId: e.target.value,
                              linkRetailerId: '',
                            }))
                          }
                        >
                          <option value="">-- Chọn Nhà Phân Phối --</option>
                          {(detailData?.distributors || []).map((d) => (
                            <option key={d.id} value={d.id}>
                              {d.code} — {d.name}
                              {d.distanceKm !== null ? ` (Cách kho ~${d.distanceKm} km)` : ''}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="wb-field">
                        <label>Liên kết điểm bán có sẵn (tùy chọn)</label>
                        <select
                          value={reviewForm.linkRetailerId}
                          onChange={(e) =>
                            setReviewForm((p) => ({ ...p, linkRetailerId: e.target.value }))
                          }
                        >
                          <option value="">Tạo mới Điểm bán (Retailer) tự động</option>
                          {(selectedDistributorObj?.retailers || []).map((r) => (
                            <option key={r.id} value={r.id}>
                              {r.code} — {r.name} ({r.phone})
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="wb-field">
                        <label>Mã Điểm bán mới (để trống để tự sinh)</label>
                        <input
                          type="text"
                          placeholder="VD: CH-HCM-0102"
                          value={reviewForm.retailerCode}
                          disabled={Boolean(reviewForm.linkRetailerId)}
                          onChange={(e) =>
                            setReviewForm((p) => ({ ...p, retailerCode: e.target.value }))
                          }
                        />
                      </div>
                    </div>

                    <div className="wb-checklist">
                      <label className="wb-check-row">
                        <input
                          type="checkbox"
                          checked={reviewForm.addressVerified}
                          onChange={(e) =>
                            setReviewForm((p) => ({ ...p, addressVerified: e.target.checked }))
                          }
                        />
                        <span>
                          <ShieldCheck size={14} /> Đã xác minh thông tin cá nhân / cửa hàng &amp; địa chỉ giao hàng hợp lệ
                        </span>
                      </label>
                      <label className="wb-check-row">
                        <input
                          type="checkbox"
                          checked={reviewForm.coordinatesVerified}
                          onChange={(e) =>
                            setReviewForm((p) => ({ ...p, coordinatesVerified: e.target.checked }))
                          }
                        />
                        <span>
                          <MapPin size={14} /> Đã kiểm tra và xác nhận tọa độ GPS trên bản đồ chính xác
                        </span>
                      </label>
                    </div>
                  </div>

                  {/* Block 4: Approve / Reject Actions */}
                  <div className="wb-actions-bar">
                    <div className="wb-reject-group">
                      <input
                        type="text"
                        placeholder="Nhập lý do từ chối / yêu cầu bổ sung nếu hồ sơ chưa đạt..."
                        value={rejectReason}
                        onChange={(e) => setRejectReason(e.target.value)}
                      />
                      <button
                        type="button"
                        className="wb-btn-reject"
                        onClick={handleReject}
                        disabled={actionLoading}
                      >
                        <XCircle size={15} />
                        <span>Từ chối</span>
                      </button>
                    </div>
                    <button
                      type="button"
                      className="wb-btn-approve"
                      onClick={handleApprove}
                      disabled={actionLoading}
                    >
                      <CheckCircle2 size={16} />
                      <span>
                        {actionLoading
                          ? 'Đang xử lý...'
                          : customer.approvalStatus === 'APPROVED'
                            ? 'Cập nhật lại thông tin & tọa độ'
                            : 'Phê duyệt & Kích hoạt tài khoản'}
                      </span>
                    </button>
                  </div>
                </div>
              )}
            </section>
          </div>
        </>
      )}

      {/* ==================== TAB 2: QUẢNG CÁO & CHIẾN DỊCH CLOUDINARY ==================== */}
      {mainTab === 'banners' && (
        <div className="media-admin-grid">
          <form className="media-form-card" onSubmit={handleSaveBanner}>
            <div className="sec-head-bar" style={{ marginBottom: 4 }}>
              <h3>
                {editingBannerId
                  ? 'Chỉnh sửa Ảnh Quảng Cáo'
                  : 'Đăng Ảnh Quảng Cáo Web Shop (Cloudinary)'}
              </h3>
              {editingBannerId && (
                <button
                  type="button"
                  className="wb-mini-btn"
                  onClick={() => {
                    setEditingBannerId('');
                    setBannerForm(EMPTY_BANNER_FORM);
                  }}
                >
                  Hủy sửa
                </button>
              )}
            </div>

            <div className="wb-field">
              <label>Vị trí hiển thị trên Web Shop *</label>
              <select
                value={bannerForm.placement}
                onChange={(e) => setBannerForm((p) => ({ ...p, placement: e.target.value }))}
              >
                {BANNER_PLACEMENTS.map((pl) => (
                  <option key={pl.value} value={pl.value}>
                    {pl.label}
                  </option>
                ))}
              </select>
              <small className="slot-hint-text">
                {BANNER_PLACEMENTS.find((x) => x.value === bannerForm.placement)?.hint}
              </small>
            </div>

            <div className="wb-field">
              <label>
                {bannerForm.placement === 'HERO_MAIN' && !editingBannerId
                  ? 'Ảnh Quảng Cáo Slider (có thể chọn nhiều ảnh cùng lúc để chạy trượt liên tục) *'
                  : 'Ảnh Quảng Cáo (tải lên Cloudinary — hiển thị nguyên ảnh, không chèn chữ) *'}
              </label>
              <div className="banner-upload-row">
                <label className="wb-upload-btn">
                  {bannerUploading ? <Loader2 size={14} className="loc-spin" /> : <Upload size={14} />}
                  <span>
                    {bannerUploading
                      ? 'Đang tải...'
                      : bannerForm.placement === 'HERO_MAIN' && !editingBannerId
                        ? 'Chọn 1 hoặc nhiều ảnh'
                        : 'Chọn ảnh tải lên'}
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    multiple={bannerForm.placement === 'HERO_MAIN' && !editingBannerId}
                    onChange={handleBannerFileUpload}
                    disabled={bannerUploading}
                    hidden
                  />
                </label>
                <input
                  type="url"
                  placeholder="Hoặc dán URL Cloudinary..."
                  value={bannerForm.imageUrl}
                  onChange={(e) => setBannerForm((p) => ({ ...p, imageUrl: e.target.value }))}
                  required
                />
              </div>
              {bannerForm.imageUrl && (
                <img
                  src={getCloudinaryImageUrl(bannerForm.imageUrl, { width: 640, height: 220, crop: 'fill' })}
                  alt="Preview banner"
                  className="banner-preview-img"
                />
              )}
            </div>

            {bannerForm.placement === 'SHORTCUT' && (
              <div className="wb-field">
                <label>Tên hiển thị dưới Icon (tùy chọn)</label>
                <input
                  type="text"
                  placeholder="VD: Deal Hot, Giao Nhanh, Giá Sỉ..."
                  value={bannerForm.title}
                  onChange={(e) => setBannerForm((p) => ({ ...p, title: e.target.value }))}
                />
              </div>
            )}

            <div className="wb-form-grid">
              <div className="wb-field">
                <label>Link khi khách bấm (tùy chọn)</label>
                <input
                  type="text"
                  placeholder="VD: /shop hoặc /shop/auth?tab=register"
                  value={bannerForm.linkUrl}
                  onChange={(e) => setBannerForm((p) => ({ ...p, linkUrl: e.target.value }))}
                />
              </div>
              <div className="wb-field">
                <label>Thứ tự hiển thị</label>
                <input
                  type="number"
                  value={bannerForm.sortOrder}
                  onChange={(e) =>
                    setBannerForm((p) => ({ ...p, sortOrder: Number(e.target.value) || 0 }))
                  }
                />
              </div>
            </div>

            <div className="wb-form-grid">
              <div className="wb-field">
                <label>Từ ngày (tùy chọn)</label>
                <input
                  type="date"
                  value={bannerForm.startDate}
                  onChange={(e) => setBannerForm((p) => ({ ...p, startDate: e.target.value }))}
                />
              </div>
              <div className="wb-field">
                <label>Đến ngày (tùy chọn)</label>
                <input
                  type="date"
                  value={bannerForm.endDate}
                  onChange={(e) => setBannerForm((p) => ({ ...p, endDate: e.target.value }))}
                />
              </div>
            </div>

            <button type="submit" className="wb-btn-approve" disabled={bannerSaving}>
              <Plus size={15} />
              <span>
                {bannerSaving
                  ? 'Đang lưu...'
                  : editingBannerId
                    ? 'Lưu cập nhật Ảnh'
                    : 'Lưu Ảnh Quảng Cáo'}
              </span>
            </button>
          </form>

          <div className="media-list-card">
            <div className="sec-head-bar">
              <h3>Danh sách Ảnh Quảng Cáo ({filteredBanners.length})</h3>
              <div className="slot-filter-pills">
                <button
                  type="button"
                  className={bannerFilterSlot === 'ALL' ? 'active' : ''}
                  onClick={() => setBannerFilterSlot('ALL')}
                >
                  Tất cả ({banners.length})
                </button>
                {BANNER_PLACEMENTS.map((pl) => (
                  <button
                    key={pl.value}
                    type="button"
                    className={bannerFilterSlot === pl.value ? 'active' : ''}
                    onClick={() => setBannerFilterSlot(pl.value)}
                  >
                    {pl.short}
                  </button>
                ))}
              </div>
            </div>

            {filteredBanners.length === 0 ? (
              <div className="queue-empty">
                Chưa có ảnh nào ở vị trí này. Hãy chọn ảnh tải lên ở cột bên trái.
              </div>
            ) : (
              <div className="banners-list">
                {filteredBanners.map((b) => {
                  const slotMeta =
                    BANNER_PLACEMENTS.find((p) => p.value === b.placement) || BANNER_PLACEMENTS[0];
                  return (
                    <div key={b.id} className="banner-row-item">
                      <img
                        src={getCloudinaryImageUrl(b.imageUrl, { width: 300, height: 100, crop: 'fill' })}
                        alt={b.title || slotMeta.short}
                      />
                      <div className="banner-row-info">
                        <div className="banner-tags-line">
                          <span className="slot-badge">{slotMeta.short}</span>
                          <span className={`state-badge ${b.isActive ? 'on' : 'off'}`}>
                            {b.isActive ? 'Đang hiển thị' : 'Đang ẩn'}
                          </span>
                        </div>
                        <small>
                          Thứ tự: {b.sortOrder}
                          {b.linkUrl ? ` • Link: ${b.linkUrl}` : ''}
                          {b.startDate || b.endDate
                            ? ` • Lịch: ${
                                b.startDate ? new Date(b.startDate).toLocaleDateString('vi-VN') : '...'
                              } → ${
                                b.endDate ? new Date(b.endDate).toLocaleDateString('vi-VN') : '...'
                              }`
                            : ''}
                        </small>
                      </div>
                      <div className="banner-row-actions">
                        <button
                          type="button"
                          className="wb-mini-btn"
                          onClick={() => handleEditBanner(b)}
                        >
                          Sửa
                        </button>
                        <button
                          type="button"
                          className="wb-mini-btn"
                          onClick={async () => {
                            await updateAdminShopBanner(b.id, { isActive: !b.isActive });
                            loadBanners();
                          }}
                        >
                          {b.isActive ? 'Ẩn' : 'Hiện'}
                        </button>
                        <button
                          type="button"
                          className="wb-mini-btn danger"
                          onClick={() => handleDeleteBanner(b.id)}
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ==================== TAB 3: CATEGORY & PRODUCT IMAGES & DISTRIBUTOR BANK ==================== */}
      {mainTab === 'products_bank' && (
        <div className="products-bank-stack">
          <section className="media-list-card">
            <div className="sec-head-bar">
              <h3>
                <ImageIcon size={16} /> Ảnh Danh Mục trên Trang Chủ (DANH MỤC — Cloudinary)
              </h3>
            </div>
            <div className="cat-media-grid">
              {categoriesMedia.map((cat) => (
                <div key={cat.id} className="cat-media-card">
                  <div className="cat-media-circle">
                    {cat.imageUrl ? (
                      <img
                        src={getCloudinaryImageUrl(cat.imageUrl, { width: 140, height: 140, crop: 'fill' })}
                        alt={cat.name}
                      />
                    ) : (
                      <Package size={24} color="#94a3b8" />
                    )}
                  </div>
                  <strong>{cat.name}</strong>
                  <small>{cat.productCount} sản phẩm</small>
                  <label className="wb-upload-btn small">
                    {uploadingCategoryId === cat.id ? (
                      <Loader2 size={13} className="loc-spin" />
                    ) : (
                      <Upload size={13} />
                    )}
                    <span>{cat.imageUrl ? 'Đổi ảnh' : 'Tải ảnh'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => handleCategoryImageUpload(cat.id, e.target.files?.[0])}
                      hidden
                    />
                  </label>
                </div>
              ))}
            </div>
          </section>

          <section className="media-list-card">
            <div className="sec-head-bar">
              <h3>
                <Landmark size={16} /> Cấu hình Tài khoản Ngân hàng nhận VietQR theo từng NPP
              </h3>
            </div>
            <div className="bank-dist-grid">
              {distributors.map((d) => {
                const b = bankEdits[d.id] || {
                  bankCode: 'MB',
                  bankName: 'MB Bank (TMCP Quân Đội)',
                  bankAccountNo: '',
                  bankAccountName: '',
                };
                return (
                  <div key={d.id} className="bank-dist-card">
                    <strong>
                      {d.code} — {d.name}
                    </strong>
                    <div className="wb-form-grid">
                      <div className="wb-field">
                        <label>Ngân hàng</label>
                        <select
                          value={b.bankCode}
                          onChange={(e) => {
                            const found = BANK_CODES.find((x) => x.code === e.target.value);
                            setBankEdits((prev) => ({
                              ...prev,
                              [d.id]: {
                                ...b,
                                bankCode: e.target.value,
                                bankName: found?.name || e.target.value,
                              },
                            }));
                          }}
                        >
                          {BANK_CODES.map((bk) => (
                            <option key={bk.code} value={bk.code}>
                              {bk.code} — {bk.name}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="wb-field">
                        <label>Số tài khoản nhận</label>
                        <input
                          type="text"
                          placeholder="VD: 090123456789"
                          value={b.bankAccountNo}
                          onChange={(e) =>
                            setBankEdits((prev) => ({
                              ...prev,
                              [d.id]: { ...b, bankAccountNo: e.target.value },
                            }))
                          }
                        />
                      </div>
                      <div className="wb-field full">
                        <label>Tên chủ tài khoản (IN HOA không dấu)</label>
                        <input
                          type="text"
                          placeholder="CONG TY PHAN PHOI..."
                          value={b.bankAccountName}
                          onChange={(e) =>
                            setBankEdits((prev) => ({
                              ...prev,
                              [d.id]: { ...b, bankAccountName: e.target.value },
                            }))
                          }
                        />
                      </div>
                    </div>
                    <button
                      type="button"
                      className="wb-btn-approve small"
                      onClick={() => handleSaveDistributorBank(d.id)}
                      disabled={savingBankId === d.id}
                    >
                      {savingBankId === d.id ? 'Đang lưu...' : 'Lưu tài khoản VietQR'}
                    </button>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="media-list-card">
            <div className="sec-head-bar">
              <h3>
                <ImageIcon size={16} /> Quản lý Ảnh Sản Phẩm (Cloudinary)
              </h3>
              <div className="approvals-search-box">
                <Search size={14} />
                <input
                  type="text"
                  placeholder="Tìm sản phẩm theo tên / SKU..."
                  value={productSearch}
                  onChange={(e) => setProductSearch(e.target.value)}
                />
              </div>
            </div>

            <div className="prod-media-table-wrap">
              <table className="prod-media-table">
                <thead>
                  <tr>
                    <th>SKU / Tên sản phẩm</th>
                    <th>Ảnh Thùng / Chính (Cloudinary)</th>
                    <th>Ảnh Đơn vị Lẻ (Cloudinary)</th>
                  </tr>
                </thead>
                <tbody>
                  {productsMedia.map((p) => (
                    <tr key={p.id}>
                      <td>
                        <strong>{p.name}</strong>
                        <small>{p.sku} • {p.categoryName}</small>
                      </td>
                      <td>
                        <div className="prod-media-cell">
                          {p.imageUrl ? (
                            <img
                              src={getCloudinaryImageUrl(p.imageUrl, { width: 120, height: 90, crop: 'fill' })}
                              alt={p.name}
                            />
                          ) : (
                            <div className="no-img-box">Chưa có</div>
                          )}
                          <label className="wb-upload-btn small">
                            {uploadingProductId === `${p.id}-imageUrl` ? (
                              <Loader2 size={13} className="loc-spin" />
                            ) : (
                              <Upload size={13} />
                            )}
                            <span>Tải ảnh</span>
                            <input
                              type="file"
                              accept="image/*"
                              onChange={(e) =>
                                handleProductImageUpload(p.id, 'imageUrl', e.target.files?.[0])
                              }
                              hidden
                            />
                          </label>
                        </div>
                      </td>
                      <td>
                        <div className="prod-media-cell">
                          {p.retailImageUrl ? (
                            <img
                              src={getCloudinaryImageUrl(p.retailImageUrl, { width: 120, height: 90, crop: 'fill' })}
                              alt={`${p.name} lẻ`}
                            />
                          ) : (
                            <div className="no-img-box">Chưa có</div>
                          )}
                          <label className="wb-upload-btn small">
                            {uploadingProductId === `${p.id}-retailImageUrl` ? (
                              <Loader2 size={13} className="loc-spin" />
                            ) : (
                              <Upload size={13} />
                            )}
                            <span>Tải ảnh lẻ</span>
                            <input
                              type="file"
                              accept="image/*"
                              onChange={(e) =>
                                handleProductImageUpload(
                                  p.id,
                                  'retailImageUrl',
                                  e.target.files?.[0],
                                )
                              }
                              hidden
                            />
                          </label>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
