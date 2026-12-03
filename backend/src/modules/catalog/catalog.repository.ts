import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { ICatalogRepository } from './catalog.repository.interface';

@Injectable()
export class CatalogRepository implements ICatalogRepository {
  constructor(private readonly prisma: PrismaService) {}

  private isAllDistributors(distributorId?: string) {
    return !distributorId || String(distributorId).toUpperCase() === 'ALL';
  }

  async findWarehouses(distributorId?: string) {
    const where: any = { status: true };
    if (!this.isAllDistributors(distributorId)) {
      where.distributorId = BigInt(distributorId!);
    }

    return this.prisma.warehouse.findMany({
      where,
      select: {
        id: true,
        code: true,
        name: true,
        type: true,
        category: true,
      },
      orderBy: { id: 'asc' },
    });
  }

  async findRetailers(distributorId?: string, search?: string) {
    const where: any = { status: true };
    if (!this.isAllDistributors(distributorId)) {
      where.distributorId = BigInt(distributorId!);
    }
    if (search && search.trim()) {
      where.OR = [
        { code: { contains: search.trim() } },
        { name: { contains: search.trim() } },
      ];
    }

    return this.prisma.retailer.findMany({
      where,
      orderBy: { name: 'asc' },
    });
  }

  async findDeliveryTrips(distributorId?: string) {
    const where: any = {};
    if (!this.isAllDistributors(distributorId)) {
      where.distributorId = BigInt(distributorId!);
    }

    return this.prisma.deliveryTrip.findMany({
      where,
      include: { driver: true },
      orderBy: { createdAt: 'desc' },
    });
  }

  async findSalesReps(distributorId?: string) {
    const salesRole = await this.prisma.role.findUnique({ where: { code: 'SALES' } });
    if (!salesRole) return [];

    const where: any = { roleId: salesRole.id, status: true };
    if (!this.isAllDistributors(distributorId)) {
      where.distributorId = BigInt(distributorId!);
    }

    return this.prisma.user.findMany({
      where,
      orderBy: { fullName: 'asc' },
    });
  }

  async findProducts(search?: string) {
    const where: any = { status: true };
    if (search && search.trim()) {
      where.OR = [
        { sku: { contains: search.trim() } },
        { name: { contains: search.trim() } },
      ];
    }

    return this.prisma.product.findMany({
      where,
      orderBy: { name: 'asc' },
      take: 100,
    });
  }

  async findSuppliers(search?: string) {
    const where: any = { status: true };
    if (search && search.trim()) {
      where.OR = [
        { code: { contains: search.trim() } },
        { name: { contains: search.trim() } },
      ];
    }

    return this.prisma.supplier.findMany({
      where,
      orderBy: { name: 'asc' },
    });
  }
}
