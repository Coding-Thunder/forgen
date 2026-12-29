import mongoose, { Schema, type HydratedDocument, type Model } from 'mongoose';
import { USER_STATUSES, type UserStatus } from '@forge/shared';

export interface IUser {
  email: string;
  name: string;
  passwordHash: string;
  status: UserStatus;
  isPlatformAdmin: boolean;
  tokenVersion: number;
  lastLoginAt: Date | null;
  createdAt?: Date;
  updatedAt?: Date;
}

export type UserDocument = HydratedDocument<IUser>;

const userSchema = new Schema<IUser>(
  {
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    name: { type: String, required: true },
    passwordHash: { type: String, required: true },
    status: { type: String, enum: Object.values(USER_STATUSES), default: USER_STATUSES.ACTIVE },
    isPlatformAdmin: { type: Boolean, default: false },
    tokenVersion: { type: Number, default: 0 },
    lastLoginAt: { type: Date, default: null },
  },
  { collection: 'users', timestamps: true },
);

export const getUserModel = (): Model<IUser> =>
  (mongoose.models.User as Model<IUser>) ?? mongoose.model<IUser>('User', userSchema);
