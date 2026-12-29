import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Types, type HydratedDocument } from 'mongoose';
import { ROLE_SCOPES, type RoleScope } from '@forge/shared';

export type RoleDocument = HydratedDocument<Role>;

@Schema({ collection: 'roles', timestamps: true })
export class Role {
  @Prop({ type: String, enum: Object.values(ROLE_SCOPES), required: true })
  scope: RoleScope;

  @Prop({ type: Types.ObjectId, default: null, index: true })
  tenantId: Types.ObjectId | null;

  @Prop({ required: true, trim: true, lowercase: true })
  name: string;

  @Prop({ type: [String], default: [] })
  permissions: string[];

  @Prop({ default: false })
  isSystem: boolean;
}

export const RoleSchema = SchemaFactory.createForClass(Role);
RoleSchema.index({ scope: 1, tenantId: 1, name: 1 }, { unique: true });
