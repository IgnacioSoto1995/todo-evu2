/** Configuración de Jest (pruebas unitarias y de integración). */
module.exports = {
  preset: 'jest-preset-angular',
  setupFilesAfterEnv: ['<rootDir>/setup-jest.ts'],
  testMatch: ['<rootDir>/src/**/*.spec.ts'],
  collectCoverageFrom: ['src/app/services/**/*.ts', '!src/app/services/**/*.spec.ts'],
  coverageReporters: ['text-summary', 'html'],
  coverageDirectory: 'coverage',
};
