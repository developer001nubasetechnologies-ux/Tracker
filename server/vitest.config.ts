import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    setupFiles: ['./tests/setup.ts'],
    // Each test file gets its own in-memory MongoDB; run files one by one to keep memory low.
    fileParallelism: false,
    testTimeout: 20_000,
    hookTimeout: 180_000, // first run downloads the mongod binary
    env: {
      NODE_ENV: 'test',
      JWT_SECRET: 'test-only-secret-that-is-definitely-32-characters-long',
      MONGODB_URI: 'mongodb://set-by-tests',
      BCRYPT_ROUNDS: '4',
    },
  },
});
