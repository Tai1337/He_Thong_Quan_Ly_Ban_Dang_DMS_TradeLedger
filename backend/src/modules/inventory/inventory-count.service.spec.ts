import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { CountType, DocStatus } from '@prisma/client';
import * as ExcelJS from 'exceljs';
import { InventoryCountService } from './inventory-count.service';
import { InventoryCountRepository } from './inventory-count.repository';
import { NotificationService } from '../notification/notification.service';

describe('InventoryCountService', () => {
  let service: InventoryCountService;
  let countRepo: any;
  let notificationService: { notifyRoleUsers: jest.Mock };

  beforeEach(async () => {
    countRepo = {
      findCountsByDistributor: jest.fn(),
      findCountById: jest.fn(),
      getWarehouseSkus: jest.fn(),
      generateCountCode: jest.fn().mockResolvedValue('KK-2026-001'),
      getWarehouseStockLots: jest.fn(),
      createCount: jest.fn(),
      updateCountItems: jest.fn(),
      updateStatus: jest.fn(),
      approveAndReconcileCount: jest.fn(),
    };
    notificationService = {
      notifyRoleUsers: jest.fn().mockResolvedValue([]),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        InventoryCountService,
        { provide: InventoryCountRepository, useValue: countRepo },
        { provide: NotificationService, useValue: notificationService },
      ],
    }).compile();

    service = module.get<InventoryCountService>(InventoryCountService);
  });

  it('lists counts, gets count detail, and fetches warehouse SKUs', async () => {
    countRepo.findCountsByDistributor.mockResolvedValue({ data: [], total: 0 });
    expect(await service.getCounts(1, {} as any)).toEqual({ data: [], total: 0 });

    countRepo.findCountById.mockResolvedValueOnce(null);
    await expect(service.getCountById(99, 1)).rejects.toThrow(NotFoundException);

    countRepo.findCountById.mockResolvedValueOnce({ id: 1n, countCode: 'KK-001' });
    expect(await service.getCountById(1, 1)).toMatchObject({ countCode: 'KK-001' });

    await expect(service.getWarehouseSkus(1, '' as any)).rejects.toThrow(BadRequestException);
    countRepo.getWarehouseSkus.mockResolvedValueOnce([{ id: 1n, sku: 'SKU-1' }]);
    expect(await service.getWarehouseSkus(1, 2)).toHaveLength(1);
  });

  it('validates and creates MONTHLY and BY_SKU counts with notifications', async () => {
    await expect(service.createCount(1, {} as any)).rejects.toThrow(BadRequestException);

    await expect(
      service.createCount(1, { warehouseId: 2, countType: 'BY_SKU', skuIds: [] } as any),
    ).rejects.toThrow(BadRequestException);

    countRepo.getWarehouseStockLots.mockResolvedValueOnce([]);
    await expect(service.createCount(1, { warehouseId: 2 } as any)).rejects.toThrow(BadRequestException);

    countRepo.getWarehouseStockLots.mockResolvedValueOnce([
      { id: 10n, stockBalance: { quantityOnHand: 20 } },
      { id: 11n, stockBalance: null },
    ]);
    countRepo.createCount.mockResolvedValueOnce({ id: 50n, countCode: 'KK-2026-001' });

    const created = await service.createCount(1, {
      warehouseId: 2,
      countType: 'BY_SKU',
      skuIds: [1],
      createdById: 9,
      notes: 'Kiểm kê đột xuất',
      items: [{ lotId: 10, actualQuantity: 18, reason: 'Vỡ 2' }],
    } as any);

    expect(created.countCode).toBe('KK-2026-001');
    expect(countRepo.createCount).toHaveBeenCalledWith(
      expect.objectContaining({
        countType: CountType.BY_SKU,
        items: [
          { lotId: 10n, systemQuantity: 20, actualQuantity: 18, variance: -2, reason: 'Vỡ 2' },
          { lotId: 11n, systemQuantity: 0, actualQuantity: null, variance: null, reason: null },
        ],
      }),
    );
    expect(notificationService.notifyRoleUsers).toHaveBeenCalledTimes(1);
  });

  it('updates count items and validates submitCount workflow rules', async () => {
    countRepo.updateCountItems.mockResolvedValue({ updated: true });
    await service.updateCountItems(1, 1, { items: [], notes: 'ok' } as any);
    expect(countRepo.updateCountItems).toHaveBeenCalled();

    countRepo.findCountById.mockResolvedValueOnce(null);
    await expect(service.submitCount(1, 1)).rejects.toThrow(NotFoundException);

    countRepo.findCountById.mockResolvedValueOnce({ id: 1n, status: DocStatus.COMPLETED, items: [] });
    await expect(service.submitCount(1, 1)).rejects.toThrow(BadRequestException);

    // Uncounted item
    countRepo.findCountById.mockResolvedValueOnce({
      id: 1n,
      status: DocStatus.DRAFT,
      items: [{ actualQuantity: null, variance: null }],
    });
    await expect(service.submitCount(1, 1)).rejects.toThrow(BadRequestException);

    // Variance without reason
    countRepo.findCountById.mockResolvedValueOnce({
      id: 1n,
      status: DocStatus.REJECTED,
      items: [{ actualQuantity: 8, variance: -2, reason: '   ' }],
    });
    await expect(service.submitCount(1, 1)).rejects.toThrow(BadRequestException);

    // Valid submit
    countRepo.findCountById.mockResolvedValueOnce({
      id: 1n,
      countCode: 'KK-001',
      status: DocStatus.DRAFT,
      items: [{ actualQuantity: 8, variance: -2, reason: 'Hao hụt' }],
    });
    countRepo.updateStatus.mockResolvedValueOnce({ id: 1n, status: DocStatus.WAITING_APPROVAL });

    const res = await service.submitCount(1, 1, 5);
    expect(res.status).toBe(DocStatus.WAITING_APPROVAL);
    expect(notificationService.notifyRoleUsers).toHaveBeenCalled();
  });

  it('handles approveCount, rejectCount, cancelCount, and exportCountExcel', async () => {
    countRepo.approveAndReconcileCount.mockResolvedValueOnce({
      count: { id: 1n, countCode: 'KK-001' },
    });
    const approved = await service.approveCount(1, 1, 9);
    expect(approved.count.countCode).toBe('KK-001');

    await expect(service.rejectCount(1, 1, '   ')).rejects.toThrow(BadRequestException);

    countRepo.findCountById.mockResolvedValueOnce(null);
    await expect(service.rejectCount(99, 1, 'Lý do')).rejects.toThrow(NotFoundException);

    countRepo.findCountById.mockResolvedValueOnce({ id: 1n, status: DocStatus.COMPLETED });
    await expect(service.rejectCount(1, 1, 'Lý do')).rejects.toThrow(BadRequestException);

    countRepo.findCountById.mockResolvedValueOnce({
      id: 1n,
      distributorId: 1n,
      status: DocStatus.WAITING_APPROVAL,
    });
    countRepo.updateStatus.mockResolvedValueOnce({ id: 1n, countCode: 'KK-001', status: DocStatus.REJECTED });
    await service.rejectCount(1, 1, 'Sai số liệu', 9);

    countRepo.findCountById.mockResolvedValueOnce(null);
    await expect(service.cancelCount(99, 1)).rejects.toThrow(NotFoundException);

    countRepo.findCountById.mockResolvedValueOnce({ id: 1n, status: DocStatus.COMPLETED });
    await expect(service.cancelCount(1, 1)).rejects.toThrow(BadRequestException);

    countRepo.findCountById.mockResolvedValueOnce({ id: 1n, status: DocStatus.DRAFT });
    countRepo.updateStatus.mockResolvedValueOnce({ id: 1n, status: DocStatus.CANCELLED });
    await service.cancelCount(1, 1);

    // Export Excel
    countRepo.findCountById.mockResolvedValueOnce(null);
    await expect(service.exportCountExcel(99, 1)).rejects.toThrow(NotFoundException);

    countRepo.findCountById.mockResolvedValueOnce({
      id: 1n,
      countCode: 'KK-001',
      status: DocStatus.COMPLETED,
      countType: CountType.MONTHLY,
      createdAt: new Date('2026-03-01'),
      warehouse: { name: 'Kho 1', code: 'K1' },
      createdBy: { fullName: 'Thủ kho' },
      items: [
        {
          systemQuantity: 10,
          actualQuantity: 8,
          variance: -2,
          reason: 'Thiếu 2',
          stockLot: { lotNumber: 'L1', expiryDate: new Date('2027-01-01'), product: { sku: 'S1', name: 'SP 1' } },
        },
        {
          systemQuantity: 10,
          actualQuantity: 12,
          variance: 2,
          reason: 'Thừa 2',
          stockLot: { lotNumber: 'L2', expiryDate: null, product: { sku: 'S2', name: 'SP 2' } },
        },
      ],
    });
    const buffer = await service.exportCountExcel(1, 1);
    expect(Buffer.isBuffer(buffer)).toBe(true);
    expect(buffer.byteLength).toBeGreaterThan(1000);
  });

  it('masks systemQuantity/variance for WAREHOUSE_KEEPER on unfinished blind count Excel export and validates createCount inputs', async () => {
    await expect(
      service.createCount(1, { warehouseId: 'abc', countType: 'MONTHLY' } as any),
    ).rejects.toThrow(BadRequestException);

    await expect(
      service.createCount(1, { warehouseId: 1, countType: 'INVALID' } as any),
    ).rejects.toThrow(BadRequestException);

    await expect(
      service.createCount(1, {
        warehouseId: 1,
        countType: 'MONTHLY',
        items: [{ lotId: 10, actualQuantity: -5 }],
      } as any),
    ).rejects.toThrow(BadRequestException);

    countRepo.findCountById.mockResolvedValueOnce({
      id: 2n,
      countCode: 'KK-BLIND-001',
      status: DocStatus.DRAFT,
      countType: CountType.CYCLE,
      isBlindCount: true,
      createdAt: new Date('2026-03-01'),
      warehouse: { name: 'Kho 1', code: 'K1' },
      createdBy: { fullName: 'Kế toán' },
      items: [
        {
          systemQuantity: 99,
          actualQuantity: 50,
          variance: -49,
          reason: 'Kiểm mù',
          stockLot: { lotNumber: 'L1', expiryDate: null, product: { sku: 'S1', name: 'SP 1' } },
        },
      ],
    });

    const maskedBuffer = await service.exportCountExcel(2, 1, { roleCode: 'WAREHOUSE_KEEPER' });
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(maskedBuffer as any);
    const sheet = wb.getWorksheet('Biên Bản Kiểm Kê')!;
    expect(sheet.getCell('A5').value).toBe('Hình thức: Luân phiên theo Khu');
    expect(sheet.getRow(8).getCell(6).value).toBe('---');
    expect(sheet.getRow(8).getCell(7).value).toBe(50);
    expect(sheet.getRow(8).getCell(8).value).toBe('---');
  });
});
