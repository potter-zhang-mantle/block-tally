import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'lcov'],
      include: ['src/**/*.ts'],
      // Barrel, schema declarations and the DDL string emit no branching logic.
      exclude: [
        'src/index.ts',
        'src/schema.ts',
        'src/bootstrap-sql.ts',
        'src/**/*.test.ts',
      ],
      thresholds: { statements: 80, branches: 80, functions: 80, lines: 80 },
    },
  },
})
