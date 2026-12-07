import { env } from './config/env.js';
import { createApp } from './create-app.js';
import { connectDb, disconnectDb, redact } from './db/connect.js';

await connectDb(env.MONGODB_URI);

const server = createApp().listen(env.PORT, () => {
  console.log(`API listening on http://localhost:${env.PORT}  (db: ${redact(env.MONGODB_URI)})`);
});

async function shutdown(signal: string) {
  console.log(`\n${signal} received, shutting down…`);
  server.close();
  await disconnectDb();
  process.exit(0);
}

process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));
