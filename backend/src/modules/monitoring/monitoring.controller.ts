import { Controller, Get, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { AlertService } from './alert.service';
import { HealthMonitorService } from './health-monitor.service';

@Controller('monitoring')
@Roles('ADMIN')
export class MonitoringController {
  constructor(
    private readonly alertService: AlertService,
    private readonly healthMonitorService: HealthMonitorService,
  ) {}

  @Get('status')
  getStatus() {
    return {
      emailAlert: this.alertService.getStatus(),
      lastHealthSnapshot: this.healthMonitorService.getLastSnapshot(),
    };
  }

  @Post('test-alert')
  @HttpCode(HttpStatus.OK)
  async sendTestAlert(@CurrentUser() user: any) {
    const actor = user?.username || user?.email || 'ADMIN';
    const result = await this.alertService.sendTestAlert(actor);
    return {
      message: result.sent
        ? 'Đã gửi email cảnh báo thử nghiệm thành công'
        : `Chưa gửi được email cảnh báo (${result.reason})`,
      ...result,
    };
  }

  @Post('health-check')
  @HttpCode(HttpStatus.OK)
  async triggerHealthCheck() {
    const snapshot = await this.healthMonitorService.runHealthCheck({ source: 'ADMIN_MANUAL' });
    return {
      message: 'Đã hoàn tất kiểm tra sức khỏe hệ thống',
      snapshot,
    };
  }
}
