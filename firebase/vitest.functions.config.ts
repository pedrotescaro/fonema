import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: { include: ['tests/functions.integration.ts'], testTimeout: 90_000, hookTimeout: 45_000 },
});
