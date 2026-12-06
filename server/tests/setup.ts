import { config } from 'dotenv';
import { randomBytes } from 'node:crypto';
import mongoose from 'mongoose';
import { afterAll, afterEach, beforeAll } from 'vitest';
import '../src/models/comment.model.js';
import '../src/models/issue.model.js';
import '../src/models/user.model.js';

/**
 * By default every test file gets a throwaway in-memory MongoDB
 * (mongodb-memory-server). Set MONGODB_TEST_URI to run against an existing
 * server instead (e.g. the docker-compose one); each file then uses its own
 * randomly named database that is dropped afterwards.
 */
config({ quiet: true }); // picks up MONGODB_TEST_URI from server/.env (never overrides the test env above)

let stopMemoryServer: (() => Promise<unknown>) | undefined;

beforeAll(async () => {
  const external = process.env.MONGODB_TEST_URI;

  if (external) {
    // Atlas limits database names to 38 bytes, so keep the random suffix short.
    await mongoose.connect(external, { dbName: `triage-test-${randomBytes(6).toString('hex')}` });
  } else {
    const { MongoMemoryServer } = await import('mongodb-memory-server');
    const mongod = await MongoMemoryServer.create();
    stopMemoryServer = () => mongod.stop();
    await mongoose.connect(mongod.getUri());
  }

  // Build the schema indexes before any test runs (unique email, list index…).
  await Promise.all(Object.values(mongoose.models).map((model) => model.init()));
});

afterEach(async () => {
  const collections = await mongoose.connection.db!.collections();
  await Promise.all(collections.map((collection) => collection.deleteMany({})));
});

afterAll(async () => {
  if (!stopMemoryServer) await mongoose.connection.db?.dropDatabase();
  await mongoose.disconnect();
  await stopMemoryServer?.();
});
