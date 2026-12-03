import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Minus,
  Package,
  Plus,
  QrCode,
  ShieldCheck,
  ShoppingCart,
  Truck,
} from 'lucide-react';
import ShopShell from './components/ShopShell';
import { useShopAuth } from '../../hooks/useShopAuth';
import { useShopCart } from '../../hooks/useShopCart';
import { useNotification } from '../../components/Common/NotificationContext';
import { getShopProductDetail } from '../../services/api';
import { getCloudinaryImageUrl } from '../../utils/cloudinary';
import './ShopProductDetail.css';

const formatCurrency = (val) => `${new Intl.NumberFormat('vi-VN').format(Math.round(val || 0))} đ`;

export default function ShopProductDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { notify } = useNotification();
  const { customer, isStore } = useShopAuth();
  const { addItem } = useShopCart();

  const [product, setProduct] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [qty, setQty] = useState(1);
  const [activePhoto, setActivePhoto] = useState('main');

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) {
        setLoading(true);
        setError('');
      }
    });
    getShopProductDetail(id, {
      accountType: isStore ? 'STORE' : 'CONSUMER',
      distributorId: customer?.distributor?.id || undefined,
    })
      .then((res) => {
        if (active) {
          setProduct(res.data);
          setActivePhoto('main');
          setQty(1);
        }
      })
      .catch((err) => {
        if (active) setError(err.message || 'Không tìm thấy sản phẩm');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [id, isStore, customer?.distributor?.id]);

  const handleAddToCart = () => {
    if (!product) return;
    addItem(product, qty);
    notify.success(`Đã thêm ${qty} ${product.unit} ${product.name} vào giỏ`);
  };

  const handleBuyNow = () => {
    if (!product) return;
    addItem(product, qty);
    navigate('/shop/checkout');
  };

  const mainImg = getCloudinaryImageUrl(product?.imageUrl, { width: 800, height: 640, crop: 'fill' });
  const retailImg = getCloudinaryImageUrl(product?.retailImageUrl, { width: 800, height: 640, crop: 'fill' });
  const displayImg = activePhoto === 'retail' && retailImg ? retailImg : mainImg || retailImg;

  return (
    <ShopShell>
      <div className="tl-shop-container shop-detail-page">
        <Link to="/shop" className="detail-back-link">
          <ArrowLeft size={15} />
          <span>Quay lại danh mục sản phẩm</span>
        </Link>

        {loading ? (
          <div className="detail-loading-card">Đang tải thông tin sản phẩm...</div>
        ) : error || !product ? (
          <div className="detail-error-card">
            <h3>{error || 'Sản phẩm không tồn tại'}</h3>
            <Link to="/shop" className="tl-btn-primary">
              Về trang danh mục
            </Link>
          </div>
        ) : (
          <>
            <div className="detail-main-grid">
              <div className="detail-gallery-card">
                <div className="detail-hero-photo">
                  {displayImg ? (
                    <img src={displayImg} alt={product.name} />
                  ) : (
                    <div className="detail-photo-fallback">
                      <Package size={48} />
                      <span>{product.sku}</span>
                    </div>
                  )}
                </div>
                {mainImg && retailImg && (
                  <div className="detail-thumb-row">
                    <button
                      type="button"
                      className={activePhoto === 'main' ? 'active' : ''}
                      onClick={() => setActivePhoto('main')}
                    >
                      <img src={mainImg} alt="Ảnh quy cách thùng" />
                      <span>Thùng / Kiện</span>
                    </button>
                    <button
                      type="button"
                      className={activePhoto === 'retail' ? 'active' : ''}
                      onClick={() => setActivePhoto('retail')}
                    >
                      <img src={retailImg} alt="Ảnh sản phẩm lẻ" />
                      <span>Đơn vị lẻ</span>
                    </button>
                  </div>
                )}
              </div>

              <div className="detail-info-card">
                <div className="detail-badges">
                  <span className="detail-cat-badge">{product.categoryName}</span>
                  <span className="detail-sku-badge">SKU: {product.sku}</span>
                  {isStore && <span className="detail-wholesale-badge">Giá Sỉ Đại Lý -12%</span>}
                </div>

                <h1>{product.name}</h1>

                <div className="detail-price-box">
                  <div className="detail-price-main">{formatCurrency(product.activePrice)}</div>
                  <div className="detail-price-sub">
                    <span>/ {product.unit}</span>
                    {isStore && product.basePrice > product.activePrice && (
                      <span className="detail-price-strike">
                        Giá lẻ: {formatCurrency(product.basePrice)}
                      </span>
                    )}
                    {product.conversionRate > 1 && (
                      <span className="detail-unit-equiv">
                        (~{formatCurrency(product.retailUnitPrice)} / {product.retailUnit})
                      </span>
                    )}
                  </div>
                </div>

                <div className="detail-specs-grid">
                  <div>
                    <span>Quy cách đóng gói</span>
                    <strong>
                      1 {product.unit} = {product.conversionRate} {product.retailUnit}
                    </strong>
                  </div>
                  <div>
                    <span>Tồn kho khả dụng</span>
                    <strong className={product.inStock ? 'text-green' : 'text-red'}>
                      {product.inStock ? `${product.availableQty} ${product.unit}` : 'Tạm hết hàng'}
                    </strong>
                  </div>
                  <div>
                    <span>Hạn sử dụng lô FEFO</span>
                    <strong>
                      <Calendar size={13} /> {product.expiryDate || 'Lô mới nhập'}
                    </strong>
                  </div>
                  <div>
                    <span>Trọng lượng ước tính</span>
                    <strong>{product.weightKg} kg / {product.unit}</strong>
                  </div>
                </div>

                <div className="detail-qty-row">
                  <span>Số lượng đặt ({product.unit}):</span>
                  <div className="qty-stepper">
                    <button
                      type="button"
                      onClick={() => setQty((q) => Math.max(1, q - 1))}
                      aria-label="Giảm"
                    >
                      <Minus size={14} />
                    </button>
                    <input
                      type="number"
                      min="1"
                      value={qty}
                      onChange={(e) => setQty(Math.max(1, Number(e.target.value) || 1))}
                    />
                    <button
                      type="button"
                      onClick={() => setQty((q) => q + 1)}
                      aria-label="Tăng"
                    >
                      <Plus size={14} />
                    </button>
                  </div>
                  <strong className="qty-line-total">
                    Tạm tính: {formatCurrency(product.activePrice * qty)}
                  </strong>
                </div>

                <div className="detail-cta-row">
                  <button
                    type="button"
                    className="detail-btn-outline"
                    disabled={!product.inStock || (isStore && product.isSample)}
                    onClick={handleAddToCart}
                  >
                    <ShoppingCart size={16} />
                    <span>Thêm vào giỏ hàng</span>
                  </button>
                  <button
                    type="button"
                    className="detail-btn-primary"
                    disabled={!product.inStock || (isStore && product.isSample)}
                    onClick={handleBuyNow}
                  >
                    <CheckCircle2 size={16} />
                    <span>Đặt mua ngay</span>
                  </button>
                </div>

                <div className="detail-trust-list">
                  <div>
                    <ShieldCheck size={15} />
                    <span>Xuất kho theo lô chuẩn FEFO (hàng hạn gần xuất trước, tuyệt đối không xuất hàng hết hạn)</span>
                  </div>
                  <div>
                    <QrCode size={15} />
                    <span>Hỗ trợ thanh toán VietQR tự động đối soát hoặc COD khi nhận hàng</span>
                  </div>
                  <div>
                    <Truck size={15} />
                    <span>Giao hàng tận điểm bán theo tọa độ GPS đã xác minh</span>
                  </div>
                </div>
              </div>
            </div>

            {product.relatedProducts?.length > 0 && (
              <section className="detail-related-sec">
                <h2>Sản phẩm cùng ngành hàng</h2>
                <div className="detail-related-grid">
                  {product.relatedProducts.map((rel) => {
                    const relImg = getCloudinaryImageUrl(rel.imageUrl || rel.retailImageUrl, {
                      width: 360,
                      height: 260,
                      crop: 'fill',
                    });
                    return (
                      <Link key={rel.id} to={`/shop/product/${rel.id}`} className="related-card">
                        <div className="related-img">
                          {relImg ? <img src={relImg} alt={rel.name} /> : <Package size={24} />}
                        </div>
                        <div className="related-body">
                          <small>{rel.sku}</small>
                          <strong>{rel.name}</strong>
                          <span className="related-price">{formatCurrency(rel.activePrice)}</span>
                        </div>
                      </Link>
                    );
                  })}
                </div>
              </section>
            )}
          </>
        )}
      </div>
    </ShopShell>
  );
}
