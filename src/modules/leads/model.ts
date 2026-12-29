import mongoose, { Schema, Types, type HydratedDocument, type Model } from 'mongoose';
import { LEAD_STATUSES, type LeadStatus } from '@forge/shared';

export interface ILead {
  tenantId: Types.ObjectId;
  projectId: Types.ObjectId | null;
  roomId: Types.ObjectId | null;
  productIds: Types.ObjectId[];
  customerName: string;
  customerEmail: string;
  customerPhone: string | null;
  message: string;
  status: LeadStatus;
  createdAt?: Date;
}

export type LeadDocument = HydratedDocument<ILead>;

const leadSchema = new Schema<ILead>(
  {
    tenantId: { type: Schema.Types.ObjectId, ref: 'Tenant', required: true, index: true },
    projectId: { type: Schema.Types.ObjectId, ref: 'Project', default: null },
    roomId: { type: Schema.Types.ObjectId, ref: 'Room', default: null },
    productIds: { type: [Schema.Types.ObjectId], default: [] },
    customerName: { type: String, required: true, trim: true },
    customerEmail: { type: String, required: true, trim: true, lowercase: true },
    customerPhone: { type: String, default: null, trim: true },
    message: { type: String, default: '', trim: true },
    status: {
      type: String,
      enum: Object.values(LEAD_STATUSES),
      default: LEAD_STATUSES.NEW,
      index: true,
    },
  },
  { collection: 'leads', timestamps: true },
);
leadSchema.index({ tenantId: 1, status: 1, createdAt: -1 });

export const getLeadModel = (): Model<ILead> =>
  (mongoose.models.Lead as Model<ILead>) ?? mongoose.model<ILead>('Lead', leadSchema);
