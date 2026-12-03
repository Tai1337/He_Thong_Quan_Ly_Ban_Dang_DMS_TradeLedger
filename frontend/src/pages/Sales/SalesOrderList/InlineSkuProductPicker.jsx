import { useState, useEffect, useRef, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { Search, ChevronDown, X } from 'lucide-react';
import { getProducts } from '../../../services/api';
import './InlineSkuProductPicker.css';

const formatCurrency = (val) => new Intl.NumberFormat('vi-VN').format(val || 0);

/**
 * Ô chọn sản phẩm trực tiếp trong bảng tạo/chỉnh sửa đơn hàng,
 * hỗ trợ gõ lọc nhanh theo Mã SP (SKU) hoặc Tên SP (kết hợp lọc tức thì + tìm trên toàn bộ danh mục API).
 */
export default function InlineSkuProductPicker({
  products = [],
  existingItems = [],
  currentRowId,
  initialQuery = '',
  autoOpen = true,
  placeholder = 'Nhập mã SP để lọc (VD: 02XX...) hoặc tên SP',
  onSelect,
  onCancelChange,
}) {
  const [query, setQuery] = useState(initialQuery);
  const [isOpen, setIsOpen] = useState(autoOpen);
  const [highlightIndex, setHighlightIndex] = useState(0);
  const [dropdownRect, setDropdownRect] = useState(null);
  const [remoteProducts, setRemoteProducts] = useState([]);
  const [searchingRemote, setSearchingRemote] = useState(false);

  const triggerRef = useRef(null);
  const inputRef = useRef(null);
  const menuRef = useRef(null);

  // Tìm bổ sung từ server khi gõ từ khoá để không bỏ sót sản phẩm ngoài 100 SP đầu tiên
  useEffect(() => {
    const trimmed = query.trim();
    if (!isOpen || !trimmed) {
      return undefined;
    }

    let cancelled = false;
    const timer = setTimeout(() => {
      setSearchingRemote(true);
      getProducts({ search: trimmed })
        .then((res) => {
          if (cancelled) return;
          const list = Array.isArray(res) ? res : res?.data || [];
          setRemoteProducts(list);
        })
        .catch(() => {
          if (!cancelled) setRemoteProducts([]);
        })
        .finally(() => {
          if (!cancelled) setSearchingRemote(false);
        });
    }, 200);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query, isOpen]);

  // Hợp nhất danh sách local + kết quả tìm từ server (loại trùng theo id)
  const mergedProducts = useMemo(() => {
    if (!query.trim() || remoteProducts.length === 0) return products;
    const byId = new Map();
    products.forEach((p) => byId.set(String(p.id), p));
    remoteProducts.forEach((p) => byId.set(String(p.id), p));
    return Array.from(byId.values());
  }, [products, remoteProducts, query]);

  // Map productId -> tổng SL đã có trong đơn (trừ dòng hiện tại và các dòng bị đánh dấu xóa)
  const existingQtyByProductId = useMemo(() => {
    const map = new Map();
    existingItems.forEach((it) => {
      const rowIdentity = it.id ?? it.rowKey;
      if (!it.isDeleted && it.productId && rowIdentity !== currentRowId) {
        const pid = String(it.productId);
        map.set(pid, (map.get(pid) || 0) + Number(it.quantity || 0));
      }
    });
    return map;
  }, [existingItems, currentRowId]);

  // Lọc danh sách ưu tiên khớp Mã SP (SKU) đứng trước
  const filteredProducts = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return mergedProducts.slice(0, 40);

    const startsSku = [];
    const includesSku = [];
    const includesName = [];

    for (const p of mergedProducts) {
      const sku = (p.sku || '').toLowerCase();
      const name = (p.name || '').toLowerCase();
      if (sku.startsWith(q)) {
        startsSku.push(p);
      } else if (sku.includes(q)) {
        includesSku.push(p);
      } else if (name.includes(q)) {
        includesName.push(p);
      }
    }

    return [...startsSku, ...includesSku, ...includesName].slice(0, 40);
  }, [mergedProducts, query]);

  const updatePosition = () => {
    if (!triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    const spaceBelow = window.innerHeight - rect.bottom;
    const menuHeight = 270;
    const openUpward = spaceBelow < menuHeight && rect.top > spaceBelow;
    const width = Math.max(rect.width, 420);
    const maxLeft = Math.max(8, window.innerWidth - width - 12);

    setDropdownRect({
      top: openUpward ? Math.max(8, rect.top - Math.min(menuHeight, rect.top - 12) - 4) : rect.bottom + 4,
      left: Math.min(rect.left, maxLeft),
      width: Math.min(width, window.innerWidth - 16),
      maxHeight: openUpward ? Math.min(menuHeight, rect.top - 12) : Math.min(menuHeight, spaceBelow - 12),
    });
  };

  useEffect(() => {
    if (autoOpen && inputRef.current) {
      inputRef.current.focus();
    }
  }, [autoOpen]);

  useEffect(() => {
    if (!isOpen) return undefined;
    Promise.resolve().then(updatePosition);

    const handleReposition = () => updatePosition();
    const handleClickOutside = (e) => {
      const inTrigger = triggerRef.current && triggerRef.current.contains(e.target);
      const inMenu = menuRef.current && menuRef.current.contains(e.target);
      if (!inTrigger && !inMenu) {
        setIsOpen(false);
        if (onCancelChange) onCancelChange();
      }
    };

    window.addEventListener('resize', handleReposition);
    window.addEventListener('scroll', handleReposition, true);
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      window.removeEventListener('resize', handleReposition);
      window.removeEventListener('scroll', handleReposition, true);
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isOpen, onCancelChange]);

  const safeHighlightIndex =
    filteredProducts.length > 0 ? Math.min(highlightIndex, filteredProducts.length - 1) : 0;

  const handleChoose = (prod) => {
    setIsOpen(false);
    if (onSelect) onSelect(prod);
  };

  const handleKeyDown = (e) => {
    if (!isOpen && (e.key === 'ArrowDown' || e.key === 'Enter')) {
      setIsOpen(true);
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlightIndex((prev) =>
        filteredProducts.length > 0 ? (prev + 1) % filteredProducts.length : 0,
      );
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightIndex((prev) =>
        filteredProducts.length > 0
          ? (prev - 1 + filteredProducts.length) % filteredProducts.length
          : 0,
      );
    } else if (e.key === 'Enter') {
      if (isOpen && filteredProducts[safeHighlightIndex]) {
        e.preventDefault();
        handleChoose(filteredProducts[safeHighlightIndex]);
      }
    } else if (e.key === 'Escape') {
      setIsOpen(false);
      if (onCancelChange) onCancelChange();
    }
  };

  return (
    <div className="so-inline-picker" ref={triggerRef}>
      <div className={`so-inline-picker-input-wrap ${isOpen ? 'is-focused' : ''}`}>
        <Search size={13} className="so-inline-picker-icon" />
        <input
          ref={inputRef}
          type="text"
          className="so-inline-picker-input"
          placeholder={placeholder}
          value={query}
          onFocus={() => setIsOpen(true)}
          onChange={(e) => {
            const val = e.target.value;
            setQuery(val);
            if (!val.trim()) setRemoteProducts([]);
            setHighlightIndex(0);
            if (!isOpen) setIsOpen(true);
          }}
          onKeyDown={handleKeyDown}
        />
        {query && (
          <button
            type="button"
            className="so-inline-picker-clear"
            title="Xoá từ khoá lọc"
            onClick={() => {
              setQuery('');
              setRemoteProducts([]);
              setHighlightIndex(0);
              setIsOpen(true);
              if (inputRef.current) inputRef.current.focus();
            }}
          >
            <X size={12} />
          </button>
        )}
        <button
          type="button"
          className="so-inline-picker-toggle"
          title={isOpen ? 'Đóng danh sách' : 'Mở danh sách sản phẩm'}
          onClick={() => {
            setIsOpen((prev) => !prev);
            if (inputRef.current) inputRef.current.focus();
          }}
        >
          <ChevronDown size={14} />
        </button>
      </div>

      {isOpen &&
        dropdownRect &&
        createPortal(
          <div
            ref={menuRef}
            className="so-inline-picker-menu"
            style={{
              top: `${dropdownRect.top}px`,
              left: `${dropdownRect.left}px`,
              width: `${dropdownRect.width}px`,
              maxHeight: `${Math.max(150, dropdownRect.maxHeight)}px`,
            }}
          >
            <div className="so-inline-picker-menu-head">
              <span>
                {searchingRemote
                  ? 'Đang tìm theo mã SP...'
                  : `Lọc theo Mã SP / Tên (${filteredProducts.length} kết quả)`}
              </span>
              <span className="so-inline-picker-hint">↑↓ chọn · Enter xác nhận</span>
            </div>
            {filteredProducts.length === 0 ? (
              <div className="so-inline-picker-empty">
                {searchingRemote
                  ? 'Đang tìm kiếm sản phẩm...'
                  : `Không tìm thấy sản phẩm khớp mã "${query}"`}
              </div>
            ) : (
              <div className="so-inline-picker-list">
                {filteredProducts.map((p, idx) => {
                  const existingQty = existingQtyByProductId.get(String(p.id)) || 0;
                  const price = Number(p.basePrice || p.price || 0);
                  return (
                    <button
                      key={p.id}
                      type="button"
                      className={`so-inline-picker-option ${idx === safeHighlightIndex ? 'is-active' : ''}`}
                      onMouseEnter={() => setHighlightIndex(idx)}
                      onMouseDown={(e) => {
                        e.preventDefault();
                        handleChoose(p);
                      }}
                    >
                      <div className="so-inline-picker-option-main">
                        <code className="so-inline-picker-sku">{p.sku}</code>
                        <span className="so-inline-picker-name">{p.name}</span>
                      </div>
                      <div className="so-inline-picker-option-meta">
                        {existingQty > 0 && (
                          <span className="so-inline-picker-exists">
                            Đã có (SL: {existingQty})
                          </span>
                        )}
                        <span className="so-inline-picker-price">
                          {formatCurrency(price)} đ / {p.unit || 'Thu'}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>,
          document.body,
        )}
    </div>
  );
}
