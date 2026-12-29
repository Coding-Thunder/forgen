import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Types, type HydratedDocument } from 'mongoose';
import { PROJECT_STATUSES, type ProjectStatus } from '@forge/shared';

export type ProjectDocument = HydratedDocument<Project>;

@Schema({ collection: 'projects', timestamps: true })
export class Project {
  @Prop({ type: Types.ObjectId, ref: 'Tenant', required: true, index: true })
  tenantId: Types.ObjectId;

  @Prop({ required: true, trim: true })
  name: string;

  @Prop({ type: Types.ObjectId, ref: 'Room', default: null })
  roomId: Types.ObjectId | null;

  @Prop({ type: [Types.ObjectId], default: [] })
  productIds: Types.ObjectId[];

  @Prop({ type: Types.ObjectId, default: null })
  ownerUserId: Types.ObjectId | null;

  @Prop({
    type: String,
    enum: Object.values(PROJECT_STATUSES),
    default: PROJECT_STATUSES.ACTIVE,
    index: true,
  })
  status: ProjectStatus;

  @Prop({ type: String, default: '' })
  notes: string;
}

export const ProjectSchema = SchemaFactory.createForClass(Project);
ProjectSchema.index({ tenantId: 1, createdAt: -1 });
