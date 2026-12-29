import { Injectable, OnApplicationShutdown } from '@nestjs/common';
import { InjectConnection } from '@nestjs/mongoose';
import type { ClientSession, Connection } from 'mongoose';

const READY_STATE_LABELS: Record<number, string> = {
  0: 'disconnected',
  1: 'connected',
  2: 'connecting',
  3: 'disconnecting',
};

@Injectable()
export class DatabaseService implements OnApplicationShutdown {
  constructor(@InjectConnection() private readonly connection: Connection) {}

  getConnection(): Connection {
    return this.connection;
  }

  async checkHealth(): Promise<{ ok: boolean; state: string }> {
    const stateCode = this.connection.readyState;
    const state = READY_STATE_LABELS[stateCode] ?? 'unknown';
    if (stateCode !== 1 || !this.connection.db) {
      return { ok: false, state };
    }
    try {
      await this.connection.db.admin().command({ ping: 1 });
      return { ok: true, state };
    } catch {
      return { ok: false, state: 'ping_failed' };
    }
  }

  async runInTransaction<T>(fn: (session: ClientSession) => Promise<T>): Promise<T> {
    const session = await this.connection.startSession();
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

  async onApplicationShutdown() {
    if (this.connection.readyState !== 0) {
      await this.connection.close();
    }
  }
}
