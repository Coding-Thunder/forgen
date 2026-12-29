import { Global, Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { DatabaseModule } from '../../database/database.module';
import { ApiKeysRepository } from '../api-keys/api-keys.repository';
import { ApiKeysService } from '../api-keys/api-keys.service';
import { ApiKey, ApiKeySchema } from '../api-keys/schemas/api-key.schema';
import { AuditLogsModule } from '../audit-logs/audit-logs.module';
import { AuthModule } from '../auth/auth.module';
import { User, UserSchema } from '../auth/schemas/user.schema';
import { MembershipsRepository } from '../memberships/memberships.repository';
import { MembershipsService } from '../memberships/memberships.service';
import {
  Membership,
  MembershipSchema,
} from '../memberships/schemas/membership.schema';
import { RbacModule } from '../rbac/rbac.module';
import { Tenant, TenantSchema } from '../tenants/schemas/tenant.schema';
import { TenantsService } from '../tenants/tenants.service';
import { TenantContextGuard } from './guards/tenant-context.guard';
import {
  ApiKeysController,
  AuditLogsController,
  MembersController,
  PublicTenantsController,
  RolesController,
  TenantsController,
} from './tenancy.controllers';

@Global()
@Module({
  imports: [
    DatabaseModule,
    AuthModule,
    RbacModule,
    AuditLogsModule,
    MongooseModule.forFeature([
      { name: Tenant.name, schema: TenantSchema },
      { name: Membership.name, schema: MembershipSchema },
      { name: ApiKey.name, schema: ApiKeySchema },
      { name: User.name, schema: UserSchema },
    ]),
  ],
  controllers: [
    PublicTenantsController,
    TenantsController,
    RolesController,
    MembersController,
    ApiKeysController,
    AuditLogsController,
  ],
  providers: [
    TenantsService,
    MembershipsRepository,
    MembershipsService,
    ApiKeysRepository,
    ApiKeysService,
    TenantContextGuard,
  ],
  exports: [
    MongooseModule,
    TenantsService,
    MembershipsService,
    ApiKeysService,
    TenantContextGuard,
    RbacModule,
  ],
})
export class TenancyModule {}
