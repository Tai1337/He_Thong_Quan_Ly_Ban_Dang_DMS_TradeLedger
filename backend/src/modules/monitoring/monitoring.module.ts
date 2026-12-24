import { Global, Module } from '@nestjs/common';
import { AlertService } from './alert.service';
import { HealthMonitorService } from './health-monitor.service';
import { MonitoringController } from './monitoring.controller';

@Global()
@Module({
  controllers: [MonitoringController],
  providers: [AlertService, HealthMonitorService],
  exports: [AlertService, HealthMonitorService],
})
export class MonitoringModule {}
