import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class DistributorService {
  constructor(private readonly prisma: PrismaService) {}

  async getSystemOverview() {
    const [
      totalDistributors,
      activeDistributors,
      totalUsers,
      totalSalesOrders,
      totalPurchaseOrders,
      pendingClaimsCount,
      activePromotionsCount,
      paidOrders,
    ] = await Promise.all([
      this.prisma.distributor.count(),
      this.prisma.distributor.count({ where: { status: true } }),
      this.prisma.user.count(),
      this.prisma.salesOrder.count(),
      this.prisma.purchaseOrder.count(),
      this.prisma.promotionClaim.count({ where: { status: 'PENDING_APPROVAL' } }),
      this.prisma.promotion.count({ where: { status: true } }),
      this.prisma.salesOrder.findMany({
        where: { status: 'PAID' },
        include: { items: true, invoice: true },
      }),
    ]);

    const totalClosedRevenue = paidOrders.reduce((sum, so) => {
      if (so.invoice) {
        return sum + Number(so.invoice.subtotal || 0) - Number(so.invoice.invoiceDiscountAmount || 0);
      }
      const orderSum = (so.items || []).reduce((s, it) => {
        if (it.isPromotion) return s;
        const qty =
          it.deliveredQuantity !== null && it.deliveredQuantity !== undefined
            ? Number(it.deliveredQuantity)
            : Math.max(0, Number(it.quantity) - Number(it.failedQuantity || 0));
        return s + Math.max(0, qty * Number(it.unitPrice || 0) - Number(it.discountAmount || 0));
      }, 0);
      return sum + orderSum;
    }, 0);

    return {
      totalDistributors,
      activeDistributors,
      totalUsers,
      totalSalesOrders,
      totalPurchaseOrders,
      pendingClaimsCount,
      activePromotionsCount,
      totalClosedRevenue: Math.round(totalClosedRevenue),
    };
  }

  async getAllDistributors(filters: { search?: string; status?: string } = {}, currentUser?: any) {
    const where: any = {};
    const isAdmin = (currentUser?.roleCode || currentUser?.role?.code) === 'ADMIN';

    if (!isAdmin && currentUser?.distributorId) {
      where.id = BigInt(currentUser.distributorId);
    }

    if (filters.status === 'true' || filters.status === 'false') {
      where.status = filters.status === 'true';
    }

    if (filters.search && filters.search.trim()) {
      const q = filters.search.trim();
      where.OR = [
        { code: { contains: q } },
        { name: { contains: q } },
        { region: { contains: q } },
        { phone: { contains: q } },
      ];
    }

    const distributors = await this.prisma.distributor.findMany({
      where,
      include: {
        warehouses: {
          select: { id: true, code: true, name: true, type: true, status: true },
        },
        _count: {
          select: {
            users: true,
            warehouses: true,
            retailers: true,
            salesOrders: true,
            purchaseOrders: true,
          },
        },
        promotionClaims: {
          where: { status: { in: ['APPROVED', 'PARTIALLY_APPLIED'] } },
          select: { totalCashAmount: true, usedCashAmount: true },
        },
      },
      orderBy: { id: 'asc' },
    });

    const data = distributors.map((d) => {
      const availablePromoCash = (d.promotionClaims || []).reduce(
        (sum, c) => sum + Math.max(0, Number(c.totalCashAmount) - Number(c.usedCashAmount)),
        0,
      );

      return {
        id: d.id.toString(),
        code: d.code,
        name: d.name,
        address: d.address,
        phone: d.phone,
        channel: d.channel || 'GT',
        region: d.region || 'Toàn quốc',
        bankCode: d.bankCode || null,
        bankName: d.bankName || null,
        bankAccountNo: d.bankAccountNo || null,
        bankAccountName: d.bankAccountName || null,
        status: d.status,
        createdAt: d.createdAt,
        updatedAt: d.updatedAt,
        warehouses: (d.warehouses || []).map((w) => ({
          id: w.id.toString(),
          code: w.code,
          name: w.name,
          type: w.type,
          status: w.status,
        })),
        stats: {
          usersCount: d._count.users,
          warehousesCount: d._count.warehouses,
          retailersCount: d._count.retailers,
          salesOrdersCount: d._count.salesOrders,
          purchaseOrdersCount: d._count.purchaseOrders,
          availablePromoCash: Math.round(availablePromoCash),
        },
      };
    });

    const overview = isAdmin ? await this.getSystemOverview() : null;
    return { data, overview };
  }

  async createDistributor(dto: {
    code: string;
    name: string;
    address?: string;
    phone?: string;
    channel?: string;
    region?: string;
    warehouseName?: string;
    initialAccountUsername?: string;
    initialAccountFullName?: string;
    initialAccountPassword?: string;
  }) {
    const code = (dto.code || '').trim().toUpperCase();
    const name = (dto.name || '').trim();
    if (!code || !name) {
      throw new BadRequestException('Vui lòng nhập đầy đủ Mã NPP và Tên Nhà phân phối');
    }

    const existing = await this.prisma.distributor.findUnique({ where: { code } });
    if (existing) {
      throw new BadRequestException(`Mã Nhà phân phối "${code}" đã tồn tại`);
    }

    if (dto.initialAccountUsername) {
      const existingUser = await this.prisma.user.findUnique({
        where: { username: dto.initialAccountUsername.trim() },
      });
      if (existingUser) {
        throw new BadRequestException(`Tên đăng nhập "${dto.initialAccountUsername}" đã tồn tại`);
      }
    }

    return this.prisma.$transaction(async (tx) => {
      const distributor = await tx.distributor.create({
        data: {
          code,
          name,
          address: dto.address?.trim() || null,
          phone: dto.phone?.trim() || null,
          channel: dto.channel?.trim() || 'GT',
          region: dto.region?.trim() || 'Miền Nam',
          status: true,
        },
      });

      const warehouse = await tx.warehouse.create({
        data: {
          distributorId: distributor.id,
          code: `KHO-${code}`,
          name: dto.warehouseName?.trim() || `Kho chính ${name}`,
          type: 'SALES',
          category: 'Hàng tiêu dùng',
          status: true,
        },
      });

      let createdUser = null;
      if (dto.initialAccountUsername && dto.initialAccountUsername.trim()) {
        const accountantRole = await tx.role.findUnique({ where: { code: 'ACCOUNTANT' } });
        if (!accountantRole) {
          throw new BadRequestException('Không tìm thấy vai trò Kế toán viên NPP (ACCOUNTANT)');
        }
        const passwordHash = await bcrypt.hash(dto.initialAccountPassword || '123456', 10);
        createdUser = await tx.user.create({
          data: {
            distributorId: distributor.id,
            roleId: accountantRole.id,
            username: dto.initialAccountUsername.trim(),
            fullName: dto.initialAccountFullName?.trim() || `Kế toán ${name}`,
            email: dto.initialAccountUsername.trim(),
            phone: dto.phone?.trim() || null,
            passwordHash,
            status: true,
          },
        });
      }

      return {
        id: distributor.id.toString(),
        code: distributor.code,
        name: distributor.name,
        warehouseId: warehouse.id.toString(),
        warehouseCode: warehouse.code,
        initialUserId: createdUser ? createdUser.id.toString() : null,
        message: `Đã tạo Nhà phân phối "${name}" kèm kho mặc định "${warehouse.name}"`,
      };
    });
  }

  async updateDistributor(
    id: string,
    dto: {
      name?: string;
      address?: string;
      phone?: string;
      channel?: string;
      region?: string;
      status?: boolean;
    },
  ) {
    const existing = await this.prisma.distributor.findUnique({
      where: { id: BigInt(id) },
    });
    if (!existing) {
      throw new NotFoundException('Không tìm thấy Nhà phân phối');
    }

    const updated = await this.prisma.distributor.update({
      where: { id: existing.id },
      data: {
        ...(dto.name !== undefined && { name: dto.name.trim() }),
        ...(dto.address !== undefined && { address: dto.address?.trim() || null }),
        ...(dto.phone !== undefined && { phone: dto.phone?.trim() || null }),
        ...(dto.channel !== undefined && { channel: dto.channel?.trim() || null }),
        ...(dto.region !== undefined && { region: dto.region?.trim() || null }),
        ...(dto.status !== undefined && { status: Boolean(dto.status) }),
      },
    });

    return {
      id: updated.id.toString(),
      code: updated.code,
      name: updated.name,
      status: updated.status,
      message: 'Cập nhật thông tin Nhà phân phối thành công',
    };
  }

  async toggleDistributorStatus(id: string) {
    const existing = await this.prisma.distributor.findUnique({
      where: { id: BigInt(id) },
    });
    if (!existing) {
      throw new NotFoundException('Không tìm thấy Nhà phân phối');
    }

    const updated = await this.prisma.distributor.update({
      where: { id: existing.id },
      data: { status: !existing.status },
    });

    return {
      id: updated.id.toString(),
      status: updated.status,
      message: `Đã ${updated.status ? 'kích hoạt' : 'tạm ngưng'} Nhà phân phối ${updated.name}`,
    };
  }
}
