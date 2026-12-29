import mongoose, { type ClientSession, type Connection } from 'mongoose';
import { getEnv } from '@/config/env';
import { logger } from '@/server/security/logger';

const globalForMongo = globalThis as typeof globalThis & {
  __forgeMongoPromise?: Promise<typeof mongoose>;
  __forgeMongoListenersAttached?: boolean;
};

const READY_STATE_LABELS: Record<number, string> = {
  0: 'disconnected',
  1: 'connected',
  2: 'connecting',
  3: 'disconnecting',
};

export async function connectMongo(): Promise<Connection> {
  const env = getEnv();

  if (mongoose.connection.readyState === 1) {
    return mongoose.connection;
  }

  if (!globalForMongo.__forgeMongoListenersAttached) {
    globalForMongo.__forgeMongoListenersAttached = true;
    mongoose.connection.on('connected', () => logger.info('MongoDB connected'));
    mongoose.connection.on('error', (err: Error) =>
      logger.error('MongoDB connection error', { errorName: err.name }),
    );
    mongoose.connection.on('disconnected', () => logger.warn('MongoDB disconnected'));
  }

  if (!globalForMongo.__forgeMongoPromise) {
    globalForMongo.__forgeMongoPromise = mongoose
      .connect(env.MONGODB_URI, {
        autoIndex: env.NODE_ENV !== 'production',
        maxPoolSize: 20,
        serverSelectionTimeoutMS: 10000,
      })
      .catch((err) => {
        globalForMongo.__forgeMongoPromise = undefined;
        throw err;
      });
  }

  await globalForMongo.__forgeMongoPromise;
  return mongoose.connection;
}

export async function runInTransaction<T>(
  fn: (session: ClientSession) => Promise<T>,
): Promise<T> {
  const conn = await connectMongo();
  const session = await conn.startSession();
  try {
    let result: T | undefined;
    await session.withTransaction(async () => {
      result = await fn(session);
    });
    if (result === undefined) {
      throw new Error('Transaction callback did not return a result');
    }
    return result;
  } finally {
    await session.endSession();
  }
}

export async function checkMongoHealth(): Promise<{ ok: boolean; state: string }> {
  try {
    const conn = await connectMongo();
    const state = READY_STATE_LABELS[conn.readyState] ?? 'unknown';
    if (conn.readyState !== 1 || !conn.db) {
      return { ok: false, state };
    }
    await conn.db.admin().command({ ping: 1 });
    return { ok: true, state };
  } catch {
    return { ok: false, state: 'ping_failed' };
  }
}
