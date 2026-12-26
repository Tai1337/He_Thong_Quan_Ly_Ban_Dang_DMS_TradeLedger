import { Test, TestingModule } from '@nestjs/testing';
import { NotFoundException } from '@nestjs/common';
import { DeliveryService } from './delivery.service';
import { DeliveryTripService } from './delivery-trip.service';

describe('DeliveryService', () => {
  let service: DeliveryService;
  let tripService: Record<string, jest.Mock>;

  beforeEach(async () => {
    tripService = {
      getDeliveryTrips: jest.fn().mockResolvedValue({ data: [] }),
      getDeliveryTripDetail: jest.fn(),
      getDispatchableOrders: jest.fn().mockResolvedValue([]),
      getDriverAvailability: jest.fn().mockResolvedValue([]),
      createDeliveryTrip: jest.fn().mockResolvedValue({ id: '1' }),
      dispatchOrdersToTrip: jest.fn().mockResolvedValue({ dispatched: 2 }),
      removeOrderFromTrip: jest.fn().mockResolvedValue({ removed: true }),
      updateTripStatus: jest.fn().mockResolvedValue({ status: 'IN_TRANSIT' }),
      getTripCargoManifest: jest.fn().mockResolvedValue({ items: [] }),
      confirmStopDelivery: jest.fn().mockResolvedValue({ status: 'DELIVERED' }),
      getTripReturnSummary: jest.fn().mockResolvedValue({ returns: [] }),
      closeDeliveryTrip: jest.fn().mockResolvedValue({ status: 'COMPLETED' }),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        DeliveryService,
        { provide: DeliveryTripService, useValue: tripService },
      ],
    }).compile();

    service = module.get<DeliveryService>(DeliveryService);
  });

  it('throws NotFoundException when trip detail is missing', async () => {
    tripService.getDeliveryTripDetail.mockResolvedValueOnce(null);
    await expect(service.getDeliveryTripDetail('99', 1)).rejects.toThrow(NotFoundException);
  });

  it('throws NotFoundException when trip cargo manifest is missing', async () => {
    tripService.getTripCargoManifest.mockResolvedValueOnce(null);
    await expect(service.getTripCargoManifest('99', 1)).rejects.toThrow(NotFoundException);
  });

  it('delegates all delivery trip lifecycle methods', async () => {
    tripService.getDeliveryTripDetail.mockResolvedValueOnce({ id: '1' });
    expect(await service.getDeliveryTripDetail('1', 1)).toEqual({ id: '1' });

    await service.getDeliveryTrips({ distributorId: 1 });
    await service.getDispatchableOrders(1, 2);
    await service.getDriverAvailability(1, '2026-03-01');
    await service.createDeliveryTrip({});
    await service.dispatchOrdersToTrip({});
    await service.removeOrderFromTrip({});
    await service.updateTripStatus({});
    await service.getTripCargoManifest('1', 1);
    await service.confirmStopDelivery({});
    await service.getTripReturnSummary('1', 1);
    await service.closeDeliveryTrip({});

    expect(tripService.confirmStopDelivery).toHaveBeenCalledTimes(1);
    expect(tripService.closeDeliveryTrip).toHaveBeenCalledTimes(1);
  });
});
