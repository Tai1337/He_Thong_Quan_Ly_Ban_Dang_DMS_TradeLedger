import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, Search, X } from 'lucide-react';
import './SearchableSelect.css';

/**
 * Combobox tìm kiếm nhanh theo Mã SKU / Tên sản phẩm / Số lô / Mã đại lý
 * options: Array<{
 *   value: string,
 *   code?: string,         // Ưu tiên khớp chính xác / tiền tố (VD: mã SKU)
 *   label: string,         // Tên hiển thị chính
 *   subtitle?: string,     // Dòng mô tả phụ (Lô, HSD, Tồn khả dụng...)
 *   badge?: string,        // Nhãn trạng thái nhỏ (GOOD / DEFECTIVE / EXPIRED)
 *   badgeClass?: string,
 *   searchText?: string,   // Chuỗi phụ mở rộng tìm kiếm
 * }>
 */
export default function SearchableSelect({
  options = [],
  value = '',
  onChange,
  placeholder = 'Gõ mã SKU hoặc tên để tìm...',
  emptyText = 'Không tìm thấy kết quả phù hợp',
  disabled = false,
  allowClear = true,
  maxVisible = 60,
}) {
  const wrapRef = useRef(null);
  const inputRef = useRef(null);

  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [activeIdx, setActiveIdx] = useState(0);

  const selectedOption = useMemo(
    () => options.find((o) => String(o.value) === String(value)) || null,
    [options, value],
  );

  // Đóng dropdown khi bấm ra ngoài
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) {
        setOpen(false);
        setQuery('');
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options.slice(0, maxVisible);

    const scored = [];
    for (const opt of options) {
      const codeLower = String(opt.code || '').toLowerCase();
      const labelLower = String(opt.label || '').toLowerCase();
      const subLower = String(opt.subtitle || '').toLowerCase();
      const extraLower = String(opt.searchText || '').toLowerCase();

      let score = -1;
      if (codeLower === q) score = 0;
      else if (codeLower.startsWith(q)) score = 1;
      else if (codeLower.includes(q)) score = 2;
      else if (labelLower.startsWith(q)) score = 3;
      else if (labelLower.includes(q)) score = 4;
      else if (subLower.includes(q) || extraLower.includes(q)) score = 5;

      if (score >= 0) {
        scored.push({ opt, score });
      }
    }

    scored.sort((a, b) => a.score - b.score);
    return scored.slice(0, maxVisible).map((s) => s.opt);
  }, [options, query, maxVisible]);

  const handleSelect = (opt) => {
    onChange(opt ? String(opt.value) : '');
    setOpen(false);
    setQuery('');
    setActiveIdx(0);
  };

  const handleKeyDown = (e) => {
    if (disabled) return;
    if (!open && (e.key === 'ArrowDown' || e.key === 'Enter')) {
      setOpen(true);
      return;
    }
    if (!open) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIdx((prev) => Math.min(filtered.length - 1, prev + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIdx((prev) => Math.max(0, prev - 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (filtered[activeIdx]) {
        handleSelect(filtered[activeIdx]);
      }
    } else if (e.key === 'Escape') {
      setOpen(false);
      setQuery('');
    }
  };

  const displayText = open
    ? query
    : selectedOption
    ? `${selectedOption.code ? `[${selectedOption.code}] ` : ''}${selectedOption.label}`
    : '';

  return (
    <div className="ss-wrap" ref={wrapRef}>
      <div
        className={`ss-control ${open ? 'open' : ''} ${disabled ? 'disabled' : ''}`}
        onClick={() => {
          if (disabled) return;
          setOpen(true);
          inputRef.current?.focus();
        }}
      >
        <Search size={14} className="ss-icon" />
        <input
          ref={inputRef}
          type="text"
          className="ss-input"
          disabled={disabled}
          value={displayText}
          placeholder={
            selectedOption
              ? `${selectedOption.code ? `[${selectedOption.code}] ` : ''}${selectedOption.label}`
              : placeholder
          }
          onFocus={() => {
            if (!disabled) {
              setOpen(true);
              setActiveIdx(0);
            }
          }}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
            setActiveIdx(0);
          }}
          onKeyDown={handleKeyDown}
        />
        {allowClear && value && !disabled && (
          <button
            type="button"
            className="ss-clear-btn"
            title="Xóa lựa chọn"
            onClick={(e) => {
              e.stopPropagation();
              handleSelect(null);
            }}
          >
            <X size={13} />
          </button>
        )}
        <button
          type="button"
          className="ss-caret-btn"
          tabIndex={-1}
          disabled={disabled}
          onClick={(e) => {
            e.stopPropagation();
            if (disabled) return;
            setOpen((prev) => !prev);
            if (!open) inputRef.current?.focus();
          }}
        >
          <ChevronDown size={14} />
        </button>
      </div>

      {open && !disabled && (
        <div className="ss-menu" role="listbox">
          {filtered.length === 0 ? (
            <div className="ss-empty">{emptyText}</div>
          ) : (
            <>
              {filtered.map((opt, idx) => {
                const isSelected = String(opt.value) === String(value);
                return (
                  <button
                    key={opt.value}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    className={`ss-item ${idx === activeIdx ? 'active' : ''} ${
                      isSelected ? 'selected' : ''
                    }`}
                    onMouseEnter={() => setActiveIdx(idx)}
                    onMouseDown={(e) => {
                      e.preventDefault();
                      handleSelect(opt);
                    }}
                  >
                    <div className="ss-item-top">
                      {opt.code && <span className="ss-code-pill">{opt.code}</span>}
                      <span className="ss-title">{opt.label}</span>
                      {opt.badge && (
                        <span className={`ss-badge ${opt.badgeClass || ''}`}>{opt.badge}</span>
                      )}
                    </div>
                    {opt.subtitle && <div className="ss-sub">{opt.subtitle}</div>}
                  </button>
                );
              })}
              {options.length > filtered.length && !query.trim() && (
                <div className="ss-footer-hint">
                  Đang hiện {filtered.length}/{options.length} mục — gõ mã SKU hoặc tên để lọc nhanh hơn
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
