const expoConfig = require('eslint-config-expo/flat')
const tseslint = require('typescript-eslint')

/**
 * Flat config for the whole workspace. `apps/mobile` layers the Expo/RN rules
 * on top; `packages/*` are plain TypeScript and skip them.
 */
module.exports = tseslint.config(
  {
    ignores: [
      '**/node_modules/**',
      '**/dist/**',
      // Edition build artifacts — bundled output, not source.
      '**/dist-cn/**',
      '**/dist-global/**',
      '**/.expo/**',
      '**/.next/**',
      '**/coverage/**',
      '**/.turbo/**',
      'apps/mobile/expo-env.d.ts',
      'apps/sync/next-env.d.ts',
    ],
  },

  ...tseslint.configs.recommended,

  {
    rules: {
      // Underscore-prefixed args are the documented opt-out for intentional
      // unused params (e.g. drizzle callbacks).
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
      '@typescript-eslint/no-explicit-any': 'error',
      // `console.warn` behind __DEV__ is the RN-idiomatic dev channel; plain
      // logging is not allowed to ship.
      'no-console': ['error', { allow: ['warn', 'error'] }],
      eqeqeq: ['error', 'always', { null: 'ignore' }],
      'prefer-const': 'error',
      'no-var': 'error',
    },
  },

  {
    files: ['apps/mobile/**/*.{ts,tsx,js,jsx}'],
    extends: [expoConfig],
    rules: {
      // ADR-004: app code imports `@blocktally/chain` and lets Metro swap in
      // the stub for CN builds. Importing the stub directly ships a
      // permanently-disabled module to Global and bypasses the whole split.
      'no-restricted-imports': [
        'error',
        {
          paths: [
            {
              name: '@blocktally/chain-stub',
              message:
                '改用 @blocktally/chain；CN 版由 metro.config.js 在解析期替换为 stub（ADR-004）。',
            },
          ],
        },
      ],
      // `@/…` resolves through tsconfig paths + the Metro resolver. Teaching
      // eslint-plugin-import the same mapping needs a second resolver package
      // that would drift from tsconfig; `pnpm typecheck` already fails on a
      // genuinely missing module, so this rule is pure duplication here.
      'import/no-unresolved': 'off',
    },
  },

  {
    // CommonJS by necessity: Metro and ESLint both load these before ESM.
    files: ['**/*.config.js', 'eslint.config.js', 'apps/mobile/edition.js'],
    rules: { '@typescript-eslint/no-require-imports': 'off' },
  },

  {
    // CLI tooling: stdout is the interface, not stray debug logging.
    files: ['scripts/**/*.mjs'],
    rules: { 'no-console': 'off' },
  },

  {
    files: ['**/*.test.ts', '**/*.test.tsx'],
    rules: {
      // Test fixtures reach into partial shapes on purpose.
      '@typescript-eslint/no-non-null-assertion': 'off',
    },
  },
)
