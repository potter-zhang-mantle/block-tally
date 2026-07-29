import path from 'node:path'
import { defineConfig } from 'vitest/config'

/**
 * Node-environment tests for the `lib/` layer only.
 *
 * Screens and components need a React Native renderer, which is a separate
 * setup; keeping this config node-only means the pure logic — formatting,
 * telemetry redaction, CSV shape — is covered without pulling in a native
 * mock harness. Files that touch Expo modules at import time are excluded
 * from coverage rather than half-tested.
 */
export default defineConfig({
  resolve: {
    alias: { '@': path.resolve(__dirname, '.') },
  },
  define: {
    // Injected by Metro at build time; tests run outside it.
    __DEV__: 'false',
  },
  test: {
    environment: 'node',
    include: ['lib/**/*.test.ts'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'lcov'],
      include: ['lib/**/*.ts'],
      // Excluded because they cannot run under a node-only harness, NOT
      // because they are unimportant. Each is a thin shell whose logic was
      // pushed into a testable pure module:
      //   db.ts            → opens expo-sqlite + SQLCipher at runtime; key /
      //                      header helpers are covered in db-key.test.ts
      //   export.ts        → expo-file-system / expo-sharing; the CSV and
      //                      diagnostics serialization lives in export-format.ts
      //   queries.ts       → TanStack Query hooks, need a React renderer
      //   restore.ts       → expo-document-picker; the parsing and summary
      //                      logic lives in backup-text.ts
      //   theme/, repository-context.tsx → constants and a React context
      // Covering these needs a React Native test environment (jest-expo or
      // vitest + RN preset), which is tracked separately.
      exclude: [
        'lib/**/*.test.ts',
        'lib/db.ts',
        'lib/export.ts',
        'lib/queries.ts',
        'lib/restore.ts',
        'lib/theme/**',
        'lib/repository-context.tsx',
      ],
      thresholds: { statements: 80, branches: 80, functions: 80, lines: 80 },
    },
  },
})
