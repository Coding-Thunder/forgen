import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { Model } from 'mongoose';
import { BaseTenantScopedRepository } from '../../database/tenant-scoped.repository';
import { ApiKey, type ApiKeyDocument } from './schemas/api-key.schema';

@Injectable()
export class ApiKeysRepository extends BaseTenantScopedRepository<ApiKey> {
  constructor(@InjectModel(ApiKey.name) model: Model<ApiKeyDocument>) {
    super(model);
  }

  /**
   * Used exclusively during pre-context authentication lookup by SHA-256 hash.
   * Never exposed directly to controllers.
   */
  findActiveByHash(keyHash: string): Promise<ApiKeyDocument | null> {
    return this.model
      .findOne({ keyHash, revokedAt: null })
      .exec();
  }
}
