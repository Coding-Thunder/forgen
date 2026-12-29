import mongoose, { Schema, Types, type HydratedDocument, type Model } from 'mongoose';
import { PROJECT_STATUSES, type ProjectStatus } from '@forge/shared';

export interface IRoom {
  tenantId: Types.ObjectId;
  customerSessionHash: string | null;
  ownerUserId: Types.ObjectId | null;
  storageKey: string;
  mimeType: string;
  bytes: number;
  checksumSha256: string;
  analysisCache: Record<string, unknown> | null;
  createdAt?: Date;
}

export type RoomDocument = HydratedDocument<IRoom>;

const roomSchema = new Schema<IRoom>(
  {
    tenantId: { type: Schema.Types.ObjectId, ref: 'Tenant', required: true, index: true },
    customerSessionHash: { type: String, default: null, index: true },
    ownerUserId: { type: Schema.Types.ObjectId, default: null },
    storageKey: { type: String, required: true, unique: true },
    mimeType: { type: String, required: true },
    bytes: { type: Number, required: true },
    checksumSha256: { type: String, required: true },
    analysisCache: { type: Object, default: null },
  },
  { collection: 'rooms', timestamps: true },
);
roomSchema.index({ tenantId: 1, createdAt: -1 });

export const getRoomModel = (): Model<IRoom> =>
  (mongoose.models.Room as Model<IRoom>) ?? mongoose.model<IRoom>('Room', roomSchema);

export interface IProject {
  tenantId: Types.ObjectId;
  name: string;
  roomId: Types.ObjectId | null;
  productIds: Types.ObjectId[];
  ownerUserId: Types.ObjectId | null;
  status: ProjectStatus;
  notes: string;
}

export type ProjectDocument = HydratedDocument<IProject>;

const projectSchema = new Schema<IProject>(
  {
    tenantId: { type: Schema.Types.ObjectId, ref: 'Tenant', required: true, index: true },
    name: { type: String, required: true, trim: true },
    roomId: { type: Schema.Types.ObjectId, ref: 'Room', default: null },
    productIds: { type: [Schema.Types.ObjectId], default: [] },
    ownerUserId: { type: Schema.Types.ObjectId, default: null },
    status: {
      type: String,
      enum: Object.values(PROJECT_STATUSES),
      default: PROJECT_STATUSES.ACTIVE,
      index: true,
    },
    notes: { type: String, default: '' },
  },
  { collection: 'projects', timestamps: true },
);
projectSchema.index({ tenantId: 1, createdAt: -1 });

export const getProjectModel = (): Model<IProject> =>
  (mongoose.models.Project as Model<IProject>) ??
  mongoose.model<IProject>('Project', projectSchema);
