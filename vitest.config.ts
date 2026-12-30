import { defineConfig } from 'vitest/config';
import { resolve } from 'node:path';

export default defineConfig({
  resolve: {
    alias: {
      // `#i18n` is @wxt-dev/i18n aliases injected by module during construction (direction) .wxt/i18n/index.ts),
      // But vitest I’m not leaving WXT Build pipe lines need to be manually mapped to the same file.
      '#i18n': resolve(__dirname, '.wxt/i18n/index.ts'),
    },
  },
  test: {
    // We’re heavily dependent on the code location / document / DOMParser (content script, popup)
    environment: 'jsdom',
    setupFiles: ['./test/setup.ts'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'html'],
      include: ['src/**/*.ts'],
      exclude: [
        'src/**/*.test.ts',
        // Pure type declaration, no running time code
        'src/shared/chatgpt-types.ts',
      ],
      thresholds: {
        statements: 90,
        branches: 90,
        functions: 90,
        lines: 90,
      },
    },
  },
});
