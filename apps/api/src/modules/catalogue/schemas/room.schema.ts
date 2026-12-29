import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Types, type HydratedDocument } from 'mongoose';

export type RoomDocument = HydratedDocument<Room>;

@Schema({ collection: 'rooms', timestamps: true })
export class Room {
  @Prop({ type: Types.ObjectId, ref: 'Tenant', required: true, index: true })
  tenantId: Types.ObjectId;

  /** Hash of anonymous visualizer session token or null for dashboard uploads. */
  @Prop({ type: String, default: null, index: true })
  customerSessionHash: string | null;

  @Prop({ type: Types.ObjectId, default: null })
  ownerUserId: Types.ObjectId | null;

  @Prop({ required: true, unique: true })
  storageKey: string;

  @Prop({ required: true })
  mimeType: string;

  @Prop({ required: true })
  bytes: number;

  @Prop({ required: true })
  checksumSha256: string;

  @Prop({ type: Object, default: null })
  analysisCache: Record<string, unknown> | null;
}

export const RoomSchema = SchemaFactory.createForClass(Room);
RoomSchema.index({ tenantId: 1, createdAt: -1 });
