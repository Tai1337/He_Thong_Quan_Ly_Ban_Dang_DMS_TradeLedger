import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../../../prisma/prisma.service';

@Injectable()
export class CustomerJwtGuard implements CanActivate {
  constructor(
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest();
    const authHeader: string = req.headers?.authorization || '';
    const customToken: string = req.headers?.['x-shop-token'] || '';

    let token = '';
    if (customToken) {
      token = String(customToken).trim();
    } else if (authHeader.startsWith('Bearer ')) {
      token = authHeader.slice(7).trim();
    }

    if (!token) {
      throw new UnauthorizedException('Vui lòng đăng nhập tài khoản khách hàng');
    }

    let payload: any;
    try {
      payload = await this.jwtService.verifyAsync(token, {
        secret: this.configService.getOrThrow<string>('JWT_SECRET'),
      });
    } catch {
      throw new UnauthorizedException('Phiên đăng nhập khách hàng đã hết hạn. Vui lòng đăng nhập lại');
    }

    if (payload?.scope !== 'SHOP_CUSTOMER' || !payload?.sub) {
      throw new UnauthorizedException('Token không hợp lệ cho cổng đặt hàng');
    }

    const customer = await this.prisma.customerAccount.findUnique({
      where: { id: BigInt(payload.sub) },
      include: {
        retailer: {
          include: {
            distributor: {
              select: {
                id: true,
                code: true,
                name: true,
                phone: true,
                address: true,
                region: true,
                bankCode: true,
                bankName: true,
                bankAccountNo: true,
                bankAccountName: true,
              },
            },
          },
        },
        preferredDistributor: {
          select: { id: true, code: true, name: true, region: true },
        },
      },
    });

    if (!customer) {
      throw new UnauthorizedException('Tài khoản khách hàng không tồn tại');
    }

    if (!customer.status || customer.approvalStatus === 'SUSPENDED') {
      throw new UnauthorizedException('Tài khoản của bạn đang bị tạm khóa. Vui lòng liên hệ quản trị viên');
    }

    req.shopCustomer = customer;
    return true;
  }
}
