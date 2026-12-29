import mongoose, { Schema, Types, type HydratedDocument, type Model } from 'mongoose';

export interface INotification {
  tenantId: Types.ObjectId;
  type: string;
  title: string;
  body: string;
  resourceType: string | null;
  resourceId: string | null;
  readAt: Date | null;
  createdAt?: Date;
}

export type NotificationDocument = HydratedDocument<INotification>;

const notificationSchema = new Schema<INotification>(
  {
    tenantId: { type: Schema.Types.ObjectId, ref: 'Tenant', required: true, index: true },
    type: { type: String, required: true, trim: true },
    title: { type: String, required: true, trim: true },
    body: { type: String, default: '', trim: true },
    resourceType: { type: String, default: null },
    resourceId: { type: String, default: null },
    readAt: { type: Date, default: null, index: true },
  },
  { collection: 'notifications', timestamps: true },
);
notificationSchema.index({ tenantId: 1, readAt: 1, createdAt: -1 });

export const getNotificationModel = (): Model<INotification> =>
  (mongoose.models.Notification as Model<INotification>) ??
  mongoose.model<INotification>('Notification', notificationSchema);
