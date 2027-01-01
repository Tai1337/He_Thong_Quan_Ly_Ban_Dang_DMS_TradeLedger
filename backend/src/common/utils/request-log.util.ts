import { Request } from 'express';

export interface RequestWithActor extends Request {
  user?: {
    id?: string | bigint;
    username?: string;
    fullName?: string;
    roleCode?: string;
    distributorId?: string | bigint | null;
    distributor?: {
      code?: string;
      name?: string;
    } | null;
  };
  shopCustomer?: {
    id?: string | bigint;
    fullName?: string;
    phone?: string;
    accountType?: string;
    storeName?: string | null;
    retailer?: {
      distributor?: {
        code?: string;
      } | null;
    } | null;
    preferredDistributor?: {
      code?: string;
    } | null;
  };
}

export function extractClientIp(req?: RequestWithActor): string {
  if (!req) return 'unknown';
  const forwarded = req.headers?.['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return forwarded.split(',')[0].trim();
  }
  if (Array.isArray(forwarded) && forwarded.length > 0) {
    return String(forwarded[0]).split(',')[0].trim();
  }
  return req.ip || req.socket?.remoteAddress || 'unknown';
}

export function formatActorContext(req?: RequestWithActor): string {
  if (!req) return 'user=anonymous';

  if (req.user) {
    const username = req.user.username || `id:${req.user.id ?? 'unknown'}`;
    const role = req.user.roleCode || 'USER';
    const npp =
      req.user.distributor?.code ||
      (req.user.distributorId ? `id:${String(req.user.distributorId)}` : 'HQ');
    return `user=${username} role=${role} npp=${npp}`;
  }

  if (req.shopCustomer) {
    const label = req.shopCustomer.phone || req.shopCustomer.fullName || `id:${req.shopCustomer.id ?? 'unknown'}`;
    const type = req.shopCustomer.accountType || 'SHOP';
    const npp =
      req.shopCustomer.retailer?.distributor?.code ||
      req.shopCustomer.preferredDistributor?.code ||
      'UNASSIGNED';
    return `shop=${label} type=${type} npp=${npp}`;
  }

  return 'user=anonymous';
}

export function sanitizeRequestPath(req?: RequestWithActor): string {
  const rawUrl = req?.originalUrl || req?.url || 'UNKNOWN';
  return rawUrl.split('?')[0];
}
