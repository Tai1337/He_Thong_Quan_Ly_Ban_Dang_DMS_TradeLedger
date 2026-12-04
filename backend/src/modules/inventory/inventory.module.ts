import { Module } from '@nestjs/common';
import { InventoryController } from './inventory.controller';
import { InventoryService } from './inventory.service';
import { InventoryRepository } from './inventory.repository';
import { InventoryCountController } from './inventory-count.controller';
import { InventoryCountService } from './inventory-count.service';
import { InventoryCountRepository } from './inventory-count.repository';
import { WmsController } from './wms.controller';
import { WarehouseLayoutService } from './warehouse-layout.service';
import { StockExpiryService } from './stock-expiry.service';
import { InventoryAdjustmentService } from './inventory-adjustment.service';
import { StockTransferService } from './stock-transfer.service';
import { SalesReturnService } from './sales-return.service';
import { ReplenishmentService } from './replenishment.service';
import { NotificationModule } from '../notification/notification.module';

@Module({
  imports: [NotificationModule],
  controllers: [InventoryController, InventoryCountController, WmsController],
  providers: [
    InventoryService,
    InventoryRepository,
    InventoryCountService,
    InventoryCountRepository,
    WarehouseLayoutService,
    StockExpiryService,
    InventoryAdjustmentService,
    StockTransferService,
    SalesReturnService,
    ReplenishmentService,
  ],
  exports: [
    InventoryService,
    InventoryRepository,
    InventoryCountService,
    InventoryCountRepository,
    WarehouseLayoutService,
    StockExpiryService,
    InventoryAdjustmentService,
    StockTransferService,
    SalesReturnService,
    ReplenishmentService,
  ],
})
export class InventoryModule {}
