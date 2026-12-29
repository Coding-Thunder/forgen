import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import type { HydratedDocument } from 'mongoose';

export type PlanDocument = HydratedDocument<Plan>;

@Schema({ collection: 'plans', timestamps: true })
export class Plan {
  @Prop({ required: true, unique: true, lowercase: true, trim: true })
  code: string;

  @Prop({ required: true, trim: true })
  name: string;

  @Prop({ required: true, min: 0 })
  monthlyCredits: number;

  @Prop({ required: true, min: 1 })
  maxUsers: number;

  @Prop({ required: true, min: 1 })
  maxProducts: number;

  @Prop({ required: true, min: 1 })
  maxConcurrentJobs: number;

  @Prop({ default: 0, min: 0 })
  priceCents: number;

  @Prop({ default: 'INR' })
  currency: string;

  @Prop({ default: true })
  active: boolean;
}

export const PlanSchema = SchemaFactory.createForClass(Plan);
