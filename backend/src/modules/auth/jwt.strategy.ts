import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { Request } from 'express';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    private readonly prisma: PrismaService,
    configService: ConfigService,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromExtractors([
        (req: Request) => {
          if (req && req.cookies) {
            return req.cookies['access_token'] || req.cookies['accessToken'] || null;
          }
          return null;
        },
        ExtractJwt.fromAuthHeaderAsBearerToken(),
      ]),
      ignoreExpiration: false,
      secretOrKey: configService.getOrThrow<string>('JWT_SECRET'),
    });
  }

  async validate(payload: any) {
    const user = await this.prisma.user.findUnique({
      where: { id: BigInt(payload.sub) },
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

    if (!user || !user.status) {
      throw new UnauthorizedException('Tài khoản không tồn tại, đã bị vô hiệu hóa hoặc phiên hết hạn');
    }

    const permissions =
      user.role?.rolePermissions?.map(
        (rp) => `${rp.permission.resource}:${rp.permission.action}`,
      ) || [];

    return {
      id: user.id.toString(),
      username: user.username,
      fullName: user.fullName,
      phone: user.phone,
      email: user.email || user.username,
      status: user.status,
      roleId: user.roleId.toString(),
      roleCode: user.role?.code,
      roleName: user.role?.name?.replace(/\(VNBH\)/g, '(NVBH)'),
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
  }
}
