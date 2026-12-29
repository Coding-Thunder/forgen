import mongoose, { Schema, Types, type HydratedDocument, type Model } from 'mongoose';
import { AUTH_SCOPES, type AuthScope } from '@forge/shared';

export interface ISession {
  userId: Types.ObjectId;
  scope: AuthScope;
  tenantId: Types.ObjectId | null;
  refreshTokenHash: string;
  expiresAt: Date;
  revokedAt: Date | null;
  userAgent: string | null;
}

export type SessionDocument = HydratedDocument<ISession>;

const sessionSchema = new Schema<ISession>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    scope: { type: String, enum: Object.values(AUTH_SCOPES), required: true },
    tenantId: { type: Schema.Types.ObjectId, default: null, index: true },
    refreshTokenHash: { type: String, required: true, unique: true },
    expiresAt: { type: Date, required: true },
    revokedAt: { type: Date, default: null },
    userAgent: { type: String, default: null },
  },
  { collection: 'sessions', timestamps: true },
);
sessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
sessionSchema.index({ userId: 1, scope: 1, revokedAt: 1 });

export const getSessionModel = (): Model<ISession> =>
  (mongoose.models.Session as Model<ISession>) ??
  mongoose.model<ISession>('Session', sessionSchema);
