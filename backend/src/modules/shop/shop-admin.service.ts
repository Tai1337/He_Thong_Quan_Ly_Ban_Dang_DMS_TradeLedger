import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { CustomerAccountType, CustomerApprovalStatus } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { CloudinaryService } from '../media/cloudinary.service';
import { computeHaversineKm, serializeCustomerAccount } from './shop.serializers';

export interface ApproveCustomerDto {
  distributorId: string | number;
  addressVerified: boolean;
  coordinatesVerified: boolean;
  fullName?: string;
  storeName?: string;
  storeCategory?: string;
  province?: string;
  district?: string;
  ward?: string;
  streetAddress?: string;
  address?: string;
  latitude: number | string;
  longitude: number | string;
  retailerCode?: string;
  linkRetailerId?: string | number | null;
}

@Injectable()
export class ShopAdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cloudinaryService: CloudinaryService,
  ) {}

  async listRegistrations(filters: {
    status?: string;
    accountType?: string;
    search?: string;
  }) {
    const where: any = {};

    if (filters.status && filters.status !== 'ALL') {
      where.approvalStatus = filters.status;
    }
    if (filters.accountType && filters.accountType !== 'ALL') {
      where.accountType = filters.accountType;
    }
    if (filters.search && filters.search.trim()) {
      const q = filters.search.trim();
      where.OR = [
        { fullName: { contains: q } },
        { phone: { contains: q } },
        { storeName: { contains: q } },
        { address: { contains: q } },
        { idCardNumber: { contains: q } },
      ];
    }

    const [items, pendingCount, approvedCount, rejectedCount, totalCount] = await Promise.all([
      this.prisma.customerAccount.findMany({
        where,
        include: {
          retailer: { include: { distributor: true } },
          preferredDistributor: { select: { id: true, code: true, name: true, region: true } },
          approvedBy: { select: { id: true, fullName: true } },
        },
        orderBy: [{ createdAt: 'desc' }],
      }),
      this.prisma.customerAccount.count({
        where: { approvalStatus: CustomerApprovalStatus.PENDING_APPROVAL },
      }),
      this.prisma.customerAccount.count({
        where: { approvalStatus: CustomerApprovalStatus.APPROVED },
      }),
      this.prisma.customerAccount.count({
        where: { approvalStatus: CustomerApprovalStatus.REJECTED },
      }),
      this.prisma.customerAccount.count(),
    ]);

    return {
      data: items.map(serializeCustomerAccount),
      summary: {
        pendingCount,
        approvedCount,
        rejectedCount,
        totalCount,
      },
    };
  }

  async getRegistrationDetail(id: string) {
    const account = await this.prisma.customerAccount.findUnique({
      where: { id: BigInt(id) },
      include: {
        retailer: { include: { distributor: true } },
        preferredDistributor: { select: { id: true, code: true, name: true, region: true } },
        approvedBy: { select: { id: true, fullName: true } },
      },
    });
    if (!account) {
      throw new NotFoundException('Không tìm thấy hồ sơ đăng ký khách hàng');
    }

    const custLat = account.latitude !== null ? Number(account.latitude) : null;
    const custLng = account.longitude !== null ? Number(account.longitude) : null;

    const distributors = await this.prisma.distributor.findMany({
      where: { status: true },
      include: {
        warehouses: {
          where: { status: true },
          select: { id: true, code: true, name: true, type: true, latitude: true, longitude: true },
        },
        retailers: {
          where: { status: true },
          select: { id: true, code: true, name: true, phone: true, address: true },
          orderBy: { name: 'asc' },
          take: 100,
        },
      },
      orderBy: { id: 'asc' },
    });

    const distributorOptions = distributors
      .map((d) => {
        const salesWh = d.warehouses.find((w) => w.type === 'SALES') || d.warehouses[0] || null;
        const wLat = salesWh?.latitude !== null && salesWh?.latitude !== undefined ? Number(salesWh.latitude) : null;
        const wLng = salesWh?.longitude !== null && salesWh?.longitude !== undefined ? Number(salesWh.longitude) : null;
        const distanceKm = computeHaversineKm(custLat, custLng, wLat, wLng);

        return {
          id: d.id.toString(),
          code: d.code,
          name: d.name,
          region: d.region,
          address: d.address,
          phone: d.phone,
          bankCode: d.bankCode,
          bankName: d.bankName,
          bankAccountNo: d.bankAccountNo,
          bankAccountName: d.bankAccountName,
          warehouse: salesWh
            ? {
                id: salesWh.id.toString(),
                code: salesWh.code,
                name: salesWh.name,
                latitude: wLat,
                longitude: wLng,
              }
            : null,
          distanceKm,
          retailers: d.retailers.map((r) => ({
            id: r.id.toString(),
            code: r.code,
            name: r.name,
            phone: r.phone,
            address: r.address,
          })),
        };
      })
      .sort((a, b) => {
        if (a.distanceKm !== null && b.distanceKm !== null) return a.distanceKm - b.distanceKm;
        if (a.distanceKm !== null) return -1;
        if (b.distanceKm !== null) return 1;
        return 0;
      });

    return {
      customer: serializeCustomerAccount(account),
      distributors: distributorOptions,
    };
  }

  async approveRegistration(id: string, dto: ApproveCustomerDto, adminUserId: bigint) {
    if (!dto.addressVerified || !dto.coordinatesVerified) {
      throw new BadRequestException(
        'Admin bắt buộc xác nhận đã kiểm tra địa chỉ giao hàng và tọa độ GPS trước khi duyệt',
      );
    }
    if (!dto.distributorId) {
      throw new BadRequestException('Vui lòng chọn Nhà Phân Phối phụ trách cho khách hàng này');
    }

    const lat = Number(dto.latitude);
    const lng = Number(dto.longitude);
    if (Number.isNaN(lat) || Number.isNaN(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      throw new BadRequestException('Tọa độ GPS (Vĩ độ / Kinh độ) không hợp lệ');
    }

    const distributorId = BigInt(dto.distributorId);
    const distributor = await this.prisma.distributor.findUnique({
      where: { id: distributorId },
    });
    if (!distributor) {
      throw new NotFoundException('Nhà Phân Phối được chọn không tồn tại');
    }

    const existing = await this.prisma.customerAccount.findUnique({
      where: { id: BigInt(id) },
    });
    if (!existing) {
      throw new NotFoundException('Không tìm thấy hồ sơ đăng ký');
    }

    const province = (dto.province ?? existing.province ?? '').trim();
    const district = (dto.district ?? existing.district ?? '').trim();
    const ward = (dto.ward ?? existing.ward ?? '').trim();
    const streetAddress = (dto.streetAddress ?? existing.streetAddress ?? '').trim();
    const verifiedAddress =
      dto.address?.trim() ||
      [streetAddress, ward, district, province].filter(Boolean).join(', ') ||
      existing.address ||
      '';

    if (!verifiedAddress) {
      throw new BadRequestException('Địa chỉ giao hàng không được để trống');
    }

    const fullName = (dto.fullName ?? existing.fullName).trim();
    const storeName =
      existing.accountType === CustomerAccountType.STORE
        ? (dto.storeName ?? existing.storeName ?? fullName).trim()
        : null;

    const updated = await this.prisma.$transaction(async (tx) => {
      let targetRetailerId: bigint;

      if (dto.linkRetailerId) {
        const linked = await tx.retailer.findFirst({
          where: { id: BigInt(dto.linkRetailerId), distributorId },
        });
        if (!linked) {
          throw new NotFoundException('Điểm bán cần liên kết không thuộc Nhà Phân Phối đã chọn');
        }
        await tx.retailer.update({
          where: { id: linked.id },
          data: {
            address: verifiedAddress,
            latitude: lat,
            longitude: lng,
            phone: existing.phone,
            status: true,
          },
        });
        targetRetailerId = linked.id;
      } else if (existing.retailerId) {
        const currentRet = await tx.retailer.findUnique({
          where: { id: existing.retailerId },
        });
        if (currentRet && currentRet.distributorId === distributorId) {
          await tx.retailer.update({
            where: { id: currentRet.id },
            data: {
              name:
                existing.accountType === CustomerAccountType.STORE
                  ? storeName || fullName
                  : `KH ${fullName}`,
              address: verifiedAddress,
              phone: existing.phone,
              latitude: lat,
              longitude: lng,
              status: true,
            },
          });
          targetRetailerId = currentRet.id;
        } else {
          const prefix = existing.accountType === CustomerAccountType.STORE ? 'CH' : 'KL';
          const autoCode =
            dto.retailerCode?.trim().toUpperCase() ||
            `${prefix}-${existing.phone.slice(-4)}-${Math.floor(100 + Math.random() * 900)}`;
          const createdRet = await tx.retailer.create({
            data: {
              distributorId,
              code: autoCode.slice(0, 20),
              name:
                existing.accountType === CustomerAccountType.STORE
                  ? storeName || fullName
                  : `KH ${fullName}`,
              address: verifiedAddress,
              phone: existing.phone,
              latitude: lat,
              longitude: lng,
              status: true,
            },
          });
          targetRetailerId = createdRet.id;
        }
      } else {
        const prefix = existing.accountType === CustomerAccountType.STORE ? 'CH' : 'KL';
        const requestedCode = dto.retailerCode?.trim().toUpperCase();
        const code =
          requestedCode ||
          `${prefix}-${existing.phone.slice(-4)}-${Math.floor(100 + Math.random() * 900)}`;

        const duplicateCode = await tx.retailer.findFirst({
          where: { distributorId, code: code.slice(0, 20) },
        });
        if (duplicateCode) {
          throw new BadRequestException(
            `Mã điểm bán "${code}" đã tồn tại ở NPP ${distributor.name}. Vui lòng chọn mã khác hoặc liên kết điểm bán cũ.`,
          );
        }

        const createdRet = await tx.retailer.create({
          data: {
            distributorId,
            code: code.slice(0, 20),
            name:
              existing.accountType === CustomerAccountType.STORE
                ? storeName || fullName
                : `KH ${fullName}`,
            address: verifiedAddress,
            phone: existing.phone,
            latitude: lat,
            longitude: lng,
            status: true,
          },
        });
        targetRetailerId = createdRet.id;
      }

      return tx.customerAccount.update({
        where: { id: existing.id },
        data: {
          fullName,
          storeName,
          storeCategory: dto.storeCategory?.trim() || existing.storeCategory,
          province: province || existing.province,
          district: district || existing.district,
          ward: ward || existing.ward,
          streetAddress: streetAddress || existing.streetAddress,
          address: verifiedAddress,
          latitude: lat,
          longitude: lng,
          preferredDistributorId: distributorId,
          retailerId: targetRetailerId,
          approvalStatus: CustomerApprovalStatus.APPROVED,
          addressVerified: true,
          coordinatesVerified: true,
          approvedById: adminUserId,
          approvedAt: new Date(),
          rejectionReason: null,
          status: true,
        },
        include: {
          retailer: { include: { distributor: true } },
          preferredDistributor: { select: { id: true, code: true, name: true, region: true } },
          approvedBy: { select: { fullName: true } },
        },
      });
    });

    return serializeCustomerAccount(updated);
  }

  async rejectRegistration(id: string, reason: string, adminUserId: bigint) {
    if (!reason || !reason.trim()) {
      throw new BadRequestException('Vui lòng nhập lý do từ chối / yêu cầu bổ sung');
    }
    const existing = await this.prisma.customerAccount.findUnique({
      where: { id: BigInt(id) },
    });
    if (!existing) {
      throw new NotFoundException('Không tìm thấy hồ sơ đăng ký');
    }

    const updated = await this.prisma.customerAccount.update({
      where: { id: existing.id },
      data: {
        approvalStatus: CustomerApprovalStatus.REJECTED,
        rejectionReason: reason.trim(),
        addressVerified: false,
        coordinatesVerified: false,
        approvedById: adminUserId,
        approvedAt: null,
      },
      include: {
        retailer: { include: { distributor: true } },
        preferredDistributor: { select: { id: true, code: true, name: true, region: true } },
        approvedBy: { select: { fullName: true } },
      },
    });

    return serializeCustomerAccount(updated);
  }

  // ========================================================
  // Quản lý Banner Cloudinary & Ảnh Sản Phẩm & Bank VietQR
  // ========================================================

  private readonly allowedPlacements = new Set([
    'HERO_MAIN',
    'HERO_SIDE',
    'SHORTCUT',
    'CAMPAIGN_STRIP',
  ]);

  private normalizePlacement(raw?: string): string {
    const val = (raw || 'HERO_MAIN').trim().toUpperCase();
    if (val === 'HERO') return 'HERO_MAIN';
    if (val === 'PROMO_STRIP') return 'CAMPAIGN_STRIP';
    return this.allowedPlacements.has(val) ? val : 'HERO_MAIN';
  }

  async listBanners() {
    const banners = await this.prisma.shopBanner.findMany({
      orderBy: [{ placement: 'asc' }, { sortOrder: 'asc' }, { id: 'desc' }],
    });
    return banners.map((b) => ({
      ...b,
      placement: this.normalizePlacement(b.placement),
      id: b.id.toString(),
    }));
  }

  async createBanner(body: {
    title?: string;
    subtitle?: string;
    badgeText?: string;
    campaignTag?: string;
    imageUrl: string;
    cloudinaryPublicId?: string;
    linkUrl?: string;
    placement?: string;
    startDate?: string | null;
    endDate?: string | null;
    sortOrder?: number;
    isActive?: boolean;
  }) {
    if (!body.imageUrl?.trim()) {
      throw new BadRequestException('Vui lòng tải ảnh quảng cáo lên Cloudinary trước khi lưu');
    }

    const startDate = body.startDate ? new Date(body.startDate) : null;
    const endDate = body.endDate ? new Date(body.endDate) : null;
    if (startDate && endDate && startDate > endDate) {
      throw new BadRequestException('Ngày kết thúc phải lớn hơn hoặc bằng ngày bắt đầu');
    }

    const placement = this.normalizePlacement(body.placement);
    const cleanTitle = body.title?.trim() || `Banner ${placement}`;

    const banner = await this.prisma.shopBanner.create({
      data: {
        title: cleanTitle,
        subtitle: body.subtitle?.trim() || null,
        badgeText: body.badgeText?.trim() || null,
        campaignTag: body.campaignTag?.trim() || null,
        imageUrl: body.imageUrl.trim(),
        cloudinaryPublicId: body.cloudinaryPublicId?.trim() || null,
        linkUrl: body.linkUrl?.trim() || null,
        placement,
        startDate,
        endDate,
        sortOrder: Number(body.sortOrder || 0),
        isActive: body.isActive !== false,
      },
    });

    return { ...banner, id: banner.id.toString() };
  }

  async updateBanner(id: string, body: any) {
    const existing = await this.prisma.shopBanner.findUnique({ where: { id: BigInt(id) } });
    if (!existing) throw new NotFoundException('Không tìm thấy banner');

    const startDate =
      body.startDate !== undefined ? (body.startDate ? new Date(body.startDate) : null) : existing.startDate;
    const endDate =
      body.endDate !== undefined ? (body.endDate ? new Date(body.endDate) : null) : existing.endDate;
    if (startDate && endDate && startDate > endDate) {
      throw new BadRequestException('Ngày kết thúc chiến dịch phải lớn hơn hoặc bằng ngày bắt đầu');
    }

    const updated = await this.prisma.shopBanner.update({
      where: { id: existing.id },
      data: {
        ...(body.title !== undefined ? { title: body.title.trim() } : {}),
        ...(body.subtitle !== undefined ? { subtitle: body.subtitle?.trim() || null } : {}),
        ...(body.badgeText !== undefined ? { badgeText: body.badgeText?.trim() || null } : {}),
        ...(body.campaignTag !== undefined ? { campaignTag: body.campaignTag?.trim() || null } : {}),
        ...(body.imageUrl !== undefined ? { imageUrl: body.imageUrl.trim() } : {}),
        ...(body.cloudinaryPublicId !== undefined
          ? { cloudinaryPublicId: body.cloudinaryPublicId?.trim() || null }
          : {}),
        ...(body.linkUrl !== undefined ? { linkUrl: body.linkUrl?.trim() || null } : {}),
        ...(body.placement !== undefined ? { placement: this.normalizePlacement(body.placement) } : {}),
        ...(body.startDate !== undefined ? { startDate } : {}),
        ...(body.endDate !== undefined ? { endDate } : {}),
        ...(body.sortOrder !== undefined ? { sortOrder: Number(body.sortOrder) } : {}),
        ...(body.isActive !== undefined ? { isActive: Boolean(body.isActive) } : {}),
      },
    });

    return { ...updated, id: updated.id.toString() };
  }

  async deleteBanner(id: string) {
    const existing = await this.prisma.shopBanner.findUnique({ where: { id: BigInt(id) } });
    if (!existing) throw new NotFoundException('Không tìm thấy banner');

    if (existing.cloudinaryPublicId) {
      await this.cloudinaryService.deleteImage(existing.cloudinaryPublicId);
    }
    await this.prisma.shopBanner.delete({ where: { id: existing.id } });
    return { success: true };
  }

  async listProductsMedia(search?: string) {
    const where: any = { status: true };
    if (search?.trim()) {
      where.OR = [
        { name: { contains: search.trim() } },
        { sku: { contains: search.trim() } },
      ];
    }
    const products = await this.prisma.product.findMany({
      where,
      include: { category: { select: { name: true } } },
      orderBy: { id: 'asc' },
      take: 100,
    });
    return products.map((p) => ({
      id: p.id.toString(),
      sku: p.sku,
      name: p.name,
      categoryName: p.category?.name || 'Khác',
      basePrice: Number(p.basePrice || 0),
      imageUrl: p.imageUrl || null,
      retailImageUrl: p.retailImageUrl || null,
    }));
  }

  async updateProductImages(
    productId: string,
    body: { imageUrl?: string | null; retailImageUrl?: string | null },
  ) {
    const existing = await this.prisma.product.findUnique({ where: { id: BigInt(productId) } });
    if (!existing) throw new NotFoundException('Không tìm thấy sản phẩm');

    const updated = await this.prisma.product.update({
      where: { id: existing.id },
      data: {
        ...(body.imageUrl !== undefined ? { imageUrl: body.imageUrl?.trim() || null } : {}),
        ...(body.retailImageUrl !== undefined
          ? { retailImageUrl: body.retailImageUrl?.trim() || null }
          : {}),
      },
    });
    return {
      id: updated.id.toString(),
      sku: updated.sku,
      name: updated.name,
      imageUrl: updated.imageUrl,
      retailImageUrl: updated.retailImageUrl,
    };
  }

  async listCategoriesMedia() {
    const categories = await this.prisma.productCategory.findMany({
      include: {
        _count: { select: { products: { where: { status: true } } } },
      },
      orderBy: { id: 'asc' },
    });
    return categories.map((c) => ({
      id: c.id.toString(),
      name: c.name,
      imageUrl: c.imageUrl || null,
      productCount: c._count?.products || 0,
    }));
  }

  async updateCategoryImage(categoryId: string, imageUrl?: string | null) {
    const existing = await this.prisma.productCategory.findUnique({
      where: { id: BigInt(categoryId) },
    });
    if (!existing) throw new NotFoundException('Không tìm thấy danh mục sản phẩm');

    const updated = await this.prisma.productCategory.update({
      where: { id: existing.id },
      data: { imageUrl: imageUrl?.trim() || null },
    });
    return {
      id: updated.id.toString(),
      name: updated.name,
      imageUrl: updated.imageUrl || null,
    };
  }

  async updateDistributorBank(
    distributorId: string,
    body: {
      bankCode?: string;
      bankName?: string;
      bankAccountNo?: string;
      bankAccountName?: string;
    },
  ) {
    const existing = await this.prisma.distributor.findUnique({
      where: { id: BigInt(distributorId) },
    });
    if (!existing) throw new NotFoundException('Không tìm thấy Nhà Phân Phối');

    const updated = await this.prisma.distributor.update({
      where: { id: existing.id },
      data: {
        bankCode: body.bankCode?.trim().toUpperCase() || null,
        bankName: body.bankName?.trim() || null,
        bankAccountNo: body.bankAccountNo?.trim() || null,
        bankAccountName: body.bankAccountName?.trim().toUpperCase() || null,
      },
    });

    return {
      id: updated.id.toString(),
      code: updated.code,
      name: updated.name,
      bankCode: updated.bankCode,
      bankName: updated.bankName,
      bankAccountNo: updated.bankAccountNo,
      bankAccountName: updated.bankAccountName,
    };
  }
}
