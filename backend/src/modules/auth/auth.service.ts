import {
  BadRequestException,
  Injectable,
  NotFoundException,
  Optional,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import * as bcrypt from 'bcryptjs';
import * as crypto from 'node:crypto';
import { PrismaService } from '../../prisma/prisma.service';
import { EventsGateway } from '../../events/events.gateway';
import { AlertService } from '../monitoring/alert.service';

@Injectable()
export class AuthService {
  private readonly jwtSecret: string;
  private readonly saltRounds = 10;

  private normalizeRoleName(name?: string | null): string | undefined {
    if (!name) return name ?? undefined;
    return name.replace(/\(VNBH\)/g, '(NVBH)');
  }

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly eventsGateway: EventsGateway,
    @Optional() private readonly alertService?: AlertService,
  ) {
    this.jwtSecret = this.configService.getOrThrow<string>('JWT_SECRET');
  }

  /**
   * Đăng nhập người dùng bằng username (hoặc email) và password
   * Áp dụng Single-Device Login: forceLogout phiên cũ qua Socket.IO
   */
  async login(identifier: string, pass: string) {
    if (
      (identifier !== undefined && identifier !== null && typeof identifier !== 'string') ||
      (pass !== undefined && pass !== null && typeof pass !== 'string')
    ) {
      throw new BadRequestException('Thông tin đăng nhập phải là chuỗi hợp lệ');
    }

    if (!identifier || !identifier.trim() || !pass) {
      throw new UnauthorizedException('Vui lòng nhập đầy đủ thông tin đăng nhập');
    }

    const trimmedIdentifier = identifier.trim();

    // Tìm kiếm theo username hoặc email
    const user = await this.prisma.user.findFirst({
      where: {
        OR: [
          { username: trimmedIdentifier },
          { email: trimmedIdentifier },
        ],
      },
      include: {
        distributor: true,
        role: {
          include: {
            rolePermissions: {
              include: {
                permission: true,
              },
            },
          },
        },
      },
    });

    if (!user) {
      throw new UnauthorizedException('Tài khoản hoặc mật khẩu không chính xác');
    }

    if (!user.status) {
      throw new UnauthorizedException('Tài khoản của bạn đã bị vô hiệu hóa');
    }

    // Kiểm tra mật khẩu (đã hash bằng bcrypt)
    const isPasswordValid = await bcrypt.compare(pass, user.passwordHash);
    if (!isPasswordValid) {
      throw new UnauthorizedException('Tài khoản hoặc mật khẩu không chính xác');
    }

    // --- Single-Device Login ---
    // Gửi sự kiện forceLogout tới thiết bị/client đang giữ phiên cũ của user này
    this.eventsGateway.forceLogout(
      user.username,
      'Tài khoản của bạn vừa đăng nhập trên một thiết bị khác. Phiên hiện tại đã kết thúc.',
      {
        userId: user.id.toString(),
        email: user.email || undefined,
      },
    );

    // Sinh cặp Access Token (15 phút) và Refresh Token (7 ngày)
    const { accessToken, refreshToken } = await this.generateTokens({
      id: user.id.toString(),
      username: user.username,
      roleId: user.roleId.toString(),
      distributorId: user.distributorId?.toString(),
    });

    // Băm refresh token bằng HMAC-SHA256 trước khi lưu vào CSDL
    // (tránh giới hạn cắt 72 bytes của bcrypt trên chuỗi JWT dài)
    const hashedRefreshToken = this.hashRefreshToken(refreshToken);

    await this.prisma.user.update({
      where: { id: user.id },
      data: { refreshTokenHash: hashedRefreshToken },
    });

    const permissions =
      user.role?.rolePermissions?.map(
        (rp) => `${rp.permission.resource}:${rp.permission.action}`,
      ) || [];

    const userToReturn = {
      id: user.id.toString(),
      username: user.username,
      fullName: user.fullName,
      phone: user.phone,
      email: user.email || user.username,
      status: user.status,
      roleId: user.roleId.toString(),
      roleCode: user.role?.code,
      roleName: this.normalizeRoleName(user.role?.name),
      permissions,
      distributorId: user.distributorId?.toString() || null,
      distributor: user.distributor
        ? {
          id: user.distributor.id.toString(),
          name: user.distributor.name,
          code: user.distributor.code,
        }
        : null,
    };

    return {
      message: 'Đăng nhập thành công',
      user: userToReturn,
      accessToken,
      refreshToken,
      token: accessToken, // Tương thích ngược với client cũ
      expiresIn: 900,     // 15 phút (tính bằng giây)
    };
  }

  /**
   * Cấp lại Access Token mới từ Refresh Token
   */
  async refreshTokens(refreshToken: string) {
    if (!refreshToken) {
      throw new UnauthorizedException('Refresh token không được để trống');
    }

    let payload: any;
    try {
      payload = this.jwtService.verify(refreshToken, {
        secret: this.jwtSecret,
      });
    } catch {
      throw new UnauthorizedException('Refresh token không hợp lệ hoặc đã hết hạn');
    }

    const userId = payload.sub;
    const user = await this.prisma.user.findUnique({
      where: { id: BigInt(userId) },
      include: { distributor: true, role: true },
    });

    if (!user || !user.status || !user.refreshTokenHash) {
      throw new UnauthorizedException('Phiên đăng nhập không tồn tại hoặc đã bị thu hồi');
    }

    // So sánh refresh token gửi lên với HMAC-SHA256 lưu trong CSDL (timing-safe)
    const isRefreshTokenValid = this.verifyRefreshTokenHash(
      refreshToken,
      user.refreshTokenHash,
    );

    if (!isRefreshTokenValid) {
      // Phát hiện token không khớp (có thể đã bị tái sử dụng) -> Xóa ngay token hash để đảm bảo an toàn
      await this.prisma.user.update({
        where: { id: user.id },
        data: { refreshTokenHash: null },
      });
      void this.alertService?.sendAlert({
        severity: 'CRITICAL',
        category: 'SECURITY',
        title: `Phát hiện tái sử dụng Refresh Token (${user.username || user.id.toString()})`,
        message:
          'Hệ thống phát hiện Refresh Token không khớp với bản băm hiện hành (dấu hiệu nghi ngờ đánh cắp phiên) và đã tự động thu hồi toàn bộ phiên đăng nhập của tài khoản này.',
        dedupeKey: `security:token-reuse:${user.id.toString()}`,
        metadata: {
          userId: user.id.toString(),
          username: user.username,
          distributorId: user.distributorId?.toString() || null,
        },
      });
      throw new UnauthorizedException('Refresh token không hợp lệ. Vui lòng đăng nhập lại.');
    }

    // Sinh cặp token mới (Token Rotation)
    const tokens = await this.generateTokens({
      id: user.id.toString(),
      username: user.username,
      roleId: user.roleId.toString(),
      distributorId: user.distributorId?.toString(),
    });

    // Băm refresh token mới bằng HMAC-SHA256 và cập nhật CSDL
    const newHashedRefreshToken = this.hashRefreshToken(tokens.refreshToken);

    await this.prisma.user.update({
      where: { id: user.id },
      data: { refreshTokenHash: newHashedRefreshToken },
    });

    return {
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      expiresIn: 900,
    };
  }

  /**
   * Đăng xuất: Vô hiệu hóa refresh token trong CSDL
   */
  async logout(userId: string) {
    if (!userId) return;
    try {
      await this.prisma.user.update({
        where: { id: BigInt(userId) },
        data: { refreshTokenHash: null },
      });
    } catch {
      // Bỏ qua nếu user không tồn tại
    }
  }

  /**
   * Hàm hash mật khẩu chuẩn với salt rounds = 10
   */
  async hashPassword(password: string): Promise<string> {
    return bcrypt.hash(password, this.saltRounds);
  }

  /**
   * Băm refresh token bằng HMAC-SHA256 (an toàn với JWT > 72 bytes)
   */
  hashRefreshToken(token: string): string {
    return crypto
      .createHmac('sha256', this.jwtSecret)
      .update(token)
      .digest('hex');
  }

  private verifyRefreshTokenHash(token: string, storedHash: string): boolean {
    const expected = this.hashRefreshToken(token);
    const a = Buffer.from(expected, 'utf8');
    const b = Buffer.from(storedHash, 'utf8');
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
  }

  /**
   * Sinh cặp Access Token (15m) & Refresh Token (7d) kèm jti duy nhất
   */
  private async generateTokens(user: {
    id: string;
    username: string;
    roleId?: string;
    distributorId?: string;
  }) {
    const accessPayload = {
      sub: user.id,
      username: user.username,
      roleId: user.roleId,
      distributorId: user.distributorId,
      jti: crypto.randomUUID(),
    };

    const refreshPayload = {
      sub: user.id,
      username: user.username,
      jti: crypto.randomUUID(),
    };

    const [accessToken, refreshToken] = await Promise.all([
      // Access token: 15 phút (900 giây)
      this.jwtService.signAsync(accessPayload, {
        secret: this.jwtSecret,
        expiresIn: '15m',
      }),
      // Refresh token: 7 ngày
      this.jwtService.signAsync(refreshPayload, {
        secret: this.jwtSecret,
        expiresIn: '7d',
      }),
    ]);

    return { accessToken, refreshToken };
  }

  /**
   * Lấy danh sách tất cả vai trò (Roles) trong hệ thống
   */
  async getAllRoles() {
    const roles = await this.prisma.role.findMany({
      include: {
        _count: {
          select: { users: true, rolePermissions: true },
        },
      },
      orderBy: { id: 'asc' },
    });

    return roles.map((r) => ({
      id: r.id.toString(),
      code: r.code,
      name: this.normalizeRoleName(r.name),
      userCount: r._count.users,
      permissionCount: r._count.rolePermissions,
    }));
  }

  /**
   * Lấy toàn bộ danh mục Permission phân loại theo Resource
   */
  async getAllPermissions() {
    const permissions = await this.prisma.permission.findMany({
      orderBy: [{ resource: 'asc' }, { id: 'asc' }],
    });

    return permissions.map((p) => ({
      id: p.id.toString(),
      resource: p.resource,
      action: p.action,
      name: p.name,
      description: p.description,
    }));
  }

  /**
   * Lấy danh sách ID quyền được cấp cho một Role cụ thể
   */
  async getRolePermissions(roleId: string) {
    const role = await this.prisma.role.findUnique({
      where: { id: BigInt(roleId) },
      include: {
        rolePermissions: {
          include: {
            permission: true,
          },
        },
      },
    });

    if (!role) {
      throw new UnauthorizedException('Không tìm thấy vai trò yêu cầu');
    }

    const permissionIds = role.rolePermissions.map((rp) =>
      rp.permissionId.toString(),
    );
    const permissionKeys = role.rolePermissions.map(
      (rp) => `${rp.permission.resource}:${rp.permission.action}`,
    );

    return {
      roleId: role.id.toString(),
      roleCode: role.code,
      roleName: this.normalizeRoleName(role.name),
      permissionIds,
      permissionKeys,
    };
  }

  /**
   * Cập nhật danh sách quyền cho một Role (Admin quản trị)
   */
  async updateRolePermissions(roleId: string, permissionIds: string[]) {
    const parsedRoleId = BigInt(roleId);

    const role = await this.prisma.role.findUnique({
      where: { id: parsedRoleId },
    });

    if (!role) {
      throw new UnauthorizedException('Không tìm thấy vai trò cần cập nhật');
    }

    // Xóa toàn bộ liên kết quyền cũ của Role
    await this.prisma.rolePermission.deleteMany({
      where: { roleId: parsedRoleId },
    });

    // Tạo các liên kết mới
    if (permissionIds && permissionIds.length > 0) {
      const dataToInsert = permissionIds.map((pId) => ({
        roleId: parsedRoleId,
        permissionId: BigInt(pId),
      }));

      await this.prisma.rolePermission.createMany({
        data: dataToInsert,
      });
    }

    return {
      message: `Đã cập nhật thành công ${permissionIds?.length || 0} quyền cho vai trò ${role.name}`,
    };
  }

  /**
   * Lấy danh sách người dùng (Hỗ trợ lọc theo NPP và vai trò cho Admin công ty chủ quản)
   */
  async getAllUsers(filters: { distributorId?: string; roleCode?: string; search?: string } = {}) {
    const where: any = {};
    if (filters.distributorId && filters.distributorId !== 'ALL') {
      if (filters.distributorId === 'HQ') {
        where.distributorId = null;
      } else {
        where.distributorId = BigInt(filters.distributorId);
      }
    }
    if (filters.roleCode && filters.roleCode !== 'ALL') {
      where.role = { code: filters.roleCode };
    }
    if (filters.search && filters.search.trim()) {
      const q = filters.search.trim();
      where.OR = [
        { fullName: { contains: q } },
        { username: { contains: q } },
        { email: { contains: q } },
      ];
    }

    const users = await this.prisma.user.findMany({
      where,
      include: {
        role: true,
        distributor: true,
      },
      orderBy: [{ distributorId: 'asc' }, { id: 'asc' }],
    });

    return users.map((u) => ({
      id: u.id.toString(),
      username: u.username,
      fullName: u.fullName,
      email: u.email,
      phone: u.phone,
      status: u.status,
      roleId: u.roleId.toString(),
      roleCode: u.role?.code,
      roleName: this.normalizeRoleName(u.role?.name),
      distributorId: u.distributorId ? u.distributorId.toString() : null,
      distributorCode: u.distributor?.code || 'HQ',
      distributorName: u.distributor?.name || 'Công ty chủ quản (Masan)',
      createdAt: u.createdAt,
    }));
  }

  /**
   * Tạo tài khoản người dùng mới (Admin cấp cho từng NPP hoặc cấp quản trị chủ quản)
   */
  async createUser(dto: {
    username: string;
    fullName: string;
    email?: string;
    phone?: string;
    password?: string;
    roleId: string;
    distributorId?: string | null;
  }) {
    const username = (dto.username || '').trim();
    const fullName = (dto.fullName || '').trim();
    if (!username || !fullName || !dto.roleId) {
      throw new BadRequestException('Vui lòng điền đầy đủ Tên đăng nhập, Họ tên và Vai trò');
    }

    const existing = await this.prisma.user.findFirst({
      where: {
        OR: [
          { username },
          ...(dto.email?.trim() ? [{ email: dto.email.trim() }] : []),
        ],
      },
    });

    if (existing) {
      throw new BadRequestException('Tên đăng nhập hoặc Email đã tồn tại');
    }

    const role = await this.prisma.role.findUnique({ where: { id: BigInt(dto.roleId) } });
    if (!role) {
      throw new BadRequestException('Vai trò được chọn không tồn tại');
    }

    let resolvedDistributorId: bigint | null = null;
    if (role.code !== 'ADMIN') {
      if (!dto.distributorId) {
        throw new BadRequestException(`Tài khoản vai trò "${role.name}" bắt buộc phải gán vào một Nhà phân phối trực thuộc`);
      }
      const dist = await this.prisma.distributor.findUnique({
        where: { id: BigInt(dto.distributorId) },
      });
      if (!dist) {
        throw new BadRequestException('Nhà phân phối được chọn không tồn tại');
      }
      resolvedDistributorId = dist.id;
    }

    if (dto.password !== undefined && dto.password !== null) {
      if (typeof dto.password !== 'string' || dto.password.trim().length < 6) {
        throw new BadRequestException('Mật khẩu phải có tối thiểu 6 ký tự');
      }
    }
    const defaultPass =
      dto.password !== undefined && dto.password !== null ? dto.password.trim() : '123456';
    const passwordHash = await bcrypt.hash(defaultPass, this.saltRounds);

    const user = await this.prisma.user.create({
      data: {
        username,
        fullName,
        email: dto.email?.trim() || username,
        phone: dto.phone?.trim() || null,
        passwordHash,
        roleId: role.id,
        distributorId: resolvedDistributorId,
        status: true,
      },
      include: { role: true, distributor: true },
    });

    return {
      id: user.id.toString(),
      username: user.username,
      fullName: user.fullName,
      roleName: this.normalizeRoleName(user.role?.name),
      distributorId: user.distributorId ? user.distributorId.toString() : null,
      distributorName: user.distributor?.name || 'Công ty chủ quản (Masan)',
      message: 'Tạo tài khoản thành công',
    };
  }

  /**
   * Cập nhật thông tin, vai trò và NPP trực thuộc cho tài khoản (Admin)
   */
  async updateUser(
    userId: string,
    dto: {
      fullName?: string;
      email?: string;
      phone?: string;
      roleId?: string;
      distributorId?: string | null;
      password?: string;
    },
  ) {
    const existing = await this.prisma.user.findUnique({
      where: { id: BigInt(userId) },
      include: { role: true },
    });
    if (!existing) {
      throw new NotFoundException('Không tìm thấy người dùng');
    }

    const targetRoleId = dto.roleId ? BigInt(dto.roleId) : existing.roleId;
    const role = await this.prisma.role.findUnique({ where: { id: targetRoleId } });
    if (!role) {
      throw new BadRequestException('Vai trò không tồn tại');
    }

    let resolvedDistributorId: bigint | null = existing.distributorId;
    if (role.code === 'ADMIN') {
      resolvedDistributorId = null;
    } else if (dto.distributorId !== undefined) {
      if (!dto.distributorId) {
        throw new BadRequestException(`Vai trò "${role.name}" phải trực thuộc một Nhà phân phối`);
      }
      const dist = await this.prisma.distributor.findUnique({
        where: { id: BigInt(dto.distributorId) },
      });
      if (!dist) {
        throw new BadRequestException('Nhà phân phối không tồn tại');
      }
      resolvedDistributorId = dist.id;
    } else if (!resolvedDistributorId) {
      throw new BadRequestException(`Vui lòng chọn Nhà phân phối cho vai trò "${role.name}"`);
    }

    const updateData: any = {
      ...(dto.fullName !== undefined && { fullName: dto.fullName.trim() }),
      ...(dto.email !== undefined && { email: dto.email?.trim() || existing.username }),
      ...(dto.phone !== undefined && { phone: dto.phone?.trim() || null }),
      roleId: role.id,
      distributorId: resolvedDistributorId,
    };

    if (dto.password !== undefined && dto.password !== null && dto.password !== '') {
      if (typeof dto.password !== 'string') {
        throw new BadRequestException('Mật khẩu mới phải có tối thiểu 6 ký tự');
      }
      const trimmedPass = dto.password.trim();
      if (trimmedPass.length < 6) {
        throw new BadRequestException('Mật khẩu mới phải có tối thiểu 6 ký tự');
      }
      updateData.passwordHash = await bcrypt.hash(trimmedPass, this.saltRounds);
    }

    const updated = await this.prisma.user.update({
      where: { id: existing.id },
      data: updateData,
      include: { role: true, distributor: true },
    });

    return {
      id: updated.id.toString(),
      username: updated.username,
      fullName: updated.fullName,
      roleId: updated.roleId.toString(),
      roleName: this.normalizeRoleName(updated.role?.name),
      distributorId: updated.distributorId ? updated.distributorId.toString() : null,
      distributorName: updated.distributor?.name || 'Công ty chủ quản (Masan)',
      message: 'Cập nhật tài khoản & phân quyền thành công',
    };
  }

  /**
   * Khóa / Kích hoạt tài khoản
   */
  async toggleUserStatus(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: BigInt(userId) },
    });

    if (!user) {
      throw new UnauthorizedException('Không tìm thấy người dùng');
    }

    const updated = await this.prisma.user.update({
      where: { id: user.id },
      data: { status: !user.status },
    });

    return {
      id: updated.id.toString(),
      status: updated.status,
      message: `Đã ${updated.status ? 'kích hoạt' : 'khóa'} tài khoản thành công`,
    };
  }

  /**
   * Đổi mật khẩu cá nhân
   */
  async changePassword(userId: string, oldPass: string, newPass: string) {
    if (typeof oldPass !== 'string' || !oldPass) {
      throw new BadRequestException('Vui lòng nhập mật khẩu hiện tại');
    }
    if (typeof newPass !== 'string' || newPass.length < 6) {
      throw new BadRequestException('Mật khẩu mới phải có ít nhất 6 ký tự');
    }

    const user = await this.prisma.user.findUnique({
      where: { id: BigInt(userId) },
    });

    if (!user) {
      throw new UnauthorizedException('Không tìm thấy tài khoản');
    }

    const isValid = await bcrypt.compare(oldPass, user.passwordHash);
    if (!isValid) {
      throw new BadRequestException('Mật khẩu hiện tại không chính xác');
    }

    const newHash = await bcrypt.hash(newPass, this.saltRounds);
    await this.prisma.user.update({
      where: { id: user.id },
      data: { passwordHash: newHash },
    });

    return { message: 'Đổi mật khẩu thành công' };
  }
}


