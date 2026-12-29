import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Types, type HydratedDocument } from 'mongoose';

export type PlatformSettingDocument = HydratedDocument<PlatformSetting>;

@Schema({ collection: 'platform_settings', timestamps: true })
export class PlatformSetting {
  @Prop({ required: true, unique: true, trim: true })
  key: string;

  @Prop({ required: true })
  value: string;

  @Prop({ default: '' })
  description: string;

  @Prop({ type: Types.ObjectId, default: null })
  updatedByUserId: Types.ObjectId | null;
}

export const PlatformSettingSchema = SchemaFactory.createForClass(PlatformSetting);
