import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AuditLogsModule } from '../audit-logs/audit-logs.module';
import { AuditLog, AuditLogSchema } from '../audit-logs/schemas/audit-log.schema';
import { AuthModule } from '../auth/auth.module';
import { User, UserSchema } from '../auth/schemas/user.schema';
import { Lead, LeadSchema } from '../catalogue/schemas/lead.schema';
import { Product, ProductSchema } from '../catalogue/schemas/product.schema';
import { CreditsModule } from '../credits/credits.module';
import { HealthModule } from '../health/health.module';
import { Tenant, TenantSchema } from '../tenants/schemas/tenant.schema';
import { AiJob, AiJobSchema } from '../visualizations/schemas/ai-job.schema';
import { AdminController } from './admin.controller';
import { AdminService } from './admin.service';
import { CmsEntry, CmsEntrySchema } from './schemas/cms-entry.schema';
import { Plan, PlanSchema } from './schemas/plan.schema';
import {
  PlatformSetting,
  PlatformSettingSchema,
} from './schemas/platform-setting.schema';

@Module({
  imports: [
    AuthModule,
    AuditLogsModule,
    CreditsModule,
    HealthModule,
    MongooseModule.forFeature([
      { name: Tenant.name, schema: TenantSchema },
      { name: User.name, schema: UserSchema },
      { name: Product.name, schema: ProductSchema },
      { name: Lead.name, schema: LeadSchema },
      { name: AiJob.name, schema: AiJobSchema },
      { name: Plan.name, schema: PlanSchema },
      { name: CmsEntry.name, schema: CmsEntrySchema },
      { name: PlatformSetting.name, schema: PlatformSettingSchema },
      { name: AuditLog.name, schema: AuditLogSchema },
    ]),
  ],
  controllers: [AdminController],
  providers: [AdminService],
})
export class AdminModule {}
