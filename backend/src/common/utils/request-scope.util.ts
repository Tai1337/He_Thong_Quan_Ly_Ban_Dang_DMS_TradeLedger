import { BadRequestException, ForbiddenException } from '@nestjs/common';

export function isAllDistributor(distributorId: unknown): boolean {
  if (distributorId === undefined || distributorId === null) return true;
  const str = String(distributorId).trim();
  return str === '' || str.toUpperCase() === 'ALL';
}

export function parsePositiveBigIntParam(raw: unknown, fieldName: string): string {
  const str = String(raw ?? '').trim();
  if (!/^\d+$/.test(str) || BigInt(str) <= 0n) {
    throw new BadRequestException({ error: `${fieldName} không hợp lệ` });
  }
  return str;
}

export function parsePositiveBigInt(raw: unknown, fieldName: string): bigint {
  return BigInt(parsePositiveBigIntParam(raw, fieldName));
}

export function parseOptionalDate(raw: unknown, fieldName: string): Date | undefined {
  if (raw === undefined || raw === null || String(raw).trim() === '') {
    return undefined;
  }
  const parsed = new Date(raw as string | number | Date);
  if (Number.isNaN(parsed.getTime())) {
    throw new BadRequestException({ error: `${fieldName} không hợp lệ` });
  }
  return parsed;
}

export function resolveScopedDistributorId(
  user: any,
  requested?: string | number | null,
  options: { allowAll?: boolean; allowAllRegardless?: boolean } = {},
): string | number {
  const { allowAll = false, allowAllRegardless = false } = options;
  const hasRequested =
    requested !== undefined && requested !== null && String(requested).trim() !== '';

  if (user?.roleCode !== 'ADMIN' && user?.distributorId) {
    if (hasRequested) {
      const reqStr = String(requested).trim();
      if (reqStr.toUpperCase() === 'ALL') {
        throw new ForbiddenException({
          error: 'Không có quyền truy cập dữ liệu Nhà phân phối khác',
        });
      }
      parsePositiveBigIntParam(reqStr, 'distributorId');
      if (reqStr !== String(user.distributorId)) {
        throw new ForbiddenException({
          error: 'Không có quyền truy cập dữ liệu Nhà phân phối khác',
        });
      }
    }
    return user.distributorId;
  }

  if (!hasRequested) {
    return allowAll ? 'ALL' : 1;
  }
  const reqStr = String(requested).trim();
  if (reqStr.toUpperCase() === 'ALL') {
    if (allowAll || allowAllRegardless) return 'ALL';
    throw new BadRequestException({ error: 'distributorId không hợp lệ' });
  }
  return parsePositiveBigIntParam(reqStr, 'distributorId');
}
