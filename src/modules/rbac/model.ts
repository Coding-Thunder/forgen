import mongoose, { Schema, Types, type HydratedDocument, type Model } from 'mongoose';
import { ROLE_SCOPES, type RoleScope } from '@forge/shared';

export interface IRole {
  scope: RoleScope;
  tenantId: Types.ObjectId | null;
  name: string;
  permissions: string[];
  isSystem: boolean;
}

export type RoleDocument = HydratedDocument<IRole>;

const roleSchema = new Schema<IRole>(
  {
    scope: { type: String, enum: Object.values(ROLE_SCOPES), required: true },
    tenantId: { type: Schema.Types.ObjectId, default: null, index: true },
    name: { type: String, required: true, trim: true, lowercase: true },
    permissions: { type: [String], default: [] },
    isSystem: { type: Boolean, default: false },
  },
  { collection: 'roles', timestamps: true },
);
roleSchema.index({ scope: 1, tenantId: 1, name: 1 }, { unique: true });

export const getRoleModel = (): Model<IRole> =>
  (mongoose.models.Role as Model<IRole>) ?? mongoose.model<IRole>('Role', roleSchema);
