import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Types, type HydratedDocument } from 'mongoose';
import { LEAD_STATUSES, type LeadStatus } from '@forge/shared';

export type LeadDocument = HydratedDocument<Lead>;

@Schema({ collection: 'leads', timestamps: true })
export class Lead {
  @Prop({ type: Types.ObjectId, ref: 'Tenant', required: true, index: true })
  tenantId: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'Project', default: null })
  projectId: Types.ObjectId | null;

  @Prop({ type: Types.ObjectId, ref: 'Room', default: null })
  roomId: Types.ObjectId | null;

  @Prop({ type: [Types.ObjectId], default: [] })
  productIds: Types.ObjectId[];

  @Prop({ required: true, trim: true })
  customerName: string;

  @Prop({ required: true, trim: true, lowercase: true })
  customerEmail: string;

  @Prop({ type: String, default: null, trim: true })
  customerPhone: string | null;

  @Prop({ type: String, default: '', trim: true })
  message: string;

  @Prop({
    type: String,
    enum: Object.values(LEAD_STATUSES),
    default: LEAD_STATUSES.NEW,
    index: true,
  })
  status: LeadStatus;
}

export const LeadSchema = SchemaFactory.createForClass(Lead);
LeadSchema.index({ tenantId: 1, status: 1, createdAt: -1 });
