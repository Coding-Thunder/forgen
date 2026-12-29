import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Types, type HydratedDocument } from 'mongoose';

export type CmsEntryDocument = HydratedDocument<CmsEntry>;

@Schema({ collection: 'cms_entries', timestamps: true })
export class CmsEntry {
  @Prop({ type: Types.ObjectId, default: null, index: true })
  tenantId: Types.ObjectId | null;

  @Prop({ required: true, trim: true })
  namespace: string;

  @Prop({ required: true, trim: true })
  key: string;

  @Prop({ default: 'en', trim: true })
  locale: string;

  @Prop({ required: true })
  value: string;

  @Prop({ type: Types.ObjectId, default: null })
  updatedByUserId: Types.ObjectId | null;
}

export const CmsEntrySchema = SchemaFactory.createForClass(CmsEntry);
CmsEntrySchema.index({ tenantId: 1, namespace: 1, key: 1, locale: 1 }, { unique: true });
