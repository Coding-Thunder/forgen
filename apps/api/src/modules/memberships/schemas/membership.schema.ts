import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Types, type HydratedDocument } from 'mongoose';
import { MEMBERSHIP_STATUSES, type MembershipStatus } from '@forge/shared';

export type MembershipDocument = HydratedDocument<Membership>;

@Schema({ collection: 'memberships', timestamps: true })
export class Membership {
  @Prop({ type: Types.ObjectId, ref: 'Tenant', required: true, index: true })
  tenantId: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'User', required: true, index: true })
  userId: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'Role', required: true })
  roleId: Types.ObjectId;

  @Prop({
    type: String,
    enum: Object.values(MEMBERSHIP_STATUSES),
    default: MEMBERSHIP_STATUSES.ACTIVE,
    index: true,
  })
  status: MembershipStatus;

  @Prop({ type: Types.ObjectId, default: null })
  invitedByUserId: Types.ObjectId | null;
}

export const MembershipSchema = SchemaFactory.createForClass(Membership);
MembershipSchema.index({ tenantId: 1, userId: 1 }, { unique: true });
