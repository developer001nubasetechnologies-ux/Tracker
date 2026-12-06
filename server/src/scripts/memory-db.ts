/**
 * Zero-install MongoDB for local development.
 *
 * Starts a real `mongod` (downloaded once by mongodb-memory-server) on
 * 127.0.0.1:27017 and stores data in server/.mongo-data so it survives restarts.
 * Use this if you have neither MongoDB nor Docker installed:
 *
 *   npm run db:memory     # keep it running in its own terminal
 */
import { MongoMemoryServer } from 'mongodb-memory-server';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const dbPath = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../.mongo-data');
mkdirSync(dbPath, { recursive: true });

const port = Number(process.env.MONGO_PORT ?? 27017);

const mongod = await MongoMemoryServer.create({
  instance: { port, ip: '127.0.0.1', dbPath, storageEngine: 'wiredTiger' },
});

console.log(`MongoDB is running at ${mongod.getUri()}  (data: ${dbPath})`);
console.log('Press Ctrl+C to stop.');

const stop = async () => {
  await mongod.stop({ doCleanup: false }); // keep the data directory
  process.exit(0);
};
process.on('SIGINT', () => void stop());
process.on('SIGTERM', () => void stop());
