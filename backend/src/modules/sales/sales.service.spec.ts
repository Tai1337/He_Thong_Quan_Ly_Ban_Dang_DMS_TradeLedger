import { Test, TestingModule } from '@nestjs/testing';
import { NotFoundException } from '@nestjs/common';
import { SalesService } from './sales.service';
import { SalesOrderService } from './sales-order.service';
import { SalesOrderRepository } from './sales-order.repository';
import { PrismaService } from '../../prisma/prisma.service';

describe('SalesService (facade)', () => {
  let salesService: SalesService;
  let businessService: Record<string, jest.Mock>;

  beforeEach(async () => {
    businessService = {
      getSalesOrdersWithKPIs: jest.fn().mockResolvedValue({ data: [], kpis: {} }),
      getOrderDetail: jest.fn(),
      createNewSalesOrder: jest.fn().mockResolvedValue({ id: '1' }),
      confirmOrder: jest.fn().mockResolvedValue({ status: 'ALLOCATED' }),
      bulkConfirmOrders: jest.fn().mockResolvedValue({ confirmed: 2 }),
      cancelOrder: jest.fn().mockResolvedValue({ status: 'CANCELLED' }),
      submitOrder: jest.fn().mockResolvedValue({ status: 'SUBMITTED' }),
      assignDeliveryTrip: jest.fn().mockResolvedValue({ tripId: '10' }),
      unassignDeliveryTrip: jest.fn().mockResolvedValue({ tripId: null }),
      confirmDelivery: jest.fn().mockResolvedValue({ status: 'DELIVERED' }),
      closeOrder: jest.fn().mockResolvedValue({ status: 'CLOSED' }),
      updateOrderItemQuantity: jest.fn().mockResolvedValue({ updated: true }),
      addOrderItem: jest.fn().mockResolvedValue({ added: true }),
      removeOrderItem: jest.fn().mockResolvedValue({ removed: true }),
      syncOrderItemsAndPromotions: jest.fn().mockResolvedValue({ synced: true }),
      getAvailableDeliveryTrips: jest.fn().mockResolvedValue([]),
      getSalesOrderMetadata: jest.fn().mockResolvedValue({}),
      getSalesAnalytics: jest.fn().mockResolvedValue({}),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        SalesService,
        { provide: SalesOrderService, useValue: businessService },
      ],
    }).compile();

    salesService = module.get<SalesService>(SalesService);
  });

  it('throws NotFoundException when getOrderDetail returns null', async () => {
    businessService.getOrderDetail.mockResolvedValueOnce(null);
    await expect(salesService.getOrderDetail('1', 1)).rejects.toThrow(NotFoundException);
  });

  it('delegates all order lifecycle operations to SalesOrderService', async () => {
    businessService.getOrderDetail.mockResolvedValueOnce({ id: '1' });
    expect(await salesService.getOrderDetail('1', 1)).toEqual({ id: '1' });

    await salesService.getSalesOrdersWithKPIs(1, { page: 1 });
    await salesService.createNewSalesOrder({}, 1, 2);
    await salesService.confirmOrder('1', 1, 2);
    await salesService.bulkConfirmOrders(['1', '2'], 1, 2);
    await salesService.cancelOrder('1', 1, 2, 'Hủy test');
    await salesService.submitOrder('1', 1, 2);
    await salesService.assignDeliveryTrip('1', 1, '10', 2);
    await salesService.unassignDeliveryTrip('1', 1, 2, 'Đổi chuyến');
    await salesService.confirmDelivery('1', 1, 2, true, 'OK');
    await salesService.closeOrder('1', 1, 2);
    await salesService.updateOrderItemQuantity('1', '5', 10, 1, 2, 'Sửa SL');
    await salesService.addOrderItem('1', 1, 2, {});
    await salesService.removeOrderItem('1', '5', 1, 2);
    await salesService.syncOrderItemsAndPromotions('1', 1, 2, {});
    await salesService.getAvailableDeliveryTrips(1, 2);
    await salesService.getSalesOrderMetadata(1);
    await salesService.getSalesAnalytics(1, {});

    expect(businessService.confirmOrder).toHaveBeenCalledWith('1', 1, 2);
    expect(businessService.cancelOrder).toHaveBeenCalledWith('1', 1, 2, 'Hủy test');
    expect(businessService.closeOrder).toHaveBeenCalledWith('1', 1, 2);
  });
});

describe('SalesOrderService (core calculations)', () => {
  let orderService: SalesOrderService;
  let prisma: any;
  let salesOrderRepo: {
    findSalesOrdersByDistributor: jest.Mock;
    getTotalAvailableStock: jest.Mock;
    findSalesOrderById: jest.Mock;
  };

  beforeEach(async () => {
    prisma = {
      salesOrder: {
        findMany: jest.fn().mockResolvedValue([]),
      },
    };
    salesOrderRepo = {
      findSalesOrdersByDistributor: jest.fn(),
      getTotalAvailableStock: jest.fn(),
      findSalesOrderById: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        SalesOrderService,
        { provide: PrismaService, useValue: prisma },
        { provide: SalesOrderRepository, useValue: salesOrderRepo },
      ],
    }).compile();

    orderService = module.get<SalesOrderService>(SalesOrderService);
  });

  it('detects stock shortage and computes payable KPIs correctly', async () => {
    salesOrderRepo.findSalesOrdersByDistributor.mockResolvedValue({
      total: 2,
      orders: [
        {
          id: 1n,
          orderCode: 'SO-001',
          retailerId: 10n,
          warehouseId: 2n,
          status: 'PENDING',
          orderType: 'IMMEDIATE',
          createdAt: new Date('2026-03-01T00:00:00Z'),
          retailer: { code: 'DL01', name: 'Đại lý 1', address: 'HCM', phone: '090' },
          warehouse: { name: 'Kho 1' },
          items: [
            { productId: 100n, quantity: 10, unitPrice: 50000, discountAmount: 50000, isPromotion: false },
            { productId: 100n, quantity: 2, unitPrice: 0, discountAmount: 0, isPromotion: true },
          ],
        },
        {
          id: 2n,
          orderCode: 'SO-002',
          retailerId: 11n,
          warehouseId: 2n,
          status: 'ALLOCATED',
          orderType: 'IMMEDIATE',
          createdAt: new Date('2026-03-01T00:00:00Z'),
          items: [
            {
              productId: 101n,
              quantity: 5,
              unitPrice: 20000,
              discountAmount: 0,
              isPromotion: false,
              allocations: [{ quantity: 5 }],
            },
          ],
        },
      ],
    });
    // Available stock for product 100 is 8 < required 12 (10 + 2 promo) => shortage
    salesOrderRepo.getTotalAvailableStock.mockResolvedValue(8);

    const res = await orderService.getSalesOrdersWithKPIs(1, { page: 1, limit: 10 });

    expect(res.data[0].isShortage).toBe(true);
    expect(res.data[0].stockStatus).toBe('Thiếu tồn');
    expect(res.data[0].totalAmount).toBe(450000);
    expect(res.data[0].freeGiftsCount).toBe(2);
    expect(res.data[1].isShortage).toBe(false);
    expect(res.kpis.totalAmount).toBe(550000);
    expect(res.kpis.totalDiscount).toBe(50000);
  });

  it('throws when order detail is not found', async () => {
    salesOrderRepo.findSalesOrderById.mockResolvedValueOnce(null);
    await expect(orderService.getOrderDetail(999, 1)).rejects.toThrow('Không tìm thấy đơn hàng');
  });
});
