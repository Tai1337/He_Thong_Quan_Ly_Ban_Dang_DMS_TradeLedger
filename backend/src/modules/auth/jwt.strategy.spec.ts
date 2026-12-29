import { UnauthorizedException } from '@nestjs/common';
import { JwtStrategy } from './jwt.strategy';

describe('JwtStrategy', () => {
  let strategy: JwtStrategy;
  let prisma: any;

  beforeEach(() => {
    prisma = {
      user: {
        findUnique: jest.fn(),
      },
    };
    const configService: any = {
      getOrThrow: jest.fn().mockReturnValue('test-jwt-secret'),
    };
    strategy = new JwtStrategy(prisma, configService);
  });

  it('strips passwordHash and refreshTokenHash and preserves real email (BUG-AUTH-001 & BUG-AUTH-006)', async () => {
    prisma.user.findUnique.mockResolvedValue({
      id: 2n,
      username: 'NVBH001',
      fullName: 'Nguyễn Văn An',
      phone: '0908111222',
      email: 'an.nguyen@dms.vn',
      status: true,
      passwordHash: '$2b$10$sensitivePasswordHash',
      refreshTokenHash: 'sensitiveRefreshTokenHash',
      roleId: 3n,
      distributorId: 1n,
      distributor: { id: 1n, name: 'NPP Test', code: 'NPP-TEST' },
      role: {
        code: 'SALES',
        name: 'Đại diện kinh doanh (VNBH)',
        rolePermissions: [
          { permission: { resource: 'sales_orders', action: 'view' } },
        ],
      },
    });

    const result = await strategy.validate({ sub: '2' });

    expect(result).not.toHaveProperty('passwordHash');
    expect(result).not.toHaveProperty('refreshTokenHash');
    expect(result.email).toBe('an.nguyen@dms.vn');
    expect(result.username).toBe('NVBH001');
    expect(result.roleCode).toBe('SALES');
    expect(result.roleName).toBe('Đại diện kinh doanh (NVBH)');
    expect(result.permissions).toEqual(['sales_orders:view']);
  });

  it('throws UnauthorizedException if user is missing or inactive', async () => {
    prisma.user.findUnique.mockResolvedValue(null);
    await expect(strategy.validate({ sub: '999' })).rejects.toThrow(UnauthorizedException);
  });
});
