import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { PromotionService } from '../promotion/promotion.service';

export interface ShopProductQuery {
  cursor?: string;
  page?: number;
  limit?: number;
  categoryId?: string;
  search?: string;
  accountType?: string;
  distributorId?: string;
  sortBy?: string;
  inStockOnly?: boolean;
  minPrice?: number;
  maxPrice?: number;
}

@Injectable()
export class ShopCatalogService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly promotionService: PromotionService,
  ) {}

  async getPublicDistributors() {
    const distributors = await this.prisma.distributor.findMany({
      where: { status: true },
      include: {
        warehouses: {
          where: { status: true, type: 'SALES' },
          select: {
            id: true,
            code: true,
            name: true,
            latitude: true,
            longitude: true,
          },
          take: 1,
        },
      },
      orderBy: { id: 'asc' },
    });

    return distributors.map((d) => {
      const mainWh = d.warehouses[0] || null;
      return {
        id: d.id.toString(),
        code: d.code,
        name: d.name,
        address: d.address || null,
        phone: d.phone || null,
        region: d.region || null,
        channel: d.channel || null,
        hasVietQrBank: Boolean(d.bankCode && d.bankAccountNo),
        warehouse: mainWh
          ? {
              id: mainWh.id.toString(),
              code: mainWh.code,
              name: mainWh.name,
              latitude: mainWh.latitude !== null ? Number(mainWh.latitude) : null,
              longitude: mainWh.longitude !== null ? Number(mainWh.longitude) : null,
            }
          : null,
      };
    });
  }

  async getStorefrontBanners() {
    const now = new Date();
    const banners = await this.prisma.shopBanner.findMany({
      where: {
        isActive: true,
        AND: [
          { OR: [{ startDate: null }, { startDate: { lte: now } }] },
          { OR: [{ endDate: null }, { endDate: { gte: now } }] },
        ],
      },
      orderBy: [{ sortOrder: 'asc' }, { id: 'desc' }],
    });

    return banners.map((b) => ({
      id: b.id.toString(),
      title: b.title,
      subtitle: b.subtitle,
      badgeText: b.badgeText,
      campaignTag: b.campaignTag,
      imageUrl: b.imageUrl,
      cloudinaryPublicId: b.cloudinaryPublicId,
      linkUrl: b.linkUrl,
      placement: b.placement === 'HERO' ? 'HERO_MAIN' : b.placement,
      startDate: b.startDate,
      endDate: b.endDate,
      sortOrder: b.sortOrder,
    }));
  }

  async getActivePromotions(distributorId?: string) {
    const now = new Date();
    const where: any = {
      status: true,
      startDate: { lte: now },
      endDate: { gte: now },
    };

    if (distributorId && distributorId !== 'ALL') {
      where.OR = [
        { distributorId: null },
        { distributorId: BigInt(distributorId) },
      ];
    }

    const promos = await this.prisma.promotion.findMany({
      where,
      include: {
        percentageDiscount: { include: { products: { include: { product: { select: { id: true, name: true, sku: true } } } } } },
        combo: { include: { items: { include: { product: { select: { id: true, name: true, sku: true } } } } } },
        buyNGetM: {
          include: {
            items: {
              include: {
                buyProduct: { select: { id: true, name: true, sku: true } },
                freeProduct: { select: { id: true, name: true, sku: true } },
              },
            },
          },
        },
        invoiceDiscount: true,
      },
      orderBy: { endDate: 'asc' },
      take: 12,
    });

    return promos.map((p) => ({
      id: p.id.toString(),
      name: p.name,
      description: p.description,
      promotionType: p.promotionType,
      circularCode: p.circularCode,
      startDate: p.startDate,
      endDate: p.endDate,
      percentageDiscount: p.percentageDiscount
        ? {
            discountPercent: Number(p.percentageDiscount.discountPercent),
            minQuantity: Number(p.percentageDiscount.minQuantity || 1),
          }
        : null,
      invoiceDiscount: p.invoiceDiscount
        ? {
            minOrderAmount: Number(p.invoiceDiscount.minOrderAmount),
            discountPercent: p.invoiceDiscount.discountPercent
              ? Number(p.invoiceDiscount.discountPercent)
              : null,
            discountAmount: p.invoiceDiscount.discountAmount
              ? Number(p.invoiceDiscount.discountAmount)
              : null,
          }
        : null,
      buyNGetM: p.buyNGetM
        ? {
            buyQuantity: p.buyNGetM.buyQuantity,
            freeQuantity: p.buyNGetM.freeQuantity,
          }
        : null,
      combo: p.combo
        ? {
            comboPrice: Number(p.combo.comboPrice),
          }
        : null,
    }));
  }

  async getCategories() {
    const categories = await this.prisma.productCategory.findMany({
      include: {
        _count: {
          select: {
            products: { where: { status: true } },
          },
        },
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

  private resolvePricing(product: any, accountType: string) {
    let basePrice = Number(product.basePrice || 0);
    if (basePrice <= 0) {
      const seedVal = Math.abs(Number(product.id) * 31);
      basePrice = (12 + (seedVal % 35)) * 10000;
    }
    const wholesalePrice = Math.round(basePrice * 0.88);
    const activePrice = accountType === 'STORE' ? wholesalePrice : basePrice;
    return { basePrice, wholesalePrice, activePrice };
  }

  private summarizeLots(stockLots: any[]) {
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);
    let totalAvailable = 0;
    let nearestExpiryDate: Date | null = null;
    let mainLotNumber: string | null = null;

    for (const lot of stockLots || []) {
      if (lot.status !== 'GOOD') continue;
      if (lot.expiryDate && new Date(lot.expiryDate) < todayStart) continue;
      const onHand = Number(lot.stockBalance?.quantityOnHand || 0);
      const reserved = Number(lot.stockBalance?.quantityReserved || 0);
      const avail = Math.max(0, onHand - reserved);
      totalAvailable += avail;

      if (
        avail > 0 &&
        lot.expiryDate &&
        (!nearestExpiryDate || new Date(lot.expiryDate) < new Date(nearestExpiryDate))
      ) {
        nearestExpiryDate = lot.expiryDate;
        mainLotNumber = lot.lotNumber;
      }
    }

    return {
      totalAvailable,
      nearestExpiryDate: nearestExpiryDate
        ? new Date(nearestExpiryDate).toISOString().slice(0, 10)
        : null,
      mainLotNumber,
    };
  }

  async getProducts(query: ShopProductQuery = {}) {
    const {
      page = 1,
      limit = 20,
      categoryId,
      search,
      accountType = 'CONSUMER',
      distributorId,
      sortBy = 'popular',
      inStockOnly = false,
      minPrice,
      maxPrice,
    } = query;

    const where: any = {
      status: true,
      NOT: { productType: 'REJECTED' },
    };

    if (categoryId) {
      where.categoryId = BigInt(categoryId);
    }

    if (search && search.trim()) {
      const q = search.trim();
      where.OR = [{ name: { contains: q } }, { sku: { contains: q } }];
    }

    const stockLotWhere: any = {
      status: 'GOOD',
      warehouse: {
        status: true,
        type: 'SALES',
        ...(distributorId && distributorId !== 'ALL'
          ? { distributorId: BigInt(distributorId) }
          : {}),
      },
    };

    const allProducts = await this.prisma.product.findMany({
      where,
      include: {
        category: true,
        stockLots: {
          where: stockLotWhere,
          include: { stockBalance: true },
        },
      },
      orderBy: { id: 'asc' },
    });

    let mapped = allProducts.map((p: any) => {
      const stock = this.summarizeLots(p.stockLots);
      const pricing = this.resolvePricing(p, accountType);
      return {
        id: p.id.toString(),
        sku: p.sku,
        name: p.name,
        unit: p.unit || 'THÙNG',
        retailUnit: p.retailUnit || 'Chai/Gói',
        conversionRate: p.conversionRate || 1,
        weightKg: p.weightKg ? Number(p.weightKg) : 10,
        groupStdSku: p.groupStdSku || null,
        expiryDate: stock.nearestExpiryDate,
        lotNumber: stock.mainLotNumber,
        categoryName: p.category?.name || 'Khác',
        categoryId: p.categoryId ? p.categoryId.toString() : null,
        imageUrl: p.imageUrl || null,
        retailImageUrl: p.retailImageUrl || null,
        ...pricing,
        productType: p.productType || 'COMMERCIAL',
        isSample: p.productType === 'SAMPLE',
        availableQty: stock.totalAvailable,
        inStock: stock.totalAvailable > 0,
        createdAt: p.createdAt,
      };
    });

    // Bộ lọc tình trạng tồn kho & khoảng giá trên toàn bộ kết quả
    if (inStockOnly) {
      mapped = mapped.filter((p) => p.inStock);
    }
    if (minPrice !== undefined && !Number.isNaN(Number(minPrice)) && Number(minPrice) > 0) {
      mapped = mapped.filter((p) => p.activePrice >= Number(minPrice));
    }
    if (maxPrice !== undefined && !Number.isNaN(Number(maxPrice)) && Number(maxPrice) > 0) {
      mapped = mapped.filter((p) => p.activePrice <= Number(maxPrice));
    }

    // Sắp xếp toàn cục chuẩn TMĐT
    switch (sortBy) {
      case 'newest':
        mapped.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
        break;
      case 'price_asc':
        mapped.sort((a, b) => a.activePrice - b.activePrice);
        break;
      case 'price_desc':
        mapped.sort((a, b) => b.activePrice - a.activePrice);
        break;
      case 'name_asc':
        mapped.sort((a, b) => a.name.localeCompare(b.name, 'vi'));
        break;
      case 'popular':
      default:
        // Ưu tiên sản phẩm còn hàng lên trước, sau đó theo tồn khả dụng giảm dần
        mapped.sort((a, b) => {
          if (a.inStock !== b.inStock) return a.inStock ? -1 : 1;
          return b.availableQty - a.availableQty || Number(a.id) - Number(b.id);
        });
        break;
    }

    const totalCount = mapped.length;
    const take = Math.min(60, Math.max(1, Number(limit) || 20));
    const pageNum = Math.max(1, Number(page) || 1);
    const startIdx = (pageNum - 1) * take;
    const items = mapped.slice(startIdx, startIdx + take);
    const hasMore = startIdx + take < totalCount;
    const nextCursor = hasMore ? String(pageNum + 1) : null;

    return {
      items,
      nextCursor,
      hasMore,
      totalCount,
      page: pageNum,
      totalPages: Math.max(1, Math.ceil(totalCount / take)),
    };
  }

  async getProductDetail(
    productId: string,
    accountType: string = 'CONSUMER',
    distributorId?: string,
  ) {
    if (!productId) {
      throw new BadRequestException('Mã sản phẩm không hợp lệ');
    }

    const stockLotWhere: any = {
      status: 'GOOD',
      warehouse: {
        status: true,
        type: 'SALES',
        ...(distributorId && distributorId !== 'ALL'
          ? { distributorId: BigInt(distributorId) }
          : {}),
      },
    };

    const p = await this.prisma.product.findUnique({
      where: { id: BigInt(productId) },
      include: {
        category: true,
        stockLots: {
          where: stockLotWhere,
          include: { stockBalance: true },
        },
      },
    });

    if (!p || !p.status) {
      throw new NotFoundException('Không tìm thấy sản phẩm');
    }

    const stock = this.summarizeLots(p.stockLots);
    const pricing = this.resolvePricing(p, accountType);
    const conversionRate = p.conversionRate && p.conversionRate > 0 ? p.conversionRate : 1;
    const retailUnitPrice = Math.round(pricing.activePrice / conversionRate);

    const relatedList = await this.prisma.product.findMany({
      where: {
        status: true,
        categoryId: p.categoryId,
        id: { not: p.id },
      },
      take: 4,
      include: {
        category: true,
        stockLots: {
          where: stockLotWhere,
          include: { stockBalance: true },
        },
      },
    });

    const relatedProducts = relatedList.map((item: any) => {
      const rStock = this.summarizeLots(item.stockLots);
      const rPrice = this.resolvePricing(item, accountType);
      return {
        id: item.id.toString(),
        sku: item.sku,
        name: item.name,
        unit: item.unit || 'THÙNG',
        retailUnit: item.retailUnit || 'Chai/Gói',
        conversionRate: item.conversionRate || 1,
        categoryName: item.category?.name || 'Khác',
        imageUrl: item.imageUrl || null,
        retailImageUrl: item.retailImageUrl || null,
        ...rPrice,
        availableQty: rStock.totalAvailable,
        inStock: rStock.totalAvailable > 0,
      };
    });

    return {
      id: p.id.toString(),
      sku: p.sku,
      name: p.name,
      unit: p.unit || 'THÙNG',
      retailUnit: p.retailUnit || 'Chai/Gói',
      conversionRate,
      weightKg: p.weightKg ? Number(p.weightKg) : 10,
      groupStdSku: p.groupStdSku || null,
      imageUrl: p.imageUrl || null,
      retailImageUrl: p.retailImageUrl || null,
      expiryDate: stock.nearestExpiryDate,
      lotNumber: stock.mainLotNumber,
      categoryName: p.category?.name || 'Khác',
      categoryId: p.categoryId ? p.categoryId.toString() : null,
      productType: p.productType || 'COMMERCIAL',
      isSample: p.productType === 'SAMPLE',
      ...pricing,
      retailUnitPrice,
      availableQty: stock.totalAvailable,
      inStock: stock.totalAvailable > 0,
      relatedProducts,
    };
  }

  async evaluateCartPromotions(
    distributorId: string | undefined,
    accountType: string,
    items: Array<{ productId: string | number; quantity: number }>,
  ) {
    if (!Array.isArray(items) || items.length === 0) {
      return {
        subtotal: 0,
        totalDiscount: 0,
        finalTotal: 0,
        freeItems: [],
        appliedPromotions: [],
      };
    }

    let resolvedDistId: bigint;
    if (distributorId && distributorId !== 'ALL') {
      resolvedDistId = BigInt(distributorId);
    } else {
      const firstDist = await this.prisma.distributor.findFirst({
        where: { status: true },
        orderBy: { id: 'asc' },
      });
      if (!firstDist) {
        return {
          subtotal: 0,
          totalDiscount: 0,
          finalTotal: 0,
          freeItems: [],
          appliedPromotions: [],
        };
      }
      resolvedDistId = firstDist.id;
    }

    const productIds = items.map((it) => BigInt(it.productId));
    const products = await this.prisma.product.findMany({
      where: { id: { in: productIds } },
    });
    const prodMap = new Map(products.map((p) => [p.id.toString(), p]));

    const pricedItems = items
      .map((it) => {
        const prod = prodMap.get(String(it.productId));
        if (!prod) return null;
        const pricing = this.resolvePricing(prod, accountType);
        const qty = Math.max(1, Number(it.quantity) || 1);
        return {
          productId: prod.id.toString(),
          quantity: qty,
          unitPrice: pricing.activePrice,
        };
      })
      .filter(Boolean) as Array<{ productId: string; quantity: number; unitPrice: number }>;

    const subtotal = pricedItems.reduce((s, it) => s + it.quantity * it.unitPrice, 0);

    const promoResult: any = await this.promotionService.evaluateOrderPromotions(resolvedDistId, {
      items: pricedItems,
      orderDate: new Date(),
    });

    const itemDisc = Number(promoResult?.totalItemDiscountAmount || 0);
    const invDisc = Number(promoResult?.invoiceDiscount?.discountAmount || 0);
    const totalDiscount = Math.min(subtotal, Math.round(itemDisc + invDisc));

    return {
      subtotal: Math.round(subtotal),
      itemDiscount: Math.round(itemDisc),
      invoiceDiscount: Math.round(invDisc),
      totalDiscount,
      finalTotal: Math.max(0, Math.round(subtotal - totalDiscount)),
      freeItems: promoResult?.freeItems || [],
      appliedPromotions: promoResult?.appliedPromotions || [],
    };
  }
}
