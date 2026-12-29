import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import * as bcrypt from 'bcryptjs';
import { AuthService } from './auth.service';
import { PrismaService } from '../../prisma/prisma.service';
import { EventsGateway } from '../../events/events.gateway';

describe('AuthService', () => {
  let service: AuthService;
  let prisma: any;
  let jwtService: { signAsync: jest.Mock; verify: jest.Mock };
  let configService: { getOrThrow: jest.Mock };
  let eventsGateway: { forceLogout: jest.Mock };

  beforeEach(async () => {
    prisma = {
      user: {
        findFirst: jest.fn(),
        findUnique: jest.fn(),
        findMany: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
      },
      role: {
        findMany: jest.fn(),
        findUnique: jest.fn(),
      },
      permission: {
        findMany: jest.fn(),
      },
      rolePermission: {
        deleteMany: jest.fn(),
        createMany: jest.fn(),
      },
      distributor: {
        findUnique: jest.fn(),
      },
    };

    jwtService = {
      signAsync: jest.fn(),
      verify: jest.fn(),
    };

    configService = {
      getOrThrow: jest.fn().mockReturnValue('test-jwt-secret'),
    };

    eventsGateway = {
      forceLogout: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: PrismaService, useValue: prisma },
        { provide: JwtService, useValue: jwtService },
        { provide: ConfigService, useValue: configService },
        { provide: EventsGateway, useValue: eventsGateway },
      ],
    }).compile();

    service = module.get<AuthService>(AuthService);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('login', () => {
    it('throws BadRequestException if identifier or password is not a string', async () => {
      await expect(service.login(12345 as any, true as any)).rejects.toThrow(BadRequestException);
      await expect(service.login({ nested: 1 } as any, ['arr'] as any)).rejects.toThrow(BadRequestException);
    });

    it('throws UnauthorizedException if identifier or password is missing', async () => {
      await expect(service.login('', '123456')).rejects.toThrow(UnauthorizedException);
      await expect(service.login('   ', '123456')).rejects.toThrow(UnauthorizedException);
      await expect(service.login('admin', '')).rejects.toThrow(UnauthorizedException);
    });

    it('throws UnauthorizedException if user does not exist', async () => {
      prisma.user.findFirst.mockResolvedValue(null);

      await expect(service.login('unknown', '123456')).rejects.toThrow(UnauthorizedException);
    });

    it('throws UnauthorizedException if user is disabled', async () => {
      prisma.user.findFirst.mockResolvedValue({
        id: 1n,
        username: 'locked',
        status: false,
        passwordHash: 'hash',
      });

      await expect(service.login('locked', '123456')).rejects.toThrow(UnauthorizedException);
    });

    it('throws UnauthorizedException if password is invalid', async () => {
      const passwordHash = await bcrypt.hash('correct-pass', 4);
      prisma.user.findFirst.mockResolvedValue({
        id: 1n,
        username: 'admin',
        status: true,
        passwordHash,
      });

      await expect(service.login('admin', 'wrong-pass')).rejects.toThrow(UnauthorizedException);
    });

    it('authenticates user, triggers forceLogout, rotates tokens, and serializes BigInt fields', async () => {
      const passwordHash = await bcrypt.hash('123456', 4);
      prisma.user.findFirst.mockResolvedValue({
        id: 10n,
        username: 'ketoan01',
        fullName: 'Kế toán 01',
        phone: '0901234567',
        email: 'kt@npp.vn',
        status: true,
        passwordHash,
        roleId: 2n,
        distributorId: 5n,
        distributor: { id: 5n, name: 'NPP Miền Nam', code: 'NPP-MN' },
        role: {
          code: 'ACCOUNTANT',
          name: 'Kế toán viên NPP',
          rolePermissions: [
            { permission: { resource: 'sales_orders', action: 'view' } },
            { permission: { resource: 'sales_orders', action: 'confirm' } },
          ],
        },
      });
      jwtService.signAsync
        .mockResolvedValueOnce('access-token-123')
        .mockResolvedValueOnce('refresh-token-456');
      prisma.user.update.mockResolvedValue({});

      const result = await service.login('  ketoan01  ', '123456');

      expect(eventsGateway.forceLogout).toHaveBeenCalledWith(
        'ketoan01',
        expect.any(String),
        { userId: '10', email: 'kt@npp.vn' },
      );
      expect(prisma.user.update).toHaveBeenCalledWith({
        where: { id: 10n },
        data: { refreshTokenHash: expect.any(String) },
      });
      expect(result.accessToken).toBe('access-token-123');
      expect(result.refreshToken).toBe('refresh-token-456');
      expect(result.expiresIn).toBe(900);
      expect(result.user).toMatchObject({
        id: '10',
        username: 'ketoan01',
        roleId: '2',
        roleCode: 'ACCOUNTANT',
        distributorId: '5',
        permissions: ['sales_orders:view', 'sales_orders:confirm'],
        distributor: { id: '5', name: 'NPP Miền Nam', code: 'NPP-MN' },
      });
    });
  });

  describe('refreshTokens', () => {
    it('throws UnauthorizedException if refresh token is empty', async () => {
      await expect(service.refreshTokens('')).rejects.toThrow(UnauthorizedException);
    });

    it('throws UnauthorizedException if JWT verification fails', async () => {
      jwtService.verify.mockImplementation(() => {
        throw new Error('jwt expired');
      });

      await expect(service.refreshTokens('bad-token')).rejects.toThrow(UnauthorizedException);
    });

    it('throws UnauthorizedException if user or stored hash is missing', async () => {
      jwtService.verify.mockReturnValue({ sub: '10' });
      prisma.user.findUnique.mockResolvedValue({ id: 10n, status: true, refreshTokenHash: null });

      await expect(service.refreshTokens('some-token')).rejects.toThrow(UnauthorizedException);
    });

    it('revokes refresh token hash when token reuse/mismatch is detected', async () => {
      jwtService.verify.mockReturnValue({ sub: '10' });
      const storedHash = service.hashRefreshToken('other-token');
      prisma.user.findUnique.mockResolvedValue({
        id: 10n,
        status: true,
        refreshTokenHash: storedHash,
      });

      await expect(service.refreshTokens('reused-token')).rejects.toThrow(UnauthorizedException);
      expect(prisma.user.update).toHaveBeenCalledWith({
        where: { id: 10n },
        data: { refreshTokenHash: null },
      });
    });

    it('rejects long JWTs that share a prefix without accepting a reused token', async () => {
      const commonPrefix = `${'a'.repeat(36)}.${'b'.repeat(48)}`;
      const oldJwt = `${commonPrefix}.1111-old-token-signature-part-aaaaaa`;
      const newJwt = `${commonPrefix}.2222-new-token-signature-part-bbbbbb`;
      expect(oldJwt.length).toBeGreaterThan(100);
      expect(oldJwt.slice(0, 72)).toBe(newJwt.slice(0, 72));

      jwtService.verify.mockReturnValue({ sub: '10' });
      prisma.user.findUnique.mockResolvedValue({
        id: 10n,
        status: true,
        refreshTokenHash: service.hashRefreshToken(newJwt),
      });

      await expect(service.refreshTokens(oldJwt)).rejects.toThrow(UnauthorizedException);
      expect(prisma.user.update).toHaveBeenCalledWith({
        where: { id: 10n },
        data: { refreshTokenHash: null },
      });
    });

    it('rotates and returns new token pair when refresh token matches', async () => {
      const validRefresh = 'valid-refresh-token-long-enough-for-hmac-sha256-verification';
      const storedHash = service.hashRefreshToken(validRefresh);
      jwtService.verify.mockReturnValue({ sub: '10' });
      prisma.user.findUnique.mockResolvedValue({
        id: 10n,
        username: 'admin',
        status: true,
        roleId: 1n,
        distributorId: null,
        refreshTokenHash: storedHash,
      });
      jwtService.signAsync
        .mockResolvedValueOnce('new-access')
        .mockResolvedValueOnce('new-refresh');

      const result = await service.refreshTokens(validRefresh);

      expect(result).toEqual({
        accessToken: 'new-access',
        refreshToken: 'new-refresh',
        expiresIn: 900,
      });
      expect(prisma.user.update).toHaveBeenCalledWith({
        where: { id: 10n },
        data: { refreshTokenHash: service.hashRefreshToken('new-refresh') },
      });
    });
  });

  describe('logout & hashPassword', () => {
    it('does nothing when userId is empty', async () => {
      await service.logout('');
      expect(prisma.user.update).not.toHaveBeenCalled();
    });

    it('clears refreshTokenHash on logout and ignores db errors', async () => {
      prisma.user.update.mockResolvedValueOnce({});
      await service.logout('7');
      expect(prisma.user.update).toHaveBeenCalledWith({
        where: { id: 7n },
        data: { refreshTokenHash: null },
      });

      prisma.user.update.mockRejectedValueOnce(new Error('not found'));
      await expect(service.logout('999')).resolves.toBeUndefined();
    });

    it('hashes password using bcrypt', async () => {
      const hash = await service.hashPassword('secret123');
      expect(await bcrypt.compare('secret123', hash)).toBe(true);
    });
  });

  describe('roles and permissions', () => {
    it('returns serialized roles and permissions', async () => {
      prisma.role.findMany.mockResolvedValue([
        { id: 1n, code: 'ADMIN', name: 'Quản trị', _count: { users: 2, rolePermissions: 38 } },
        { id: 2n, code: 'SALES', name: 'Đại diện kinh doanh (VNBH)', _count: { users: 3, rolePermissions: 6 } },
      ]);
      prisma.permission.findMany.mockResolvedValue([
        { id: 10n, resource: 'sales_orders', action: 'view', name: 'Xem SO', description: null },
      ]);

      expect(await service.getAllRoles()).toEqual([
        { id: '1', code: 'ADMIN', name: 'Quản trị', userCount: 2, permissionCount: 38 },
        { id: '2', code: 'SALES', name: 'Đại diện kinh doanh (NVBH)', userCount: 3, permissionCount: 6 },
      ]);
      expect(await service.getAllPermissions()).toEqual([
        { id: '10', resource: 'sales_orders', action: 'view', name: 'Xem SO', description: null },
      ]);
    });

    it('gets and updates role permissions', async () => {
      prisma.role.findUnique.mockResolvedValueOnce(null);
      await expect(service.getRolePermissions('99')).rejects.toThrow(UnauthorizedException);

      prisma.role.findUnique.mockResolvedValueOnce({
        id: 2n,
        code: 'SALES',
        name: 'Sales',
        rolePermissions: [
          { permissionId: 11n, permission: { resource: 'sales_orders', action: 'create' } },
        ],
      });
      const rolePerms = await service.getRolePermissions('2');
      expect(rolePerms).toEqual({
        roleId: '2',
        roleCode: 'SALES',
        roleName: 'Sales',
        permissionIds: ['11'],
        permissionKeys: ['sales_orders:create'],
      });

      prisma.role.findUnique.mockResolvedValueOnce(null);
      await expect(service.updateRolePermissions('99', ['1'])).rejects.toThrow(UnauthorizedException);

      prisma.role.findUnique.mockResolvedValueOnce({ id: 2n, name: 'Sales' });
      const updateRes = await service.updateRolePermissions('2', ['11', '12']);
      expect(prisma.rolePermission.deleteMany).toHaveBeenCalledWith({ where: { roleId: 2n } });
      expect(prisma.rolePermission.createMany).toHaveBeenCalledWith({
        data: [
          { roleId: 2n, permissionId: 11n },
          { roleId: 2n, permissionId: 12n },
        ],
      });
      expect(updateRes.message).toContain('2 quyền');
    });
  });

  describe('user management', () => {
    it('lists users with HQ, distributorId, roleCode, and search filters', async () => {
      prisma.user.findMany.mockResolvedValue([
        {
          id: 1n,
          username: 'admin',
          fullName: 'Admin',
          email: 'admin@dms.vn',
          phone: null,
          status: true,
          roleId: 1n,
          role: { code: 'ADMIN', name: 'Admin' },
          distributorId: null,
          distributor: null,
          createdAt: new Date('2026-01-01'),
        },
      ]);

      const hqUsers = await service.getAllUsers({ distributorId: 'HQ', roleCode: 'ADMIN', search: 'admin' });
      expect(prisma.user.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            distributorId: null,
            role: { code: 'ADMIN' },
            OR: expect.any(Array),
          }),
        }),
      );
      expect(hqUsers[0].distributorCode).toBe('HQ');

      await service.getAllUsers({ distributorId: '3' });
      expect(prisma.user.findMany).toHaveBeenLastCalledWith(
        expect.objectContaining({ where: { distributorId: 3n } }),
      );
    });

    it('validates and creates users for ADMIN and non-ADMIN roles', async () => {
      await expect(service.createUser({ username: '', fullName: 'A', roleId: '1' })).rejects.toThrow(
        BadRequestException,
      );

      prisma.user.findFirst.mockResolvedValueOnce({ id: 1n });
      await expect(service.createUser({ username: 'dup', fullName: 'Dup', roleId: '1' })).rejects.toThrow(
        BadRequestException,
      );

      prisma.user.findFirst.mockResolvedValueOnce(null);
      prisma.role.findUnique.mockResolvedValueOnce(null);
      await expect(service.createUser({ username: 'u1', fullName: 'U1', roleId: '99' })).rejects.toThrow(
        BadRequestException,
      );

      // Non-ADMIN without distributorId
      prisma.user.findFirst.mockResolvedValueOnce(null);
      prisma.role.findUnique.mockResolvedValueOnce({ id: 2n, code: 'SALES', name: 'Sales' });
      await expect(service.createUser({ username: 'u2', fullName: 'U2', roleId: '2' })).rejects.toThrow(
        BadRequestException,
      );

      // Non-ADMIN with non-existent distributor
      prisma.user.findFirst.mockResolvedValueOnce(null);
      prisma.role.findUnique.mockResolvedValueOnce({ id: 2n, code: 'SALES', name: 'Sales' });
      prisma.distributor.findUnique.mockResolvedValueOnce(null);
      await expect(
        service.createUser({ username: 'u2', fullName: 'U2', roleId: '2', distributorId: '999' }),
      ).rejects.toThrow(BadRequestException);

      // Short password (< 6 characters)
      prisma.user.findFirst.mockResolvedValueOnce(null);
      prisma.role.findUnique.mockResolvedValueOnce({ id: 1n, code: 'ADMIN', name: 'Admin' });
      await expect(
        service.createUser({ username: 'u3', fullName: 'U3', roleId: '1', password: '12345' }),
      ).rejects.toThrow(BadRequestException);

      // Valid non-ADMIN creation
      prisma.user.findFirst.mockResolvedValueOnce(null);
      prisma.role.findUnique.mockResolvedValueOnce({ id: 2n, code: 'SALES', name: 'Sales' });
      prisma.distributor.findUnique.mockResolvedValueOnce({ id: 5n, name: 'NPP 5' });
      prisma.user.create.mockResolvedValueOnce({
        id: 20n,
        username: 'sales01',
        fullName: 'Sales 01',
        role: { name: 'Sales' },
        distributorId: 5n,
        distributor: { name: 'NPP 5' },
      });

      const created = await service.createUser({
        username: 'sales01',
        fullName: 'Sales 01',
        email: 'sales01@npp.vn',
        roleId: '2',
        distributorId: '5',
      });
      expect(created).toMatchObject({ id: '20', username: 'sales01', distributorId: '5' });
    });

    it('updates user role, distributor, and password with guard clauses', async () => {
      prisma.user.findUnique.mockResolvedValueOnce(null);
      await expect(service.updateUser('99', { fullName: 'New' })).rejects.toThrow(NotFoundException);

      prisma.user.findUnique.mockResolvedValueOnce({ id: 5n, username: 'u5', roleId: 2n, distributorId: 1n });
      prisma.role.findUnique.mockResolvedValueOnce(null);
      await expect(service.updateUser('5', { roleId: '99' })).rejects.toThrow(BadRequestException);

      // Short password (< 6 characters) on update
      prisma.user.findUnique.mockResolvedValueOnce({ id: 5n, username: 'u5', roleId: 1n, distributorId: null });
      prisma.role.findUnique.mockResolvedValueOnce({ id: 1n, code: 'ADMIN', name: 'Admin' });
      await expect(service.updateUser('5', { password: '12345' })).rejects.toThrow(BadRequestException);

      prisma.user.findUnique.mockResolvedValueOnce({ id: 5n, username: 'u5', roleId: 2n, distributorId: 1n });
      prisma.role.findUnique.mockResolvedValueOnce({ id: 1n, code: 'ADMIN', name: 'Admin' });
      prisma.user.update.mockResolvedValueOnce({
        id: 5n,
        username: 'u5',
        fullName: 'Admin U5',
        roleId: 1n,
        role: { name: 'Admin' },
        distributorId: null,
        distributor: null,
      });

      const updated = await service.updateUser('5', {
        fullName: 'Admin U5',
        roleId: '1',
        password: 'newpassword',
      });
      expect(updated.distributorId).toBeNull();
      expect(updated.roleId).toBe('1');
    });

    it('toggles user status and changes password', async () => {
      prisma.user.findUnique.mockResolvedValueOnce(null);
      await expect(service.toggleUserStatus('99')).rejects.toThrow(UnauthorizedException);

      prisma.user.findUnique.mockResolvedValueOnce({ id: 3n, status: true });
      prisma.user.update.mockResolvedValueOnce({ id: 3n, status: false });
      const toggleRes = await service.toggleUserStatus('3');
      expect(toggleRes.status).toBe(false);

      const oldHash = await bcrypt.hash('oldpass', 4);
      prisma.user.findUnique.mockResolvedValueOnce(null);
      await expect(service.changePassword('99', 'oldpass', 'newpass')).rejects.toThrow(UnauthorizedException);

      prisma.user.findUnique.mockResolvedValueOnce({ id: 3n, passwordHash: oldHash });
      await expect(service.changePassword('3', 'wrong', 'newpass')).rejects.toThrow(BadRequestException);

      prisma.user.findUnique.mockResolvedValueOnce({ id: 3n, passwordHash: oldHash });
      prisma.user.update.mockResolvedValueOnce({});
      const changeRes = await service.changePassword('3', 'oldpass', 'newpass');
      expect(changeRes.message).toContain('thành công');
    });
  });
});
