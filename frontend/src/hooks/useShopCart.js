import { useCallback, useEffect, useState } from 'react';

const CART_KEY = 'tradeledger_shop_cart';

const readStoredCart = () => {
  try {
    const raw = localStorage.getItem(CART_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

export function useShopCart() {
  const [items, setItems] = useState(readStoredCart);

  const persist = useCallback((nextItems) => {
    localStorage.setItem(CART_KEY, JSON.stringify(nextItems));
    window.dispatchEvent(new CustomEvent('shop:cart-changed'));
  }, []);

  useEffect(() => {
    const onSync = () => setItems(readStoredCart());
    window.addEventListener('shop:cart-changed', onSync);
    window.addEventListener('storage', onSync);
    return () => {
      window.removeEventListener('shop:cart-changed', onSync);
      window.removeEventListener('storage', onSync);
    };
  }, []);

  const addItem = useCallback(
    (product, quantity = 1) => {
      const qty = Math.max(1, Math.floor(Number(quantity) || 1));
      setItems((prev) => {
        const idx = prev.findIndex((it) => String(it.id) === String(product.id));
        let next;
        if (idx >= 0) {
          next = prev.map((it, i) =>
            i === idx ? { ...it, ...product, quantity: it.quantity + qty } : it,
          );
        } else {
          next = [...prev, { ...product, quantity: qty }];
        }
        persist(next);
        return next;
      });
    },
    [persist],
  );

  const updateQty = useCallback(
    (productId, nextQty) => {
      const qty = Math.floor(Number(nextQty) || 0);
      setItems((prev) => {
        const next =
          qty <= 0
            ? prev.filter((it) => String(it.id) !== String(productId))
            : prev.map((it) => (String(it.id) === String(productId) ? { ...it, quantity: qty } : it));
        persist(next);
        return next;
      });
    },
    [persist],
  );

  const removeItem = useCallback(
    (productId) => {
      setItems((prev) => {
        const next = prev.filter((it) => String(it.id) !== String(productId));
        persist(next);
        return next;
      });
    },
    [persist],
  );

  const clearCart = useCallback(() => {
    setItems([]);
    persist([]);
  }, [persist]);

  const totalCount = items.reduce((s, it) => s + (Number(it.quantity) || 0), 0);

  const getSubtotal = useCallback(
    (isStore) =>
      items.reduce((sum, it) => {
        const price = isStore ? Number(it.wholesalePrice || it.activePrice || 0) : Number(it.basePrice || it.activePrice || 0);
        return sum + price * (Number(it.quantity) || 0);
      }, 0),
    [items],
  );

  return {
    items,
    totalCount,
    addItem,
    updateQty,
    removeItem,
    clearCart,
    getSubtotal,
  };
}
