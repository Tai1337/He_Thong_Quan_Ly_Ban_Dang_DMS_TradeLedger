export interface UomBreakdown {
  totalBase: number;
  conversionRate: number;
  qtyBig: number;
  qtySmall: number;
}

export function getStartOfToday(): Date {
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  return now;
}

/**
 * Quy đổi song song (ĐVT chẵn + ĐVT lẻ) về tổng số lượng chuẩn (base units).
 * Nếu chỉ truyền `quantity` đơn thì dùng trực tiếp `quantity`.
 */
export function resolveBaseQuantity(params: {
  quantity?: number | string | null;
  qtyBig?: number | string | null;
  qtySmall?: number | string | null;
  conversionRate?: number | null;
}): number {
  const rate = Math.max(1, Number(params.conversionRate) || 1);
  const hasSplit =
    (params.qtyBig !== undefined && params.qtyBig !== null && params.qtyBig !== '') ||
    (params.qtySmall !== undefined && params.qtySmall !== null && params.qtySmall !== '');

  if (hasSplit) {
    const big = Math.max(0, Number(params.qtyBig) || 0);
    const small = Math.max(0, Number(params.qtySmall) || 0);
    return Math.round((big * rate + small) * 100) / 100;
  }

  return Math.max(0, Math.round((Number(params.quantity) || 0) * 100) / 100);
}

/**
 * Tách tổng tồn chuẩn ra số lượng chẵn (Thùng) & lẻ (Lốc/Chai/Gói) theo conversionRate.
 */
export function breakDownQuantity(totalBase: number, conversionRate?: number | null): UomBreakdown {
  const rate = Math.max(1, Number(conversionRate) || 1);
  const safeTotal = Math.max(0, Number(totalBase) || 0);
  const qtyBig = Math.floor(safeTotal / rate);
  const qtySmall = Math.round((safeTotal - qtyBig * rate) * 100) / 100;
  return {
    totalBase: safeTotal,
    conversionRate: rate,
    qtyBig,
    qtySmall,
  };
}

export type ExpiryAlertLevel = 'EXPIRED' | 'CRITICAL_30' | 'WARNING_60' | 'SAFE' | 'NO_EXPIRY';

export function computeExpiryMeta(expiryDate?: Date | string | null): {
  expDateStr: string;
  expiryDateIso: string | null;
  daysUntilExpiry: number | null;
  alertLevel: ExpiryAlertLevel;
} {
  if (!expiryDate) {
    return {
      expDateStr: '',
      expiryDateIso: null,
      daysUntilExpiry: null,
      alertLevel: 'NO_EXPIRY',
    };
  }
  const exp = new Date(expiryDate);
  const expDay = new Date(exp.getFullYear(), exp.getMonth(), exp.getDate());
  const today = getStartOfToday();
  const diffDays = Math.floor((expDay.getTime() - today.getTime()) / 86400000);

  let alertLevel: ExpiryAlertLevel = 'SAFE';
  if (diffDays < 0) alertLevel = 'EXPIRED';
  else if (diffDays <= 30) alertLevel = 'CRITICAL_30';
  else if (diffDays <= 60) alertLevel = 'WARNING_60';

  return {
    expDateStr: exp.toLocaleDateString('en-GB'),
    expiryDateIso: exp.toISOString().slice(0, 10),
    daysUntilExpiry: diffDays,
    alertLevel,
  };
}
