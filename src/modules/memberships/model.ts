import mongoose, { Schema, Types, type HydratedDocument, type Model } from 'mongoose';
import { MEMBERSHIP_STATUSES, type MembershipStatus } from '@forge/shared';

export interface IMembership {
  tenantId: Types.ObjectId;
  userId: Types.ObjectId;
  roleId: Types.ObjectId;
  status: MembershipStatus;
  invitedByUserId: Types.ObjectId | null;
}

export type MembershipDocument = HydratedDocument<IMembership>;

const membershipSchema = new Schema<IMembership>(
  {
    tenantId: { type: Schema.Types.ObjectId, ref: 'Tenant', required: true, index: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    roleId: { type: Schema.Types.ObjectId, ref: 'Role', required: true },
    status: {
      type: String,
      enum: Object.values(MEMBERSHIP_STATUSES),
      default: MEMBERSHIP_STATUSES.ACTIVE,
      index: true,
    },
    invitedByUserId: { type: Schema.Types.ObjectId, default: null },
  },
  { collection: 'memberships', timestamps: true },
);
membershipSchema.index({ tenantId: 1, userId: 1 }, { unique: true });

export const getMembershipModel = (): Model<IMembership> =>
  (mongoose.models.Membership as Model<IMembership>) ??
  mongoose.model<IMembership>('Membership', membershipSchema);
