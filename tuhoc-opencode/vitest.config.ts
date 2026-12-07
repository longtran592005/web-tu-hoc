import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

const srcDir = fileURLToPath(new URL('./src', import.meta.url));

/**
 * Cấu hình Vitest cho kiểm thử đơn vị.
 * - Alias `@/*` trỏ về `src/` giống tsconfig.
 * - Môi trường jsdom + jest-dom để kiểm thử cả helper thuần lẫn component.
 */
export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': srcDir,
    },
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./vitest.setup.ts'],
    include: ['src/**/*.{test,spec}.{ts,tsx}'],
    exclude: ['node_modules', '.next', 'e2e'],
    css: false,
    restoreMocks: true,
    testTimeout: 15_000,
  },
});
