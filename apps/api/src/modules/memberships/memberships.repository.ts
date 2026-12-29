import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { Model } from 'mongoose';
import { BaseTenantScopedRepository } from '../../database/tenant-scoped.repository';
import { Membership, type MembershipDocument } from './schemas/membership.schema';

@Injectable()
export class MembershipsRepository extends BaseTenantScopedRepository<Membership> {
  constructor(
    @InjectModel(Membership.name) model: Model<MembershipDocument>,
  ) {
    super(model);
  }
}
