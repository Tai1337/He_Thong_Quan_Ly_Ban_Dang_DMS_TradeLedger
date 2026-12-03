import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Gift,
  LayoutGrid,
  List,
  Loader2,
  Package,
  Plus,
  QrCode,
  RotateCcw,
  ShieldCheck,
  ShoppingCart,
  SlidersHorizontal,
  Sparkles,
  Store,
  Truck,
  X,
  Zap,
} from 'lucide-react';
import ShopShell from './components/ShopShell';
import { useShopAuth } from '../../hooks/useShopAuth';
import { useShopCart } from '../../hooks/useShopCart';
import { useNotification } from '../../components/Common/NotificationContext';
import {
  getShopBanners,
  getShopCategories,
  getShopDistributors,
  getShopProducts,
  getShopPromotions,
} from '../../services/api';
import { getCloudinaryImageUrl } from '../../utils/cloudinary';
import './ShopHome.css';

const formatCurrency = (val) => `${new Intl.NumberFormat('vi-VN').format(Math.round(val || 0))} đ`;

const DEFAULT_SHORTCUTS = [
  {
    id: 'def-1',
    title: 'Chiến dịch KM',
    icon: Gift,
    color: '#0066da',
    bg: '#eff6ff',
    action: 'scroll-campaigns',
  },
  {
    id: 'def-2',
    title: 'Giá Sỉ Đại Lý -12%',
    icon: Store,
    color: '#d97706',
    bg: '#fffbeb',
    linkUrl: '/shop/auth?tab=register',
  },
  {
    id: 'def-3',
    title: 'Đặt Nhanh B2B',
    icon: Zap,
    color: '#0284c7',
    bg: '#f0f9ff',
    action: 'matrix-view',
  },
  {
    id: 'def-4',
    title: 'VietQR Tự Động',
    icon: QrCode,
    color: '#16a34a',
    bg: '#f0fdf4',
    linkUrl: '/shop/checkout',
  },
  {
    id: 'def-5',
    title: 'Giao Nhanh OSRM',
    icon: Truck,
    color: '#4f46e5',
    bg: '#eef2ff',
    action: 'scroll-catalog',
  },
  {
    id: 'def-6',
    title: 'Hàng Chuẩn FEFO',
    icon: ShieldCheck,
    color: '#0f766e',
    bg: '#f0fdfa',
    action: 'in-stock',
  },
];

export default function ShopHome() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { notify } = useNotification();
  const { customer, isStore } = useShopAuth();
  const { addItem } = useShopCart();

  const [allBanners, setAllBanners] = useState([]);
  const [slideIdx, setSlideIdx] = useState(0);
  const [sliderPaused, setSliderPaused] = useState(false);
  const [touchStartX, setTouchStartX] = useState(null);
  const [distributors, setDistributors] = useState([]);
  const [selectedDistributorId, setSelectedDistributorId] = useState('');
  const [categories, setCategories] = useState([]);
  const [promotions, setPromotions] = useState([]);

  const [selectedCategoryId, setSelectedCategoryId] = useState(
    () => searchParams.get('category') || '',
  );
  const [searchTerm, setSearchTerm] = useState(() => searchParams.get('q') || '');
  const [debouncedSearch, setDebouncedSearch] = useState(() => searchParams.get('q') || '');
  const [sortBy, setSortBy] = useState('popular'); // 'popular' | 'newest' | 'price_asc' | 'price_desc' | 'name_asc'
  const [inStockOnly, setInStockOnly] = useState(false);
  const [pricePreset, setPricePreset] = useState('all'); // 'all' | 'under_200k' | '200k_500k' | 'over_500k' | 'custom'
  const [customMinPrice, setCustomMinPrice] = useState('');
  const [customMaxPrice, setCustomMaxPrice] = useState('');
  const [appliedPriceRange, setAppliedPriceRange] = useState({ min: '', max: '' });
  const [showPricePopover, setShowPricePopover] = useState(false);
  const pricePopoverRef = useRef(null);
  const [viewMode, setViewMode] = useState('grid');
  const [matrixQty, setMatrixQty] = useState({});

  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [totalCount, setTotalCount] = useState(0);

  const effectiveDistributorId = customer?.distributor?.id || selectedDistributorId;

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(searchTerm.trim()), 280);
    return () => clearTimeout(timer);
  }, [searchTerm]);

  useEffect(() => {
    if (!showPricePopover) return undefined;
    const handleOutsideClick = (event) => {
      if (pricePopoverRef.current && !pricePopoverRef.current.contains(event.target)) {
        setShowPricePopover(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [showPricePopover]);

  useEffect(() => {
    let active = true;
    Promise.all([getShopBanners(), getShopCategories(), getShopDistributors()])
      .then(([bRes, cRes, dRes]) => {
        if (!active) return;
        setAllBanners(bRes?.data || []);
        setCategories(cRes?.data || []);
        setDistributors(dRes?.data || []);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const heroMainSlides = useMemo(
    () => allBanners.filter((b) => b.placement === 'HERO_MAIN' || b.placement === 'HERO'),
    [allBanners],
  );
  const heroSideBanners = useMemo(
    () => allBanners.filter((b) => b.placement === 'HERO_SIDE').slice(0, 2),
    [allBanners],
  );
  const adminShortcuts = useMemo(
    () => allBanners.filter((b) => b.placement === 'SHORTCUT'),
    [allBanners],
  );
  const campaignStrips = useMemo(
    () => allBanners.filter((b) => b.placement === 'CAMPAIGN_STRIP' || b.placement === 'PROMO_STRIP'),
    [allBanners],
  );

  // Auto-advance hero carousel (pause while hovering)
  useEffect(() => {
    if (heroMainSlides.length <= 1 || sliderPaused) return undefined;
    const timer = setInterval(() => {
      setSlideIdx((prev) => (prev + 1) % heroMainSlides.length);
    }, 4500);
    return () => clearInterval(timer);
  }, [heroMainSlides.length, sliderPaused]);

  useEffect(() => {
    let active = true;
    getShopPromotions(effectiveDistributorId || undefined)
      .then((res) => {
        if (active) setPromotions(res?.data || []);
      })
      .catch(() => {
        if (active) setPromotions([]);
      });
    return () => {
      active = false;
    };
  }, [effectiveDistributorId]);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) {
        setLoading(true);
        setPage(1);
      }
    });
    getShopProducts({
      categoryId: selectedCategoryId || undefined,
      search: debouncedSearch || undefined,
      accountType: isStore ? 'STORE' : 'CONSUMER',
      distributorId: effectiveDistributorId || undefined,
      sortBy,
      inStockOnly: inStockOnly ? 'true' : undefined,
      minPrice: appliedPriceRange.min || undefined,
      maxPrice: appliedPriceRange.max || undefined,
      page: 1,
      limit: 20,
    })
      .then((res) => {
        if (!active) return;
        setProducts(res?.data || []);
        setPage(res?.page || 1);
        setHasMore(Boolean(res?.hasMore));
        setTotalCount(res?.totalCount || 0);
      })
      .catch(() => {
        if (active) setProducts([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [
    selectedCategoryId,
    debouncedSearch,
    isStore,
    effectiveDistributorId,
    sortBy,
    inStockOnly,
    appliedPriceRange.min,
    appliedPriceRange.max,
  ]);

  const handleLoadMore = async () => {
    if (!hasMore || loadingMore) return;
    setLoadingMore(true);
    const nextPage = page + 1;
    try {
      const res = await getShopProducts({
        categoryId: selectedCategoryId || undefined,
        search: debouncedSearch || undefined,
        accountType: isStore ? 'STORE' : 'CONSUMER',
        distributorId: effectiveDistributorId || undefined,
        sortBy,
        inStockOnly: inStockOnly ? 'true' : undefined,
        minPrice: appliedPriceRange.min || undefined,
        maxPrice: appliedPriceRange.max || undefined,
        page: nextPage,
        limit: 20,
      });
      setProducts((prev) => [...prev, ...(res?.data || [])]);
      setPage(res?.page || nextPage);
      setHasMore(Boolean(res?.hasMore));
      if (res?.totalCount !== undefined) setTotalCount(res.totalCount);
    } catch {
      notify.error('Không thể tải thêm sản phẩm');
    } finally {
      setLoadingMore(false);
    }
  };

  const handleSelectPricePreset = (preset) => {
    setPricePreset(preset);
    if (preset === 'all') {
      setCustomMinPrice('');
      setCustomMaxPrice('');
      setAppliedPriceRange({ min: '', max: '' });
      setShowPricePopover(false);
    } else if (preset === 'under_200k') {
      setCustomMinPrice('');
      setCustomMaxPrice('200000');
      setAppliedPriceRange({ min: '', max: '200000' });
      setShowPricePopover(false);
    } else if (preset === '200k_500k') {
      setCustomMinPrice('200000');
      setCustomMaxPrice('500000');
      setAppliedPriceRange({ min: '200000', max: '500000' });
      setShowPricePopover(false);
    } else if (preset === 'over_500k') {
      setCustomMinPrice('500000');
      setCustomMaxPrice('');
      setAppliedPriceRange({ min: '500000', max: '' });
      setShowPricePopover(false);
    }
  };

  const handleApplyCustomPrice = (e) => {
    e.preventDefault();
    const min = customMinPrice ? Math.max(0, Number(customMinPrice)) : '';
    const max = customMaxPrice ? Math.max(0, Number(customMaxPrice)) : '';
    if (min !== '' && max !== '' && min > max) {
      notify.error('Giá tối thiểu không được lớn hơn giá tối đa');
      return;
    }
    setPricePreset(min === '' && max === '' ? 'all' : 'custom');
    setAppliedPriceRange({ min: min === '' ? '' : String(min), max: max === '' ? '' : String(max) });
    setShowPricePopover(false);
  };

  const handleClearAllFilters = () => {
    setSelectedCategoryId('');
    setSearchTerm('');
    setSortBy('popular');
    setInStockOnly(false);
    setPricePreset('all');
    setCustomMinPrice('');
    setCustomMaxPrice('');
    setAppliedPriceRange({ min: '', max: '' });
  };

  const activeCategoryObj = useMemo(
    () => categories.find((c) => String(c.id) === String(selectedCategoryId)) || null,
    [categories, selectedCategoryId],
  );

  const hasActiveFilters = Boolean(
    selectedCategoryId ||
      debouncedSearch ||
      inStockOnly ||
      appliedPriceRange.min ||
      appliedPriceRange.max ||
      sortBy !== 'popular',
  );

  const priceFilterLabel = useMemo(() => {
    if (pricePreset === 'under_200k') return 'Dưới 200k';
    if (pricePreset === '200k_500k') return '200k – 500k';
    if (pricePreset === 'over_500k') return 'Trên 500k';
    if (appliedPriceRange.min || appliedPriceRange.max) {
      const from = appliedPriceRange.min ? formatCurrency(appliedPriceRange.min) : '0 đ';
      const to = appliedPriceRange.max ? formatCurrency(appliedPriceRange.max) : 'trở lên';
      return `${from} – ${to}`;
    }
    return 'Khoảng giá';
  }, [pricePreset, appliedPriceRange]);

  const displayedProducts = products;

  const popularKeywords = useMemo(() => {
    const names = categories.map((c) => c.name).filter(Boolean);
    return names.length > 0 ? names : ['Nước giải khát', 'Sữa', 'Bánh kẹo', 'Gia vị', 'Hàng tiêu dùng'];
  }, [categories]);

  const handleQuickAdd = (product, qty = 1) => {
    addItem(product, qty);
    notify.success(`Đã thêm ${qty} ${product.unit || 'thùng'} ${product.name} vào giỏ`);
  };

  const handleBannerNavigate = (linkUrl) => {
    if (!linkUrl) return;
    if (/^https?:\/\//i.test(linkUrl)) {
      window.open(linkUrl, '_blank', 'noopener,noreferrer');
      return;
    }
    navigate(linkUrl);
  };

  const handleShortcutClick = (item) => {
    if (item.linkUrl) {
      handleBannerNavigate(item.linkUrl);
      return;
    }
    if (item.action === 'scroll-campaigns') {
      document.getElementById('campaigns')?.scrollIntoView({ behavior: 'smooth' });
    } else if (item.action === 'matrix-view') {
      setViewMode('matrix');
      document.getElementById('catalog')?.scrollIntoView({ behavior: 'smooth' });
    } else if (item.action === 'in-stock') {
      setInStockOnly(true);
      document.getElementById('catalog')?.scrollIntoView({ behavior: 'smooth' });
    } else {
      document.getElementById('catalog')?.scrollIntoView({ behavior: 'smooth' });
    }
  };

  const currentSlideIndex =
    heroMainSlides.length > 0 ? slideIdx % heroMainSlides.length : 0;

  const goPrevSlide = () => {
    if (heroMainSlides.length <= 1) return;
    setSlideIdx((i) => (i - 1 + heroMainSlides.length) % heroMainSlides.length);
  };

  const goNextSlide = () => {
    if (heroMainSlides.length <= 1) return;
    setSlideIdx((i) => (i + 1) % heroMainSlides.length);
  };

  const handleCarouselTouchStart = (e) => {
    setTouchStartX(e.touches?.[0]?.clientX ?? null);
    setSliderPaused(true);
  };

  const handleCarouselTouchEnd = (e) => {
    const endX = e.changedTouches?.[0]?.clientX ?? null;
    if (touchStartX !== null && endX !== null) {
      const delta = touchStartX - endX;
      if (Math.abs(delta) > 40) {
        if (delta > 0) goNextSlide();
        else goPrevSlide();
      }
    }
    setTouchStartX(null);
    setSliderPaused(false);
  };

  return (
    <ShopShell
      searchTerm={searchTerm}
      onSearchChange={setSearchTerm}
      showSearch
      popularKeywords={popularKeywords}
    >
      {/* ==================== WHITE TOP CANVAS: 2:1 BENTO HERO + SHORTCUTS ==================== */}
      <section className="sp-hero-band">
        <div className="tl-shop-container">
          {/* Approval Notice if logged in & pending/rejected */}
          {customer && customer.approvalStatus !== 'APPROVED' && (
            <div
              className={`sp-approval-strip ${
                customer.approvalStatus === 'REJECTED' ? 'rejected' : 'pending'
              }`}
            >
              <div className="sp-app-left">
                {customer.approvalStatus === 'REJECTED' ? (
                  <AlertTriangle size={17} />
                ) : (
                  <Clock size={17} />
                )}
                <span>
                  {customer.approvalStatus === 'REJECTED'
                    ? `Hồ sơ đăng ký đang bị từ chối (${customer.rejectionReason || 'cần bổ sung thông tin'}).`
                    : 'Hồ sơ đăng ký đang chờ Admin xác minh thông tin, địa chỉ và tọa độ GPS.'}
                </span>
              </div>
              <Link to="/shop/account" className="sp-app-link">
                {customer.approvalStatus === 'REJECTED' ? 'Chỉnh sửa ngay' : 'Xem hồ sơ'}
                <ArrowRight size={14} />
              </Link>
            </div>
          )}

          {/* Shopee-style 2:1 Ad Bento Grid */}
          <div className="sp-bento-hero">
            {/* LEFT: Main Horizontal Sliding Carousel (HERO_MAIN) */}
            <div
              className="sp-hero-carousel"
              onMouseEnter={() => setSliderPaused(true)}
              onMouseLeave={() => setSliderPaused(false)}
              onTouchStart={handleCarouselTouchStart}
              onTouchEnd={handleCarouselTouchEnd}
            >
              {heroMainSlides.length > 0 ? (
                <div
                  className="sp-carousel-track"
                  style={{ transform: `translate3d(-${currentSlideIndex * 100}%, 0, 0)` }}
                >
                  {heroMainSlides.map((slide) => (
                    <div
                      key={slide.id}
                      className="sp-slide-item"
                      onClick={() => handleBannerNavigate(slide.linkUrl)}
                    >
                      <img
                        src={getCloudinaryImageUrl(slide.imageUrl, {
                          width: 1200,
                          height: 400,
                          crop: 'fill',
                        })}
                        alt={slide.title || 'Banner quảng cáo'}
                        className="sp-slide-photo"
                        draggable={false}
                      />
                    </div>
                  ))}
                </div>
              ) : (
                <div className="sp-hero-default">
                  <div className="sp-default-left">
                    <span className="sp-default-tag">
                      <Sparkles size={13} /> CHIẾN DỊCH PHÂN PHỐI TRADELEDGER
                    </span>
                    <h1>Nhập hàng sỉ &amp; lẻ trực tiếp từ kho Nhà Phân Phối</h1>
                    <p>
                      Chiết khấu Đại lý đến 12% • Tồn kho chuẩn FEFO • Thanh toán VietQR 24/7 tự
                      động đối soát &amp; giao hàng chuẩn tọa độ GPS.
                    </p>
                    <div className="sp-default-actions">
                      <a href="#catalog" className="sp-def-btn-white">
                        Mua hàng ngay <ArrowRight size={14} />
                      </a>
                      {!customer && (
                        <Link to="/shop/auth?tab=register" className="sp-def-btn-ghost">
                          Đăng ký Điểm bán B2B
                        </Link>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {heroMainSlides.length > 1 && (
                <>
                  <span className="sp-carousel-counter">
                    {currentSlideIndex + 1} / {heroMainSlides.length}
                  </span>
                  <button
                    type="button"
                    className="sp-carousel-arrow left"
                    onClick={(e) => {
                      e.stopPropagation();
                      goPrevSlide();
                    }}
                    aria-label="Banner trước"
                  >
                    <ChevronLeft size={20} />
                  </button>
                  <button
                    type="button"
                    className="sp-carousel-arrow right"
                    onClick={(e) => {
                      e.stopPropagation();
                      goNextSlide();
                    }}
                    aria-label="Banner sau"
                  >
                    <ChevronRight size={20} />
                  </button>
                  <div className="sp-carousel-dots">
                    {heroMainSlides.map((s, idx) => (
                      <button
                        key={s.id}
                        type="button"
                        className={idx === currentSlideIndex ? 'active' : ''}
                        onClick={(e) => {
                          e.stopPropagation();
                          setSlideIdx(idx);
                        }}
                        aria-label={`Slide ${idx + 1}`}
                      />
                    ))}
                  </div>
                </>
              )}
            </div>

            {/* RIGHT: 2 Stacked Side Ad Banners (HERO_SIDE) */}
            <div className="sp-hero-sides">
              {[0, 1].map((slotIdx) => {
                const sideAd = heroSideBanners[slotIdx];
                if (sideAd) {
                  return (
                    <div
                      key={sideAd.id}
                      className="sp-side-card clickable"
                      onClick={() => handleBannerNavigate(sideAd.linkUrl)}
                    >
                      <img
                        src={getCloudinaryImageUrl(sideAd.imageUrl, {
                          width: 600,
                          height: 200,
                          crop: 'fill',
                        })}
                        alt={sideAd.title || 'Banner quảng cáo'}
                      />
                    </div>
                  );
                }
                return slotIdx === 0 ? (
                  <Link key="fallback-0" to="/shop/auth?tab=register" className="sp-side-fallback top">
                    <span className="sp-side-tag">ƯU ĐÃI ĐIỂM BÁN</span>
                    <strong>Giá Sỉ Đại Lý -12%</strong>
                    <small>Đăng ký xác minh GPS &amp; nhập hàng ngay</small>
                  </Link>
                ) : (
                  <Link key="fallback-1" to="/shop/checkout" className="sp-side-fallback bottom">
                    <span className="sp-side-tag">THANH TOÁN 0Đ PHÍ</span>
                    <strong>VietQR 24/7 Tự Động</strong>
                    <small>Quét mã xác nhận tức thì • Hỗ trợ COD</small>
                  </Link>
                );
              })}
            </div>
          </div>

          {/* Quick Campaign / Shortcut Icons Strip (exact Shopee row below hero) */}
          <div className="sp-shortcuts-row">
            {adminShortcuts.length > 0
              ? adminShortcuts.map((sc) => (
                  <button
                    key={sc.id}
                    type="button"
                    className="sp-shortcut-tile"
                    onClick={() => handleShortcutClick(sc)}
                  >
                    <div className="sp-shortcut-icon-img">
                      <img
                        src={getCloudinaryImageUrl(sc.imageUrl, { width: 120, height: 120, crop: 'fill' })}
                        alt={sc.title}
                      />
                    </div>
                    <span>{sc.title}</span>
                  </button>
                ))
              : DEFAULT_SHORTCUTS.map((sc) => {
                  const Icon = sc.icon;
                  return (
                    <button
                      key={sc.id}
                      type="button"
                      className="sp-shortcut-tile"
                      onClick={() => handleShortcutClick(sc)}
                    >
                      <div
                        className="sp-shortcut-icon-box"
                        style={{ backgroundColor: sc.bg, color: sc.color }}
                      >
                        <Icon size={22} />
                      </div>
                      <span>{sc.title}</span>
                    </button>
                  );
                })}
          </div>
        </div>
      </section>

      {/* ==================== MAIN MARKETPLACE BODY ==================== */}
      <div className="tl-shop-container sp-body-stack">
        {/* SECTION 1: DANH MỤC (Shopee square tile grid with Cloudinary images) */}
        <section className="sp-surface-card">
          <div className="sp-surface-head">
            <h2>DANH MỤC</h2>
            <div className="sp-dist-picker">
              <Building2 size={14} />
              <span>Kho NPP:</span>
              {customer?.distributor ? (
                <strong>{customer.distributor.name}</strong>
              ) : (
                <select
                  value={selectedDistributorId}
                  onChange={(e) => setSelectedDistributorId(e.target.value)}
                >
                  <option value="">Tất cả Nhà Phân Phối</option>
                  {distributors.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name} {d.region ? `(${d.region})` : ''}
                    </option>
                  ))}
                </select>
              )}
            </div>
          </div>

          <div className="sp-category-grid">
            <button
              type="button"
              className={`sp-cat-tile ${selectedCategoryId === '' ? 'active' : ''}`}
              onClick={() => setSelectedCategoryId('')}
            >
              <div className="sp-cat-circle all">
                <LayoutGrid size={26} />
              </div>
              <span className="sp-cat-name">Tất Cả Sản Phẩm</span>
              <small>{totalCount} SP</small>
            </button>

            {categories.map((cat) => {
              const catImg = getCloudinaryImageUrl(cat.imageUrl, {
                width: 160,
                height: 160,
                crop: 'fill',
              });
              return (
                <button
                  key={cat.id}
                  type="button"
                  className={`sp-cat-tile ${String(selectedCategoryId) === String(cat.id) ? 'active' : ''}`}
                  onClick={() => {
                    setSelectedCategoryId(cat.id);
                    document.getElementById('catalog')?.scrollIntoView({ behavior: 'smooth' });
                  }}
                >
                  <div className="sp-cat-circle">
                    {catImg ? (
                      <img src={catImg} alt={cat.name} loading="lazy" />
                    ) : (
                      <Package size={24} />
                    )}
                  </div>
                  <span className="sp-cat-name">{cat.name}</span>
                  <small>{cat.productCount} SP</small>
                </button>
              );
            })}
          </div>
        </section>

        {/* SECTION 2: CAMPAIGN STRIP BANNERS + LIVE DMS PROMOTIONS */}
        {(campaignStrips.length > 0 || promotions.length > 0) && (
          <section id="campaigns" className="sp-campaigns-wrap">
            {campaignStrips.map((strip) => (
              <div
                key={strip.id}
                className="sp-campaign-strip-banner"
                onClick={() => handleBannerNavigate(strip.linkUrl)}
              >
                <img
                  src={getCloudinaryImageUrl(strip.imageUrl, {
                    width: 1220,
                    height: 170,
                    crop: 'fill',
                  })}
                  alt={strip.title}
                />
              </div>
            ))}

            {promotions.length > 0 && (
              <div className="sp-surface-card">
                <div className="sp-surface-head">
                  <h2 className="blue">
                    <Gift size={16} /> CHƯƠNG TRÌNH KHUYẾN MÃI ĐANG CHẠY
                  </h2>
                  <span className="sp-head-note">Tự động áp dụng khi đặt hàng</span>
                </div>
                <div className="sp-promo-cards-row">
                  {promotions.slice(0, 4).map((pr) => (
                    <div key={pr.id} className="sp-promo-deal-card">
                      <div className="sp-promo-deal-badge">
                        {pr.percentageDiscount
                          ? `GIẢM ${pr.percentageDiscount.discountPercent}%`
                          : pr.buyNGetM
                            ? `MUA ${pr.buyNGetM.buyQuantity} TẶNG ${pr.buyNGetM.freeQuantity}`
                            : pr.combo
                              ? `COMBO ${formatCurrency(pr.combo.comboPrice)}`
                              : 'GIẢM HÓA ĐƠN'}
                      </div>
                      <strong>{pr.name}</strong>
                      <small>
                        Áp dụng đến {new Date(pr.endDate).toLocaleDateString('vi-VN')}
                      </small>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>
        )}

        {/* SECTION 3: DANH SÁCH SẢN PHẨM & BỘ LỌC CHUẨN TMĐT */}
        <section id="catalog" className="sp-catalog-section">
          <div className="sp-filter-toolbar">
            <div className="sp-filter-left">
              <span className="sp-filter-label">
                <SlidersHorizontal size={14} /> Sắp xếp theo
              </span>

              <button
                type="button"
                className={`sp-sort-btn ${sortBy === 'popular' ? 'active' : ''}`}
                onClick={() => setSortBy('popular')}
              >
                Phổ biến
              </button>

              <button
                type="button"
                className={`sp-sort-btn ${sortBy === 'newest' ? 'active' : ''}`}
                onClick={() => setSortBy('newest')}
              >
                Mới nhất
              </button>

              <select
                className={`sp-sort-select ${
                  sortBy === 'price_asc' || sortBy === 'price_desc' || sortBy === 'name_asc'
                    ? 'active'
                    : ''
                }`}
                value={
                  sortBy === 'price_asc' || sortBy === 'price_desc' || sortBy === 'name_asc'
                    ? sortBy
                    : ''
                }
                onChange={(e) => setSortBy(e.target.value || 'popular')}
                aria-label="Sắp xếp theo giá hoặc tên"
              >
                <option value="">Giá / Tên</option>
                <option value="price_asc">Giá: Thấp đến Cao</option>
                <option value="price_desc">Giá: Cao đến Thấp</option>
                <option value="name_asc">Tên: A → Z</option>
              </select>

              <span className="sp-toolbar-divider" />

              {/* Price Range Filter Popover */}
              <div className="sp-price-filter-wrap" ref={pricePopoverRef}>
                <button
                  type="button"
                  className={`sp-filter-chip-btn ${
                    appliedPriceRange.min || appliedPriceRange.max ? 'active' : ''
                  }`}
                  onClick={() => setShowPricePopover((v) => !v)}
                >
                  <span>{priceFilterLabel}</span>
                  <ChevronDown size={14} />
                </button>

                {showPricePopover && (
                  <div className="sp-price-popover">
                    <div className="sp-price-presets">
                      {[
                        { key: 'all', label: 'Tất cả mức giá' },
                        { key: 'under_200k', label: 'Dưới 200.000 đ' },
                        { key: '200k_500k', label: '200.000 đ – 500.000 đ' },
                        { key: 'over_500k', label: 'Trên 500.000 đ' },
                      ].map((pr) => (
                        <button
                          key={pr.key}
                          type="button"
                          className={pricePreset === pr.key ? 'active' : ''}
                          onClick={() => handleSelectPricePreset(pr.key)}
                        >
                          {pr.label}
                        </button>
                      ))}
                    </div>
                    <form className="sp-price-custom-form" onSubmit={handleApplyCustomPrice}>
                      <div className="sp-price-inputs">
                        <input
                          type="number"
                          min="0"
                          step="10000"
                          placeholder="Từ (đ)"
                          value={customMinPrice}
                          onChange={(e) => setCustomMinPrice(e.target.value)}
                        />
                        <span>–</span>
                        <input
                          type="number"
                          min="0"
                          step="10000"
                          placeholder="Đến (đ)"
                          value={customMaxPrice}
                          onChange={(e) => setCustomMaxPrice(e.target.value)}
                        />
                      </div>
                      <button type="submit" className="sp-price-apply-btn">
                        Áp dụng
                      </button>
                    </form>
                  </div>
                )}
              </div>

              {/* Independent In-Stock Toggle */}
              <label className={`sp-stock-toggle ${inStockOnly ? 'active' : ''}`}>
                <input
                  type="checkbox"
                  checked={inStockOnly}
                  onChange={(e) => setInStockOnly(e.target.checked)}
                />
                <span>Chỉ hiện còn hàng</span>
              </label>
            </div>

            <div className="sp-filter-right">
              <span className="sp-catalog-count">
                <strong>{displayedProducts.length}</strong> / {totalCount} SP
                {isStore ? ' • Giá Sỉ -12%' : ''}
              </span>

              {hasActiveFilters && (
                <button
                  type="button"
                  className="sp-reset-filter-btn"
                  onClick={handleClearAllFilters}
                  title="Đặt lại toàn bộ bộ lọc"
                >
                  <RotateCcw size={13} /> Xóa lọc
                </button>
              )}

              <div className="sp-view-toggle">
                <button
                  type="button"
                  className={viewMode === 'grid' ? 'active' : ''}
                  onClick={() => setViewMode('grid')}
                >
                  <LayoutGrid size={14} /> Lưới
                </button>
                <button
                  type="button"
                  className={viewMode === 'matrix' ? 'active' : ''}
                  onClick={() => setViewMode('matrix')}
                >
                  <List size={14} /> Đặt nhanh B2B
                </button>
              </div>
            </div>
          </div>

          {/* Active Filter Chips Bar */}
          {(activeCategoryObj ||
            debouncedSearch ||
            inStockOnly ||
            appliedPriceRange.min ||
            appliedPriceRange.max) && (
            <div className="sp-active-chips">
              <span className="sp-chips-title">Đang lọc:</span>
              {activeCategoryObj && (
                <span className="sp-active-chip">
                  Danh mục: {activeCategoryObj.name}
                  <button type="button" onClick={() => setSelectedCategoryId('')}>
                    <X size={12} />
                  </button>
                </span>
              )}
              {debouncedSearch && (
                <span className="sp-active-chip">
                  Từ khóa: &ldquo;{debouncedSearch}&rdquo;
                  <button type="button" onClick={() => setSearchTerm('')}>
                    <X size={12} />
                  </button>
                </span>
              )}
              {inStockOnly && (
                <span className="sp-active-chip">
                  Chỉ hiện còn hàng
                  <button type="button" onClick={() => setInStockOnly(false)}>
                    <X size={12} />
                  </button>
                </span>
              )}
              {(appliedPriceRange.min || appliedPriceRange.max) && (
                <span className="sp-active-chip">
                  Giá: {priceFilterLabel}
                  <button type="button" onClick={() => handleSelectPricePreset('all')}>
                    <X size={12} />
                  </button>
                </span>
              )}
            </div>
          )}

          {loading ? (
            <div className="sp-products-grid">
              {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
                <div key={n} className="sp-prod-skeleton" />
              ))}
            </div>
          ) : displayedProducts.length === 0 ? (
            <div className="sp-empty-card">
              <Package size={38} color="#94a3b8" />
              <h3>Không tìm thấy sản phẩm phù hợp</h3>
              <p>Thử chọn danh mục khác hoặc xóa từ khóa tìm kiếm.</p>
              <button
                type="button"
                className="tl-btn-primary"
                onClick={handleClearAllFilters}
              >
                Xem tất cả sản phẩm
              </button>
            </div>
          ) : viewMode === 'grid' ? (
            <div className="sp-products-grid">
              {displayedProducts.map((p) => {
                const thumb = getCloudinaryImageUrl(p.imageUrl || p.retailImageUrl, {
                  width: 420,
                  height: 420,
                  crop: 'fill',
                });
                return (
                  <article key={p.id} className="sp-product-card">
                    <Link to={`/shop/product/${p.id}`} className="sp-prod-thumb">
                      {thumb ? (
                        <img src={thumb} alt={p.name} loading="lazy" />
                      ) : (
                        <div className="sp-prod-placeholder">
                          <Package size={32} />
                          <span>{p.sku}</span>
                        </div>
                      )}
                      {isStore && <span className="sp-ribbon-sale">-12% SỈ</span>}
                      <span className={`sp-stock-tag ${p.inStock ? 'in' : 'out'}`}>
                        {p.inStock ? `Kho: ${p.availableQty}` : 'Hết hàng'}
                      </span>
                    </Link>

                    <div className="sp-prod-body">
                      <Link to={`/shop/product/${p.id}`} className="sp-prod-name">
                        {p.name}
                      </Link>
                      <div className="sp-prod-spec">
                        <span>{p.unit}</span>
                        {p.conversionRate > 1 && <span>• {p.conversionRate} {p.retailUnit}</span>}
                      </div>
                      <div className="sp-prod-price-row">
                        <strong className="sp-prod-price">{formatCurrency(p.activePrice)}</strong>
                        {isStore && p.basePrice > p.activePrice && (
                          <span className="sp-prod-old">{formatCurrency(p.basePrice)}</span>
                        )}
                      </div>
                      <button
                        type="button"
                        className="sp-prod-add"
                        disabled={!p.inStock || (isStore && p.isSample)}
                        onClick={() => handleQuickAdd(p, 1)}
                      >
                        <ShoppingCart size={14} />
                        <span>{p.inStock ? 'Thêm vào giỏ' : 'Tạm hết'}</span>
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          ) : (
            <div className="sp-matrix-card">
              <table className="sp-matrix-table">
                <thead>
                  <tr>
                    <th>Sản phẩm / SKU</th>
                    <th>Ngành hàng &amp; Quy cách</th>
                    <th>Tồn kho</th>
                    <th className="align-right">Đơn giá</th>
                    <th className="align-center">Số lượng</th>
                    <th className="align-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody>
                  {displayedProducts.map((p) => {
                    const thumb = getCloudinaryImageUrl(p.imageUrl || p.retailImageUrl, {
                      width: 100,
                      height: 100,
                      crop: 'fill',
                    });
                    const qty = matrixQty[p.id] ?? 1;
                    return (
                      <tr key={p.id}>
                        <td>
                          <div
                            className="matrix-prod"
                            onClick={() => navigate(`/shop/product/${p.id}`)}
                          >
                            <div className="matrix-img">
                              {thumb ? <img src={thumb} alt={p.name} /> : <Package size={18} />}
                            </div>
                            <div>
                              <strong>{p.name}</strong>
                              <small>{p.sku}</small>
                            </div>
                          </div>
                        </td>
                        <td>
                          <div>{p.categoryName}</div>
                          <small>
                            {p.unit}
                            {p.conversionRate > 1 ? ` (${p.conversionRate} ${p.retailUnit})` : ''}
                          </small>
                        </td>
                        <td>
                          <span className={`matrix-stock ${p.inStock ? 'in' : 'out'}`}>
                            {p.inStock ? `${p.availableQty} ${p.unit}` : 'Hết hàng'}
                          </span>
                        </td>
                        <td className="align-right">
                          <strong className="matrix-price">{formatCurrency(p.activePrice)}</strong>
                          {isStore && p.basePrice > p.activePrice && (
                            <div className="matrix-old">{formatCurrency(p.basePrice)}</div>
                          )}
                        </td>
                        <td className="align-center">
                          <input
                            type="number"
                            min="1"
                            value={qty}
                            className="matrix-qty-input"
                            onChange={(e) =>
                              setMatrixQty((prev) => ({
                                ...prev,
                                [p.id]: Math.max(1, Number(e.target.value) || 1),
                              }))
                            }
                          />
                        </td>
                        <td className="align-right">
                          <button
                            type="button"
                            className="matrix-add-btn"
                            disabled={!p.inStock || (isStore && p.isSample)}
                            onClick={() => handleQuickAdd(p, qty)}
                          >
                            <Plus size={14} />
                            <span>Thêm</span>
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {!loading && displayedProducts.length > 0 && (
            <div className="sp-load-more-row">
              {hasMore ? (
                <button
                  type="button"
                  className="sp-load-more-btn"
                  onClick={handleLoadMore}
                  disabled={loadingMore}
                >
                  {loadingMore ? (
                    <>
                      <Loader2 size={15} className="loc-spin" />
                      <span>Đang tải thêm...</span>
                    </>
                  ) : (
                    <>
                      <span>Xem thêm sản phẩm</span>
                      <ChevronDown size={15} />
                    </>
                  )}
                </button>
              ) : (
                <span className="sp-end-note">
                  <CheckCircle2 size={14} /> Đã hiển thị toàn bộ {totalCount} sản phẩm
                </span>
              )}
            </div>
          )}
        </section>
      </div>
    </ShopShell>
  );
}
