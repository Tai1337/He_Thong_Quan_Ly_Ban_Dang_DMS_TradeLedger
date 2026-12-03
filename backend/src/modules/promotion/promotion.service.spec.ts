import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { PromotionService } from './promotion.service';
import { PrismaService } from '../../prisma/prisma.service';

describe('PromotionService', () => {
  let service: PromotionService;
  let prisma: any;

  beforeEach(async () => {
    prisma = {
      promotion: {
        updateMany: jest.fn().mockResolvedValue({ count: 0 }),
        findMany: jest.fn().mockResolvedValue([]),
        findFirst: jest.fn(),
        update: jest.fn().mockResolvedValue({}),
        create: jest.fn(),
      },
      stockLot: {
        findMany: jest.fn().mockResolvedValue([]),
      },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PromotionService,
        { provide: PrismaService, useValue: prisma },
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
  });

  describe('getPromotions & getPromotionById', () => {
    it('lists promotions with search, status, and type filters and serializes BigInt', async () => {
      prisma.promotion.findMany
        .mockResolvedValueOnce([]) // inside checkAndExpirePromotions
        .mockResolvedValueOnce([
          {
            id: 12n,
            name: 'Giảm 10%',
            promotionType: 'PERCENTAGE',
            status: true,
          },
        ]);

      const result = await service.getPromotions(1, {
        status: 'true',
        search: 'Giảm',
        promotionType: 'PERCENTAGE',
      });

      expect(result).toEqual([
        { id: '12', name: 'Giảm 10%', promotionType: 'PERCENTAGE', status: true },
      ]);
    });

    it('throws NotFoundException when promotion does not exist', async () => {
      prisma.promotion.findFirst.mockResolvedValueOnce(null);
      await expect(service.getPromotionById('999', 1)).rejects.toThrow(NotFoundException);
    });
  });

  describe('createPromotion validation', () => {
    it('rejects missing name, invalid date range, and invalid type', async () => {
      await expect(
        service.createPromotion(1, { name: '  ', startDate: '2026-01-01', endDate: '2026-01-10' }),
      ).rejects.toThrow(BadRequestException);

      await expect(
        service.createPromotion(1, {
          name: 'KM sai ngày',
          startDate: '2026-05-10',
          endDate: '2026-05-01',
        }),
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

    it('rejects PERCENTAGE promotion with invalid percent or empty products', async () => {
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
    });

    it('rejects COMBO promotion with fewer than 2 items or non-positive price', async () => {
      await expect(
        service.createPromotion(1, {
          name: 'KM Combo',
          promotionType: 'COMBO',
          startDate: '2026-05-01',
          endDate: '2026-05-10',
          comboPrice: 0,
          comboItems: [{ productId: 1 }, { productId: 2 }],
        }),
      ).rejects.toThrow(BadRequestException);

      await expect(
        service.createPromotion(1, {
          name: 'KM Combo',
          promotionType: 'COMBO',
          startDate: '2026-05-01',
          endDate: '2026-05-10',
          comboPrice: 99000,
          comboItems: [{ productId: 1 }],
        }),
      ).rejects.toThrow(BadRequestException);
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
});
