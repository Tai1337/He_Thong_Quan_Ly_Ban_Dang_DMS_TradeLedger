import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { DistributorService } from './distributor.service';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';

@Controller('distributors')
export class DistributorController {
  constructor(private readonly distributorService: DistributorService) {}

  @Get('overview')
  @Roles('ADMIN')
  async getSystemOverview() {
    return this.distributorService.getSystemOverview();
  }

  @Get()
  async getAllDistributors(
    @Query('search') search?: string,
    @Query('status') status?: string,
    @CurrentUser() user?: any,
  ) {
    return this.distributorService.getAllDistributors({ search, status }, user);
  }

  @Post()
  @Roles('ADMIN')
  async createDistributor(@Body() body: any) {
    return this.distributorService.createDistributor(body);
  }

  @Put(':id')
  @Roles('ADMIN')
  async updateDistributor(@Param('id') id: string, @Body() body: any) {
    return this.distributorService.updateDistributor(id, body);
  }

  @Patch(':id/toggle-status')
  @Roles('ADMIN')
  async toggleStatus(@Param('id') id: string) {
    return this.distributorService.toggleDistributorStatus(id);
  }
}
