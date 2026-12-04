import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { PromotionService } from './promotion.service';
import { PrismaService } from '../../prisma/prisma.service';
import { NotificationService } from '../notification/notification.service';

describe('PromotionService', () => {
  let service: PromotionService;
  let prisma: any;
  let notificationService: { notifyRoleUsers: jest.Mock };

  beforeEach(async () => {
    prisma = {
      promotion: {
        updateMany: jest.fn().mockResolvedValue({ count: 0 }),
        findMany: jest.fn().mockResolvedValue([]),
        findFirst: jest.fn(),
        findUnique: jest.fn(),
        update: jest.fn().mockResolvedValue({}),
        create: jest.fn(),
        delete: jest.fn().mockResolvedValue({}),
      },
      stockLot: {
        findMany: jest.fn().mockResolvedValue([]),
      },
      product: {
        findMany: jest.fn().mockResolvedValue([]),
        findFirst: jest.fn(),
      },
      $transaction: jest.fn(async (cb: any) => cb(prisma)),
      promotionPercentageDiscount: { update: jest.fn().mockResolvedValue({}) },
      promotionPercentageProduct: { deleteMany: jest.fn(), createMany: jest.fn() },
      promotionCombo: { update: jest.fn().mockResolvedValue({}) },
      promotionComboItem: { deleteMany: jest.fn(), createMany: jest.fn() },
      promotionBuyNGetM: { update: jest.fn().mockResolvedValue({}) },
      promotionBuyNGetMItem: { deleteMany: jest.fn(), createMany: jest.fn() },
      promotionInvoiceDiscount: { update: jest.fn().mockResolvedValue({}) },
    };

    notificationService = {
      notifyRoleUsers: jest.fn().mockResolvedValue([{ id: 1n }, { id: 2n }]),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PromotionService,
        { provide: PrismaService, useValue: prisma },
        { provide: NotificationService, useValue: notificationService },
      ],
    }).compile();

    service = module.get<PromotionService>(PromotionService);
  });

  describe('checkAndExpirePromotions', () => {
    it('expires promotions past endDate and disables out-of-stock BUY_N_GET_M promos', async () => {
      prisma.promotion.findMany.mockResolvedValue([
        {
          id: 7n,
          buyNGetM: {
            items: [{ freeProductId: 50n }],
          },
        },
      ]);
      prisma.stockLot.findMany.mockResolvedValue([
        {
          productId: 50n,
          stockBalance: { quantityOnHand: 5, quantityReserved: 5 },
        },
      ]);

      await service.checkAndExpirePromotions(1);

      expect(prisma.promotion.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ status: true }),
          data: { status: false },
        }),
      );
      expect(prisma.promotion.update).toHaveBeenCalledWith({
        where: { id: 7n },
        data: { status: false },
      });
    });

    it('returns early when distributorId is ALL', async () => {
      await service.checkAndExpirePromotions('ALL');
      expect(prisma.promotion.findMany).not.toHaveBeenCalled();
    });
  });

  describe('getPromotions & getPromotionById', () => {
    it('lists promotions with search, status, and type filters and serializes BigInt/Decimal', async () => {
      prisma.promotion.findMany
        .mockResolvedValueOnce([]) // inside checkAndExpirePromotions
        .mockResolvedValueOnce([
          {
            id: 12n,
            name: 'Giảm 10%',
            promotionType: 'PERCENTAGE',
            status: true,
            createdAt: new Date('2026-01-01'),
            percentageDiscount: { discountPercent: { toNumber: () => 10 } },
          },
        ]);

      const result = await service.getPromotions(1, {
        status: 'true',
        search: 'Giảm',
        promotionType: 'PERCENTAGE',
      });

      expect(result[0]).toMatchObject({
        id: '12',
        name: 'Giảm 10%',
        percentageDiscount: { discountPercent: 10 },
      });
    });

    it('returns promotion by id or throws NotFoundException', async () => {
      prisma.promotion.findFirst.mockResolvedValueOnce(null);
      await expect(service.getPromotionById('999', 1)).rejects.toThrow(NotFoundException);

      prisma.promotion.findFirst.mockResolvedValueOnce({ id: 5n, name: 'KM 5' });
      expect(await service.getPromotionById('5', 1)).toEqual({ id: '5', name: 'KM 5' });
    });
  });

  describe('getClearanceCandidates', () => {
    it('aggregates available stock per product, excludes 0-stock items, and sorts descending', async () => {
      prisma.stockLot.findMany.mockResolvedValue([
        { productId: 1n, product: { id: 1n, name: 'SP A' }, stockBalance: { quantityOnHand: 10, quantityReserved: 2 } },
        { productId: 1n, product: { id: 1n, name: 'SP A' }, stockBalance: { quantityOnHand: 5, quantityReserved: 0 } },
        { productId: 2n, product: { id: 2n, name: 'SP B' }, stockBalance: { quantityOnHand: 20, quantityReserved: 0 } },
        { productId: 3n, product: { id: 3n, name: 'SP C' }, stockBalance: { quantityOnHand: 4, quantityReserved: 4 } },
      ]);

      const candidates = await service.getClearanceCandidates(1);

      expect(candidates).toHaveLength(2);
      expect(candidates[0]).toMatchObject({ product: { id: '2', name: 'SP B' }, availableQty: 20 });
      expect(candidates[1]).toMatchObject({ product: { id: '1', name: 'SP A' }, availableQty: 13 });
    });
  });

  describe('createPromotion & sendCircular', () => {
    it('validates invalid payload fields', async () => {
      await expect(
        service.createPromotion(1, { name: '  ', startDate: '2026-01-01', endDate: '2026-01-10' }),
      ).rejects.toThrow(BadRequestException);

      await expect(
        service.createPromotion(1, { name: 'Bad date', startDate: 'not-a-date', endDate: '2026-05-01' }),
      ).rejects.toThrow(BadRequestException);

      await expect(
        service.createPromotion(1, { name: 'KM sai ngày', startDate: '2026-05-10', endDate: '2026-05-01' }),
      ).rejects.toThrow(BadRequestException);

      await expect(
        service.createPromotion(1, {
          name: 'KM sai loại',
          promotionType: 'INVALID_TYPE',
          startDate: '2026-05-01',
          endDate: '2026-05-10',
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('validates and creates PERCENTAGE, COMBO, BUY_N_GET_M, and INVOICE_DISCOUNT promotions', async () => {
      // PERCENTAGE errors
      await expect(
        service.createPromotion(1, {
          name: 'KM %',
          promotionType: 'PERCENTAGE',
          startDate: '2026-05-01',
          endDate: '2026-05-10',
          discountPercent: 150,
          productIds: ['1'],
        }),
      ).rejects.toThrow(BadRequestException);

      await expect(
        service.createPromotion(1, {
          name: 'KM %',
          promotionType: 'PERCENTAGE',
          startDate: '2026-05-01',
          endDate: '2026-05-10',
          discountPercent: 10,
          productIds: [],
        }),
      ).rejects.toThrow(BadRequestException);

      // PERCENTAGE success with sendCircular
      prisma.promotion.create.mockResolvedValueOnce({
        id: 1n,
        name: 'KM 10%',
        circularCode: 'CV-001',
        scope: 'DISTRIBUTOR',
        distributorId: 1n,
        startDate: new Date('2026-05-01'),
        endDate: new Date('2026-05-10'),
      });
      const pctRes = await service.createPromotion(1, {
        name: 'KM 10%',
        promotionType: 'PERCENTAGE',
        startDate: '2026-05-01',
        endDate: '2026-05-10',
        scope: 'DISTRIBUTOR',
        circularCode: 'cv-001',
        issuedById: 9,
        sendCircular: true,
        discountPercent: 10,
        minQuantity: 2,
        maxQuantityPerOrder: 20,
        productIds: ['1', '2'],
      });
      expect(pctRes.id).toBe('1');
      expect(notificationService.notifyRoleUsers).toHaveBeenCalledTimes(1);

      // COMBO errors & success
      await expect(
        service.createPromotion(1, {
          name: 'Combo',
          promotionType: 'COMBO',
          startDate: '2026-05-01',
          endDate: '2026-05-10',
          comboPrice: 0,
          comboItems: [{ productId: 1 }, { productId: 2 }],
        }),
      ).rejects.toThrow(BadRequestException);

      await expect(
        service.createPromotion(1, {
          name: 'Combo',
          promotionType: 'COMBO',
          startDate: '2026-05-01',
          endDate: '2026-05-10',
          comboPrice: 99000,
          comboItems: [{ productId: 1 }],
        }),
      ).rejects.toThrow(BadRequestException);

      prisma.promotion.create.mockResolvedValueOnce({ id: 2n, name: 'Combo 99k' });
      const comboRes = await service.createPromotion(1, {
        name: 'Combo 99k',
        promotionType: 'COMBO',
        startDate: '2026-05-01',
        endDate: '2026-05-10',
        comboPrice: 99000,
        comboItems: [
          { productId: 1, quantity: 1 },
          { productId: 2, quantity: 2 },
        ],
      });
      expect(comboRes.id).toBe('2');

      // BUY_N_GET_M errors & success
      await expect(
        service.createPromotion(1, {
          name: 'Mua tặng',
          promotionType: 'BUY_N_GET_M',
          startDate: '2026-05-01',
          endDate: '2026-05-10',
          buyQuantity: 0,
          freeQuantity: 1,
          buyNGetMItems: [{ buyProductId: 1, freeProductId: 2 }],
        }),
      ).rejects.toThrow(BadRequestException);

      await expect(
        service.createPromotion(1, {
          name: 'Mua tặng',
          promotionType: 'BUY_N_GET_M',
          startDate: '2026-05-01',
          endDate: '2026-05-10',
          buyQuantity: 3,
          freeQuantity: 1,
          buyNGetMItems: [],
        }),
      ).rejects.toThrow(BadRequestException);

      prisma.promotion.create.mockResolvedValueOnce({ id: 3n, name: 'Mua 3 tặng 1' });
      const bngmRes = await service.createPromotion(1, {
        name: 'Mua 3 tặng 1',
        promotionType: 'BUY_N_GET_M',
        startDate: '2026-05-01',
        endDate: '2026-05-10',
        buyQuantity: 3,
        freeQuantity: 1,
        buyNGetMItems: [{ buyProductId: 1, freeProductId: 2 }],
      });
      expect(bngmRes.id).toBe('3');

      // INVOICE_DISCOUNT errors & success
      await expect(
        service.createPromotion(1, {
          name: 'CK Đơn',
          promotionType: 'INVOICE_DISCOUNT',
          startDate: '2026-05-01',
          endDate: '2026-05-10',
          minOrderAmount: -10,
          discountPercent: 5,
        }),
      ).rejects.toThrow(BadRequestException);

      await expect(
        service.createPromotion(1, {
          name: 'CK Đơn',
          promotionType: 'INVOICE_DISCOUNT',
          startDate: '2026-05-01',
          endDate: '2026-05-10',
          minOrderAmount: 500000,
        }),
      ).rejects.toThrow(BadRequestException);

      prisma.promotion.create.mockResolvedValueOnce({ id: 4n, name: 'CK 5%' });
      const invRes = await service.createPromotion(1, {
        name: 'CK 5%',
        promotionType: 'INVOICE_DISCOUNT',
        startDate: '2026-05-01',
        endDate: '2026-05-10',
        minOrderAmount: 500000,
        discountPercent: 5,
      });
      expect(invRes.id).toBe('4');
    });

    it('sends circular notification or throws NotFoundException', async () => {
      prisma.promotion.findUnique.mockResolvedValueOnce(null);
      await expect(service.sendCircular('999')).rejects.toThrow(NotFoundException);

      prisma.promotion.findUnique.mockResolvedValueOnce({
        id: 10n,
        circularCode: null,
        issuedById: null,
        createdAt: new Date('2026-03-01'),
      });
      prisma.promotion.update.mockResolvedValueOnce({
        id: 10n,
        name: 'KM Tháng 3',
        circularCode: 'CV-KM-202603-1234',
        scope: 'ALL',
        startDate: new Date('2026-03-01'),
        endDate: new Date('2026-03-31'),
      });

      const res = await service.sendCircular('10', 1);
      expect(res.success).toBe(true);
      expect(res.notifiedCount).toBe(2);
    });
  });

  describe('autoGeneratePromotion', () => {
    it('supports BULK_QUANTITY, CLEARANCE_STOCK, INVOICE_TOTAL, BUY_N_GET_M and rejects unknown type', async () => {
      prisma.product.findMany.mockResolvedValue([
        { id: 1n, name: 'Mì Omachi' },
        { id: 2n, name: 'Nước mắm Chin-su' },
        { id: 3n, name: 'Tương ớt' },
      ]);
      prisma.promotion.create.mockResolvedValue({ id: 100n, name: 'Auto' });

      await service.autoGeneratePromotion(1, { autoType: 'BULK_QUANTITY', productIds: ['1', '2', '3'] });
      await service.autoGeneratePromotion(1, { autoType: 'BULK_QUANTITY', productIds: [] });

      prisma.stockLot.findMany.mockResolvedValue([
        { productId: 1n, product: { id: 1n, name: 'SP Xả' }, stockBalance: { quantityOnHand: 50, quantityReserved: 0 } },
      ]);
      await service.autoGeneratePromotion(1, { autoType: 'CLEARANCE_STOCK' });
      await service.autoGeneratePromotion(1, { autoType: 'CLEARANCE_STOCK', productIds: ['1'] });

      await service.autoGeneratePromotion(1, { autoType: 'INVOICE_TOTAL', minOrderAmount: 1000000, discountPercent: 5 });

      prisma.product.findFirst.mockResolvedValue({ id: 1n, name: 'SP 1' });
      await service.autoGeneratePromotion(1, { autoType: 'BUY_N_GET_M' });

      await expect(service.autoGeneratePromotion(1, { autoType: 'UNKNOWN' })).rejects.toThrow(BadRequestException);
    });
  });

  describe('updatePromotion & deletePromotion', () => {
    it('updates all 4 promotion types inside a transaction and deletes promotion', async () => {
      prisma.promotion.findFirst.mockResolvedValueOnce(null);
      await expect(service.updatePromotion('99', 1, { name: 'X' })).rejects.toThrow(NotFoundException);

      // PERCENTAGE
      prisma.promotion.findFirst.mockResolvedValueOnce({ id: 1n, promotionType: 'PERCENTAGE', scope: 'ALL', distributorId: null });
      prisma.promotion.findUnique.mockResolvedValueOnce({ id: 1n, name: 'Updated %' });
      await service.updatePromotion('1', 1, {
        name: 'Updated %',
        description: 'Desc',
        startDate: '2026-05-01',
        endDate: '2026-05-30',
        status: true,
        scope: 'DISTRIBUTOR',
        targetDistributorId: '2',
        discountPercent: 15,
        minQuantity: 2,
        maxQuantityPerOrder: 10,
        productIds: ['1', '2'],
      });
      expect(prisma.promotionPercentageProduct.createMany).toHaveBeenCalled();

      // COMBO
      prisma.promotion.findFirst.mockResolvedValueOnce({ id: 2n, promotionType: 'COMBO', scope: 'ALL', distributorId: null });
      prisma.promotion.findUnique.mockResolvedValueOnce({ id: 2n, name: 'Updated Combo' });
      await service.updatePromotion('2', 1, {
        comboPrice: 80000,
        comboItems: [{ productId: 1, quantity: 2 }],
      });
      expect(prisma.promotionComboItem.createMany).toHaveBeenCalled();

      // BUY_N_GET_M
      prisma.promotion.findFirst.mockResolvedValueOnce({ id: 3n, promotionType: 'BUY_N_GET_M', scope: 'ALL', distributorId: null });
      prisma.promotion.findUnique.mockResolvedValueOnce({ id: 3n, name: 'Updated BNGM' });
      await service.updatePromotion('3', 1, {
        buyQuantity: 5,
        freeQuantity: 2,
        buyNGetMItems: [{ buyProductId: 1, freeProductId: 2 }],
      });
      expect(prisma.promotionBuyNGetMItem.createMany).toHaveBeenCalled();

      // INVOICE_DISCOUNT
      prisma.promotion.findFirst.mockResolvedValueOnce({ id: 4n, promotionType: 'INVOICE_DISCOUNT', scope: 'ALL', distributorId: null });
      prisma.promotion.findUnique.mockResolvedValueOnce({ id: 4n, name: 'Updated Inv' });
      await service.updatePromotion('4', 1, {
        minOrderAmount: 2000000,
        discountPercent: null,
        discountAmount: 100000,
      });
      expect(prisma.promotionInvoiceDiscount.update).toHaveBeenCalled();

      // DELETE
      prisma.promotion.findFirst.mockResolvedValueOnce(null);
      await expect(service.deletePromotion('99', 1)).rejects.toThrow(NotFoundException);

      prisma.promotion.findFirst.mockResolvedValueOnce({ id: 4n });
      const delRes = await service.deletePromotion('4', 1);
      expect(delRes.success).toBe(true);
    });
  });

  describe('evaluateOrderPromotions, evaluateCartPromotions & allocateDiscountsToOrderLines', () => {
    it('evaluates PERCENTAGE, COMBO, BUY_N_GET_M, INVOICE_DISCOUNT and upsell suggestions together', async () => {
      prisma.promotion.findMany
        .mockResolvedValueOnce([]) // checkAndExpirePromotions
        .mockResolvedValueOnce([
          // 1. PERCENTAGE eligible (p1 qty 5 >= 3) + upsell (p4 qty 1 < 5)
          {
            id: 10n,
            name: 'Giảm 10% SP1',
            promotionType: 'PERCENTAGE',
            percentageDiscount: {
              minQuantity: 3,
              maxQuantityPerOrder: 10,
              discountPercent: 10,
              products: [
                { productId: 1n, product: { name: 'SP 1' } },
                { productId: 4n, product: { name: 'SP 4' } },
              ],
            },
          },
          // 2. COMBO eligible (p2 + p3)
          {
            id: 20n,
            name: 'Combo SP2+SP3',
            promotionType: 'COMBO',
            combo: {
              comboPrice: 150000,
              items: [
                { productId: 2n, quantity: 1, product: { name: 'SP 2' } },
                { productId: 3n, quantity: 1, product: { name: 'SP 3' } },
              ],
            },
          },
          // 2b. COMBO upsell (missing p9)
          {
            id: 21n,
            name: 'Combo SP4+SP9',
            promotionType: 'COMBO',
            combo: {
              comboPrice: 80000,
              items: [
                { productId: 4n, quantity: 1, product: { name: 'SP 4' } },
                { productId: 9n, quantity: 2, product: { name: 'SP 9' } },
              ],
            },
          },
          // 3. BUY_N_GET_M eligible (p1 buy 2 get 1 free p5) + upsell (p4 buy 3 get 1)
          {
            id: 30n,
            name: 'Mua 2 tặng 1',
            promotionType: 'BUY_N_GET_M',
            buyNGetM: {
              buyQuantity: 2,
              freeQuantity: 1,
              items: [
                {
                  buyProductId: 1n,
                  freeProductId: 5n,
                  buyProduct: { name: 'SP 1' },
                  freeProduct: { id: 5n, sku: 'GIFT-5', name: 'Quà 5', unit: 'Gói' },
                },
              ],
            },
          },
          {
            id: 31n,
            name: 'Mua 3 tặng 1 SP4',
            promotionType: 'BUY_N_GET_M',
            buyNGetM: {
              buyQuantity: 3,
              freeQuantity: 1,
              items: [
                {
                  buyProductId: 4n,
                  freeProductId: 5n,
                  buyProduct: { name: 'SP 4' },
                  freeProduct: { id: 5n, sku: 'GIFT-5', name: 'Quà 5', unit: 'Gói' },
                },
              ],
            },
          },
          // 4. INVOICE_DISCOUNT tiers: 500k -> 5%, 500k -> 50k fixed, 2M -> 10% upcoming
          {
            id: 40n,
            name: 'CK 5% đơn 500k',
            promotionType: 'INVOICE_DISCOUNT',
            invoiceDiscount: { minOrderAmount: 500000, discountPercent: 5, discountAmount: null },
          },
          {
            id: 41n,
            name: 'CK 50k đơn 500k',
            promotionType: 'INVOICE_DISCOUNT',
            invoiceDiscount: { minOrderAmount: 500000, discountPercent: null, discountAmount: 50000 },
          },
          {
            id: 42n,
            name: 'CK 10% đơn 2M',
            promotionType: 'INVOICE_DISCOUNT',
            invoiceDiscount: { minOrderAmount: 2000000, discountPercent: 10, discountAmount: null },
          },
        ]);

      // Stock for gift product 5 = 10
      prisma.stockLot.findMany.mockResolvedValue([
        { productId: 5n, stockBalance: { quantityOnHand: 10, quantityReserved: 0 } },
      ]);

      const result = await service.evaluateCartPromotions(1, {
        items: [
          { productId: '1', name: 'SP 1', quantity: 5, unitPrice: 100000 }, // 500k -> -10% = 50k; buy 2 get 1 => 2 gifts
          { productId: '2', name: 'SP 2', quantity: 1, unitPrice: 100000 }, // combo 200k -> 150k (-50k)
          { productId: '3', name: 'SP 3', quantity: 1, unitPrice: 100000 },
          { productId: '4', name: 'SP 4', quantity: 1, unitPrice: 50000 }, // upsells
        ],
      });

      expect(result.subtotal).toBe(750000);
      expect(result.totalItemDiscountAmount).toBe(100000); // 50k (%) + 50k (combo)
      expect(result.freeItems).toHaveLength(1);
      expect(result.freeItems[0].quantity).toBe(2);
      // After item discounts: 650k -> 5% = 32,500 vs 50,000 fixed => picks 50,000 fixed!
      expect(result.invoiceDiscount.promotionId).toBe('41');
      expect(result.totalInvoiceDiscountAmount).toBe(50000);
      expect(result.finalAmount).toBe(600000);
      expect(result.upsellSuggestions.length).toBeGreaterThanOrEqual(4);

      // Verify line-level discount allocation preserves total discount exactly
      const allocated = service.allocateDiscountsToOrderLines(result, [
        { key: 'l1', productId: '1', quantity: 5, unitPrice: 100000 },
        { key: 'l2', productId: '2', quantity: 1, unitPrice: 100000 },
        { key: 'l3', productId: '3', quantity: 1, unitPrice: 100000 },
        { key: 'l4', productId: '4', quantity: 1, unitPrice: 50000 },
      ]);
      const sumAllocated = allocated.reduce((s, a) => s + a.discountAmount, 0);
      expect(sumAllocated).toBe(150000);
      expect(allocated[0].appliedPromotionId).toBe('10');
      expect(allocated[3].appliedPromotionId).toBe('41');
    });
  });
});
