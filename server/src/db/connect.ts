import mongoose from 'mongoose';

mongoose.set('strictQuery', true);

export async function connectDb(uri: string) {
  try {
    await mongoose.connect(uri, { serverSelectionTimeoutMS: 5000 });
  } catch (error) {
    const reason = redact(error instanceof Error ? error.message : String(error));
    console.error(`\nCould not connect to MongoDB at ${redact(uri)}: ${reason}`);
    console.error(
      process.env.VERCEL
        ? 'Check that Atlas Network Access allows 0.0.0.0/0 (Vercel has no fixed IPs) and that MONGODB_URI is right.\n'
        : 'Start MongoDB (or run `npm run db:memory`) and check MONGODB_URI in server/.env.\n',
    );
    throw error;
  }
  return mongoose.connection;
}

export function disconnectDb() {
  return mongoose.disconnect();
}

/** Hide credentials when printing a connection string. */
export const redact = (uri: string) => uri.replace(/\/\/([^@/]+)@/, '//***@');
