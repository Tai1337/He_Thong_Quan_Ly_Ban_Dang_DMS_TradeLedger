/** @type {import('jest').Config} */
const config = {
  moduleFileExtensions: ['js', 'json', 'ts'],
  rootDir: 'src',
  testRegex: '.*\\.spec\\.ts$',
  transform: {
    '^.+\\.(t|j)s$': [
      'ts-jest',
      {
        tsconfig: {
          module: 'commonjs',
          target: 'ES2022',
          allowJs: true,
          esModuleInterop: true,
          emitDecoratorMetadata: true,
          experimentalDecorators: true,
          skipLibCheck: true,
        },
        diagnostics: false,
      },
    ],
  },
  transformIgnorePatterns: ['node_modules/(?!.*@nestjs)'],
  collectCoverageFrom: [
    'modules/health/health.controller.ts',
    'modules/auth/auth.service.ts',
    'modules/inventory/inventory.service.ts',
    'modules/inventory/inventory-count.service.ts',
    'modules/invoice/invoice.service.ts',
    'modules/delivery/delivery.service.ts',
    'modules/purchase/purchase.service.ts',
    'modules/purchase/purchase-receiving.service.ts',
    'modules/promotion/promotion.service.ts',
    'modules/sales/sales.service.ts',
    'modules/sales/sales-order.service.ts',
    '!**/*.spec.ts',
    '!**/*.module.ts',
  ],
  coverageThreshold: {
    global: {
      statements: 70,
      lines: 70,
    },
  },
  coverageDirectory: '../coverage',
  testEnvironment: 'node',
  maxWorkers: 2,
  setupFilesAfterEnv: ['<rootDir>/../jest.setup.ts'],
};

export default config;
