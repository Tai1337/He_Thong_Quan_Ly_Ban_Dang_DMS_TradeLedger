jest.mock('./src/prisma/prisma.client', () => {
  const mockPrisma = {
    $disconnect: jest.fn().mockResolvedValue(undefined),
    $connect: jest.fn().mockResolvedValue(undefined),
  };
  return {
    __esModule: true,
    default: mockPrisma,
    prisma: mockPrisma,
  };
});

afterAll(() => {
  jest.clearAllTimers();
});

