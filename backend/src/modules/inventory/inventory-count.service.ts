import { Injectable, BadRequestException, NotFoundException, Optional } from '@nestjs/common';
import { InventoryCountRepository } from './inventory-count.repository';
import { CreateInventoryCountDto } from './dto/create-inventory-count.dto';
import { UpdateCountItemsDto } from './dto/update-count-items.dto';
import { QueryCountDto } from './dto/query-count.dto';
import { CountType, DocStatus, NotificationType } from '@prisma/client';
import { NotificationService } from '../notification/notification.service';
import * as ExcelJS from 'exceljs';

const COUNT_TYPE_LABELS: Record<string, string> = {
  [CountType.MONTHLY]: 'Định kỳ tháng',
  [CountType.BY_SKU]: 'Đột xuất theo SKU',
  [CountType.CYCLE]: 'Luân phiên theo Khu',
};

@Injectable()
export class InventoryCountService {
  constructor(
    private readonly countRepo: InventoryCountRepository,
    @Optional() private readonly notificationService?: NotificationService,
  ) { }

  private parsePositiveBigInt(raw: string | number | bigint, fieldName: string): bigint {
    if (typeof raw === 'bigint') {
      if (raw <= 0n) throw new BadRequestException(`${fieldName} không hợp lệ`);
      return raw;
    }
    const str = String(raw ?? '').trim();
    if (!/^\d+$/.test(str) || BigInt(str) <= 0n) {
      throw new BadRequestException(`${fieldName} không hợp lệ`);
    }
    return BigInt(str);
  }

  private parsePositiveBigInt(raw: string | number | bigint, fieldName: string): bigint {
    if (typeof raw === 'bigint') {
      if (raw <= 0n) throw new BadRequestException(`${fieldName} không hợp lệ`);
      return raw;
    }
    const str = String(raw ?? '').trim();
    if (!/^\d+$/.test(str) || BigInt(str) <= 0n) {
      throw new BadRequestException(`${fieldName} không hợp lệ`);
    }
    return BigInt(str);
  }

  /**
   * Danh sách phiếu kiểm kê
   */
  async getCounts(distributorId: string | number, query: QueryCountDto) {
    return this.countRepo.findCountsByDistributor(distributorId, query);
  }

  /**
   * Chi tiết phiếu kiểm kê
   */
  async getCountById(id: string | number, distributorId: string | number, user?: any) {
    const count = await this.countRepo.findCountById(id, distributorId);
    if (!count) {
      throw new NotFoundException('Không tìm thấy phiếu kiểm kê');
    }

    // Kiểm kê mù (Blind Count): Ẩn tồn sổ sách & chênh lệch với Thủ kho khi đang đếm (DRAFT/REJECTED)
    const isWarehouseKeeper = user?.roleCode === 'WAREHOUSE_KEEPER';
    const shouldMaskBlind =
      Boolean((count as any).isBlindCount) &&
      isWarehouseKeeper &&
      (count.status === DocStatus.DRAFT || count.status === DocStatus.REJECTED);

    if (shouldMaskBlind) {
      return {
        ...count,
        blindMasked: true,
        items: (count.items || []).map((item: any) => ({
          ...item,
          systemQuantity: null,
          variance: null,
        })),
      };
    }

    return {
      ...count,
      blindMasked: false,
    };
  }

  /**
   * Danh sách SKU trong kho để chọn kiểm kê
   */
  async getWarehouseSkus(distributorId: string | number, warehouseId: string | number) {
    if (!warehouseId) {
      throw new BadRequestException('Vui lòng chọn kho hàng');
    }
    return this.countRepo.getWarehouseSkus(distributorId, warehouseId);
  }

  /**
   * Tạo mới phiếu kiểm kê
   */
  async createCount(distributorId: string | number, dto: CreateInventoryCountDto) {
    if (!dto.warehouseId) {
      throw new BadRequestException('Vui lòng chọn kho hàng cần kiểm kê');
    }

    const validDistributorId = this.parsePositiveBigInt(distributorId, 'distributorId');
    const validWarehouseId = this.parsePositiveBigInt(dto.warehouseId, 'warehouseId');

    if (dto.countType !== undefined && !['MONTHLY', 'BY_SKU', 'CYCLE'].includes(dto.countType)) {
      throw new BadRequestException('Hình thức kiểm kê không hợp lệ');
    }

    for (const item of dto.items || []) {
      if (item.actualQuantity !== undefined && item.actualQuantity !== null) {
        const qty = Number(item.actualQuantity);
        if (!Number.isFinite(qty) || qty < 0) {
          throw new BadRequestException('Số lượng thực tế không được nhỏ hơn 0');
        }
      }
    }

    const countType =
      dto.countType === 'BY_SKU'
        ? CountType.BY_SKU
        : dto.countType === 'CYCLE'
          ? CountType.CYCLE
          : CountType.MONTHLY;

    if (countType === CountType.BY_SKU && (!dto.skuIds || dto.skuIds.length === 0)) {
      throw new BadRequestException('Vui lòng chọn ít nhất 1 sản phẩm (SKU) để kiểm kê');
    }

    if (dto.skuIds && dto.skuIds.length > 0) {
      dto.skuIds.forEach((skuId) => this.parsePositiveBigInt(skuId, 'skuId'));
    }

    const countCode = await this.countRepo.generateCountCode();

    // Nếu kiểm kê đột xuất theo SKU truyền skuIds; nếu CYCLE truyền cycleZone lọc theo khu vực kệ
    const skuFilter = countType === CountType.BY_SKU ? dto.skuIds : undefined;
    const cycleZoneFilter = countType === CountType.CYCLE ? dto.cycleZone : undefined;
    const stockLots = await this.countRepo.getWarehouseStockLots(
      distributorId,
      dto.warehouseId,
      skuFilter,
      cycleZoneFilter,
    );

    if (stockLots.length === 0) {
      throw new BadRequestException('Kho hàng đã chọn không có mặt hàng hoặc lô hàng nào phù hợp để kiểm kê');
    }

    const itemMap = new Map((dto.items || []).map((i) => [i.lotId.toString(), i]));

    const itemsToCreate = stockLots.map((lot) => {
      const sysQty = lot.stockBalance ? Number(lot.stockBalance.quantityOnHand) : 0;
      const itemDto = itemMap.get(lot.id.toString());
      const actQty = itemDto && itemDto.actualQuantity !== undefined && itemDto.actualQuantity !== null
        ? Number(itemDto.actualQuantity)
        : null;
      const variance = actQty !== null ? actQty - sysQty : null;

      return {
        lotId: lot.id,
        systemQuantity: sysQty,
        actualQuantity: actQty,
        variance,
        reason: itemDto?.reason || null,
      };
    });

    const created = await this.countRepo.createCount({
      countCode,
      distributorId: validDistributorId,
      warehouseId: validWarehouseId,
      countType,
      isBlindCount: Boolean(dto.isBlindCount),
      cycleZone: dto.cycleZone || null,
      notes: dto.notes,
      createdById: dto.createdById ? this.parsePositiveBigInt(dto.createdById, 'createdById') : undefined,
      items: itemsToCreate,
    });

    const targetDistId = created?.distributorId ?? validDistributorId;
    if (this.notificationService) {
      await this.notificationService.notifyRoleUsers(targetDistId, ['WAREHOUSE_KEEPER'], {
        type: NotificationType.STOCKTAKE_ASSIGNED,
        title: 'Yêu cầu kiểm kê mới',
        body: `Phiếu kiểm kê ${created.countCode} đã được tạo và giao cho bộ phận kho.`,
        senderId: dto.createdById || null,
        referenceId: created.id,
        refType: 'INVENTORY_COUNT',
        navigateTo: `/warehouse/stocktake/${created.id}`,
      });
    }

    return created;
  }

  /**
   * Cập nhật số lượng đếm thực tế và lý do giải trình
   */
  async updateCountItems(id: string | number, distributorId: string | number, dto: UpdateCountItemsDto) {
    return this.countRepo.updateCountItems(id, distributorId, dto.items, dto.notes);
  }

  /**
   * Gửi duyệt phiếu kiểm kê
   */
  async submitCount(id: string | number, distributorId: string | number, userId?: string | number) {
    const count = await this.countRepo.findCountById(id, distributorId);
    if (!count) {
      throw new NotFoundException('Không tìm thấy phiếu kiểm kê');
    }

    if (count.status !== DocStatus.DRAFT && count.status !== DocStatus.REJECTED) {
      throw new BadRequestException('Chỉ phiếu ở trạng thái Nháp hoặc Bị từ chối mới có thể gửi duyệt');
    }

    // Kiểm tra xem đã nhập số lượng thực tế cho tất cả các dòng chưa
    const uncounted = count.items.filter((item) => item.actualQuantity === null || item.actualQuantity === undefined);
    if (uncounted.length > 0) {
      throw new BadRequestException(
        `Còn ${uncounted.length} mặt hàng chưa được nhập số lượng thực tế. Vui lòng hoàn thành kiểm đếm trước khi gửi duyệt.`,
      );
    }

    // Kiểm tra xem các mặt hàng chênh lệch đã có lý do giải trình chưa
    const missingReasons = count.items.filter((item) => {
      const varNum = Number(item.variance || 0);
      return varNum !== 0 && (!item.reason || item.reason.trim() === '');
    });

    if (missingReasons.length > 0) {
      throw new BadRequestException(
        `Có ${missingReasons.length} dòng sản phẩm chênh lệch chưa được nhập lý do giải trình. Vui lòng hoàn tất Bước 2 (Nhập lý do chênh lệch).`,
      );
    }

    const updated = await this.countRepo.updateStatus(id, distributorId, DocStatus.WAITING_APPROVAL);

    const targetDistId = count.distributorId ?? distributorId;
    if (this.notificationService) {
      await this.notificationService.notifyRoleUsers(targetDistId, ['ADMIN'], {
        type: NotificationType.STOCKTAKE_SUBMITTED,
        title: 'Phiếu kiểm kê chờ phê duyệt',
        body: `Thủ kho đã hoàn thành và gửi duyệt phiếu kiểm kê ${count.countCode}.`,
        senderId: userId || null,
        referenceId: count.id,
        refType: 'INVENTORY_COUNT',
        navigateTo: `/inventory/counts/${count.id}`,
      });
    }

    return updated;
  }

  /**
   * Phê duyệt & Cân kho tự động
   */
  async approveCount(id: string | number, distributorId: string | number, userId?: string | number) {
    const result = await this.countRepo.approveAndReconcileCount(id, distributorId, userId);

    const targetDistId = result?.count?.distributorId ?? distributorId;
    if (this.notificationService && result?.count) {
      await this.notificationService.notifyRoleUsers(targetDistId, ['WAREHOUSE_KEEPER'], {
        type: NotificationType.STOCKTAKE_APPROVED,
        title: 'Phiếu kiểm kê đã được duyệt',
        body: `Phiếu kiểm kê ${result.count.countCode} đã được Admin phê duyệt và cân kho.`,
        senderId: userId || null,
        referenceId: result.count.id,
        refType: 'INVENTORY_COUNT',
        navigateTo: `/warehouse/stocktake/${result.count.id}`,
      });
    }

    return result;
  }

  /**
   * Từ chối duyệt
   */
  async rejectCount(id: string | number, distributorId: string | number, reason: string, userId?: string | number) {
    if (!reason || !reason.trim()) {
      throw new BadRequestException('Vui lòng nhập lý do từ chối duyệt phiếu kiểm kê');
    }

    const existing = await this.countRepo.findCountById(id, distributorId);
    if (!existing) {
      throw new NotFoundException('Không tìm thấy phiếu kiểm kê');
    }
    if (existing.status !== DocStatus.WAITING_APPROVAL) {
      throw new BadRequestException(
        `Chỉ phiếu ở trạng thái Chờ duyệt mới có thể từ chối (hiện tại: ${existing.status})`,
      );
    }

    const cleanReason = reason.trim();
    const updated = await this.countRepo.updateStatus(id, distributorId, DocStatus.REJECTED, cleanReason);

    const targetDistId = existing.distributorId ?? distributorId;
    if (this.notificationService) {
      await this.notificationService.notifyRoleUsers(targetDistId, ['WAREHOUSE_KEEPER'], {
        type: NotificationType.STOCKTAKE_REJECTED,
        title: 'Phiếu kiểm kê bị từ chối',
        body: `Phiếu kiểm kê ${updated.countCode} bị từ chối. Lý do: ${cleanReason}`,
        senderId: userId || null,
        referenceId: updated.id,
        refType: 'INVENTORY_COUNT',
        navigateTo: `/warehouse/stocktake/${updated.id}`,
      });
    }

    return updated;
  }

  /**
   * Hủy phiếu kiểm kê
   */
  async cancelCount(id: string | number, distributorId: string | number) {
    const count = await this.countRepo.findCountById(id, distributorId);
    if (!count) throw new NotFoundException('Không tìm thấy phiếu kiểm kê');
    if (count.status === DocStatus.COMPLETED) {
      throw new BadRequestException('Không thể hủy phiếu kiểm kê đã hoàn tất và cân kho');
    }
    return this.countRepo.updateStatus(id, distributorId, DocStatus.CANCELLED);
  }

  /**
   * Xuất biên bản kiểm kê ra file Excel
   */
  async exportCountExcel(id: string | number, distributorId: string | number, user?: any): Promise<Buffer> {
    const count = await this.countRepo.findCountById(id, distributorId);
    if (!count) throw new NotFoundException('Không tìm thấy phiếu kiểm kê');

    const isBlindMasked =
      Boolean((count as any).isBlindCount) &&
      user?.roleCode === 'WAREHOUSE_KEEPER' &&
      count.status !== DocStatus.COMPLETED;

    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet('Biên Bản Kiểm Kê');

    worksheet.mergeCells('A1:I1');
    const titleCell = worksheet.getCell('A1');
    titleCell.value = 'BIÊN BẢN KIỂM KÊ KHO HÀNG';
    titleCell.font = { name: 'Arial', size: 16, bold: true, color: { argb: 'FF0B3D70' } };
    titleCell.alignment = { horizontal: 'center', vertical: 'middle' };
    worksheet.getRow(1).height = 30;

    worksheet.getCell('A3').value = `Mã phiếu: ${count.countCode}`;
    worksheet.getCell('A3').font = { bold: true };
    worksheet.getCell('E3').value = `Ngày kiểm: ${new Date(count.createdAt).toLocaleDateString('vi-VN')}`;
    worksheet.getCell('E3').font = { bold: true };

    worksheet.getCell('A4').value = `Kho kiểm kê: ${count.warehouse?.name} (${count.warehouse?.code})`;
    worksheet.getCell('E4').value = `Trạng thái: ${count.status}`;

    worksheet.getCell('A5').value = `Hình thức: ${COUNT_TYPE_LABELS[count.countType] || 'Đột xuất theo SKU'}`;
    worksheet.getCell('E5').value = `Người lập: ${count.createdBy?.fullName || 'Hệ thống'}`;

    worksheet.getRow(7).values = [
      'STT',
      'Mã SKU',
      'Tên sản phẩm',
      'Số lô',
      'Hạn sử dụng',
      'Tồn hệ thống',
      'Thực tế đếm',
      'Chênh lệch',
      'Lý do giải trình',
    ];

    const headerRow = worksheet.getRow(7);
    headerRow.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    headerRow.alignment = { horizontal: 'center', vertical: 'middle' };
    headerRow.eachCell((cell) => {
      cell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FF1A73E8' },
      };
      cell.border = {
        top: { style: 'thin' },
        left: { style: 'thin' },
        bottom: { style: 'thin' },
        right: { style: 'thin' },
      };
    });

    let rowIndex = 8;
    count.items.forEach((item, index) => {
      const row = worksheet.getRow(rowIndex);
      const varVal = item.variance !== null ? Number(item.variance) : 0;

      row.values = [
        index + 1,
        item.stockLot?.product?.sku || '',
        item.stockLot?.product?.name || '',
        item.stockLot?.lotNumber || '',
        item.stockLot?.expiryDate ? new Date(item.stockLot.expiryDate).toLocaleDateString('vi-VN') : '',
        isBlindMasked ? '---' : Number(item.systemQuantity),
        item.actualQuantity !== null ? Number(item.actualQuantity) : '',
        isBlindMasked ? '---' : varVal,
        item.reason || '',
      ];

      // Highlight chênh lệch
      if (!isBlindMasked) {
        if (varVal < 0) {
          row.getCell(8).font = { color: { argb: 'FFD32F2F' }, bold: true };
        } else if (varVal > 0) {
          row.getCell(8).font = { color: { argb: 'FF2E7D32' }, bold: true };
        }
      }

      row.eachCell((cell) => {
        cell.border = {
          top: { style: 'thin' },
          left: { style: 'thin' },
          bottom: { style: 'thin' },
          right: { style: 'thin' },
        };
      });
      rowIndex++;
    });

    worksheet.columns = [
      { width: 8 },
      { width: 16 },
      { width: 35 },
      { width: 16 },
      { width: 14 },
      { width: 15 },
      { width: 15 },
      { width: 14 },
      { width: 35 },
    ];

    const buffer = await workbook.xlsx.writeBuffer();
    return Buffer.from(buffer);
  }
}
