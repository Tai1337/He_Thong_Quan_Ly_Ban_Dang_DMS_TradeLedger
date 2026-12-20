import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { PurchaseService } from './purchase.service';
import { PurchaseOrderService } from './purchase-order.service';
import { PurchaseReceivingService } from './purchase-receiving.service';
import { PurchaseReceivingRepository } from './purchase-receiving.repository';
import { PrismaService } from '../../prisma/prisma.service';
import * as receivingHelper from './purchase-receiving.helper';

describe('PurchaseService (facade)', () => {
  let service: PurchaseService;
  let poService: Record<string, jest.Mock>;
  let receivingService: Record<string, jest.Mock>;

  beforeEach(async () => {
    poService = {
      getPurchaseOrders: jest.fn().mockResolvedValue({ data: [] }),
      getPurchaseOrderById: jest.fn(),
      createPurchaseOrder: jest.fn().mockResolvedValue({ id: '1' }),
      updatePurchaseOrder: jest.fn().mockResolvedValue({ id: '1' }),
      sendPurchaseOrderToSupplier: jest.fn().mockResolvedValue({ status: 'WAITING_APPROVAL' }),
      approvePurchaseOrder: jest.fn().mockResolvedValue({ status: 'APPROVED' }),
      rejectPurchaseOrder: jest.fn().mockResolvedValue({ status: 'REJECTED' }),
      cancelPurchaseOrder: jest.fn().mockResolvedValue({ status: 'CANCELLED' }),
      receiveGoods: jest.fn().mockResolvedValue({ success: true }),
      closePartialPurchaseOrder: jest.fn().mockResolvedValue({ status: 'CLOSED' }),
      getPurchaseOrderDiscrepancies: jest.fn().mockResolvedValue([]),
      getReplenishmentSuggestions: jest.fn().mockResolvedValue([]),
      exportPurchaseOrdersExcel: jest.fn().mockResolvedValue(Buffer.from('xlsx')),
    };
    receivingService = {
      getInboundDeliveryTrips: jest.fn().mockResolvedValue({ data: [] }),
      getInboundTripDetail: jest.fn(),
      receiveTripGoods: jest.fn().mockResolvedValue({ success: true }),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PurchaseService,
        { provide: PurchaseOrderService, useValue: poService },
        { provide: PurchaseReceivingService, useValue: receivingService },
      ],
    }).compile();

    service = module.get<PurchaseService>(PurchaseService);
  });

  it('throws NotFoundException when PO or inbound trip is missing', async () => {
    poService.getPurchaseOrderById.mockResolvedValueOnce(null);
    await expect(service.getPurchaseOrderById('99', 1)).rejects.toThrow(NotFoundException);

    receivingService.getInboundTripDetail.mockResolvedValueOnce(null);
    await expect(service.getInboundTripDetail('99', 1)).rejects.toThrow(NotFoundException);
  });

  it('delegates all PO and receiving methods cleanly', async () => {
    poService.getPurchaseOrderById.mockResolvedValueOnce({ id: '1' });
    receivingService.getInboundTripDetail.mockResolvedValueOnce({ id: '2' });

    expect(await service.getPurchaseOrderById('1', 1)).toEqual({ id: '1' });
    expect(await service.getInboundTripDetail('2', 1)).toEqual({ id: '2' });

    await service.getPurchaseOrders(1, {});
    await service.createPurchaseOrder({});
    await service.updatePurchaseOrder('1', {});
    await service.sendPurchaseOrder('1', {});
    await service.approvePurchaseOrder('1', {});
    await service.rejectPurchaseOrder('1', {});
    await service.cancelPurchaseOrder('1', {});
    await service.receiveGoods('1', {});
    await service.closePartialPurchaseOrder('1', {});
    await service.getDiscrepancies(1, {});
    await service.getReplenishmentSuggestions(1, 2);
    await service.exportExcel(1, {});
    await service.getInboundDeliveryTrips(1, {});
    await service.receiveTripGoods({});

    expect(poService.approvePurchaseOrder).toHaveBeenCalledWith('1', {});
    expect(receivingService.receiveTripGoods).toHaveBeenCalledWith({});
  });
});

describe('PurchaseReceivingService', () => {
  let service: PurchaseReceivingService;
  let prisma: any;
  let repo: any;

  beforeEach(async () => {
    prisma = {
      $transaction: jest.fn(async (cb: any) => cb(prisma)),
    };
    repo = {
      findInboundDeliveryTrips: jest.fn(),
      findInboundTripById: jest.fn(),
      findInboundTripForReceiving: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PurchaseReceivingService,
        { provide: PrismaService, useValue: prisma },
        { provide: PurchaseReceivingRepository, useValue: repo },
      ],
    }).compile();

    service = module.get<PurchaseReceivingService>(PurchaseReceivingService);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('formats inbound trips with due flag and receiving metrics', async () => {
    repo.findInboundDeliveryTrips.mockResolvedValue({
      total: 1,
      page: 1,
      limit: 10,
      summary: { totalTrips: 3, dueCount: 1, completedCount: 1 },
      trips: [
        {
          id: 5n,
          tripCode: 'INB-001',
          tripType: 'INBOUND',
          status: 'IN_TRANSIT',
          expectedDeliveryDate: new Date('2025-01-01'),
          createdAt: new Date('2025-01-01'),
          supplier: { id: 1n, code: 'NCC1', name: 'Masan', phone: '090' },
          warehouse: { id: 2n, code: 'K1', name: 'Kho 1' },
          driver: { id: 3n, fullName: 'Tài xế A' },
          purchaseOrders: [
            {
              id: 10n,
              poCode: 'PO-001',
              status: 'SENT',
              items: [{ quantity: 100, quantityReceived: 40 }],
            },
          ],
        },
      ],
    });

    const res = await service.getInboundDeliveryTrips(1, {});
    expect(res.data[0].isDueForReceiving).toBe(true);
    expect(res.summary).toEqual({ totalTrips: 3, dueCount: 1, completedCount: 1 });
    expect(res.data[0].metrics).toEqual({
      totalItemsCount: 1,
      totalOrderedQty: 100,
      totalReceivedQty: 40,
      remainingQty: 60,
      receivingPercentage: 40,
    });
  });

  it('gets inbound trip detail or returns null', async () => {
    repo.findInboundTripById.mockResolvedValueOnce(null);
    expect(await service.getInboundTripDetail(99, 1)).toBeNull();

    repo.findInboundTripById.mockResolvedValueOnce({
      id: 5n,
      tripCode: 'INB-001',
      tripType: 'INBOUND',
      status: 'IN_TRANSIT',
      expectedDeliveryDate: new Date('2026-04-01'),
      supplier: { id: 1n, name: 'Masan', code: 'NCC1' },
      warehouse: { id: 2n, name: 'Kho 1' },
      purchaseOrders: [
        {
          id: 10n,
          poCode: 'PO-001',
          items: [
            {
              id: 100n,
              productId: 20n,
              quantity: 50,
              quantityReceived: 10,
              unitPrice: 12000,
              product: { name: 'Mì', sku: 'MI01', unit: 'Thùng' },
            },
          ],
        },
      ],
    });

    const detail = await service.getInboundTripDetail(5, 1);
    expect(detail?.items[0].quantityRemaining).toBe(40);
  });

  it('validates trip status and executes receiving transaction', async () => {
    repo.findInboundTripForReceiving.mockResolvedValueOnce(null);
    await expect(service.receiveTripGoods({ tripId: 99 } as any)).rejects.toThrow(NotFoundException);

    repo.findInboundTripForReceiving.mockResolvedValueOnce({ id: 5n, status: 'CANCELLED' });
    await expect(service.receiveTripGoods({ tripId: 5 } as any)).rejects.toThrow(BadRequestException);

    repo.findInboundTripForReceiving.mockResolvedValueOnce({ id: 5n, status: 'COMPLETED' });
    await expect(service.receiveTripGoods({ tripId: 5 } as any)).rejects.toThrow(BadRequestException);

    repo.findInboundTripForReceiving.mockResolvedValueOnce({
      id: 5n,
      status: 'IN_TRANSIT',
      purchaseOrders: [{ id: 1n, status: 'DRAFT', items: [{ id: 10n }] }],
    });
    await expect(service.receiveTripGoods({ tripId: 5 } as any)).rejects.toThrow(BadRequestException);

    repo.findInboundTripForReceiving.mockResolvedValueOnce({
      id: 5n,
      tripCode: 'INB-001',
      status: 'IN_TRANSIT',
      warehouseId: 2n,
      purchaseOrders: [
        { id: 10n, status: 'APPROVED', items: [{ id: 100n, productId: 20n, quantity: 10, quantityReceived: 0 }] },
      ],
    });
    jest.spyOn(receivingHelper, 'normalizeAndValidateReceiveLines').mockReturnValue([{ poItemId: '100', quantity: 10 }] as any);
    jest.spyOn(receivingHelper, 'executeReceiveLinesInTx').mockResolvedValue({
      syncedTripStatus: 'COMPLETED',
      processedItems: [{ poItemId: '100' }],
    } as any);

    const res = await service.receiveTripGoods({
      tripId: 5,
      distributorId: 1,
      receivedItems: [{ poItemId: '100', quantityReceived: 10 }],
      userId: 1,
    } as any);
    expect(res.success).toBe(true);
    expect(res.updatedTripStatus).toBe('COMPLETED');
    expect(res.processedItemsCount).toBe(1);
  });

  it('rejects negative received quantity in normalizeAndValidateReceiveLines', () => {
    const map = new Map<string, any>([
      ['100', { id: 100n, productId: 20n, product: { sku: 'SKU1', name: 'SP 1' } }],
    ]);
    expect(() =>
      receivingHelper.normalizeAndValidateReceiveLines(
        [
          { poItemId: '100', quantityReceivedNow: -5, lotNumber: 'L1' },
          { poItemId: '100', quantityReceivedNow: 10, lotNumber: 'L2' },
        ],
        map,
      ),
    ).toThrow(BadRequestException);
  });
});
