import { Controller, Get, UseGuards } from '@nestjs/common';
import type { TenantContext } from '../../common/tenant/tenant-context';
import {
  CurrentTenant,
  RequirePermissions,
} from '../../common/tenant/tenant.decorators';
import { TenantAuthGuard } from '../auth/guards/auth.guards';
import { PermissionsGuard } from '../rbac/guards/permissions.guard';
import { TenantContextGuard } from '../tenancy/guards/tenant-context.guard';
import { CreditsService } from './credits.service';

@Controller('credits')
@UseGuards(TenantAuthGuard, TenantContextGuard, PermissionsGuard)
export class CreditsController {
  constructor(private readonly credits: CreditsService) {}

  @Get()
  @RequirePermissions('credits:read')
  getSummary(@CurrentTenant() ctx: TenantContext) {
    return this.credits.getSummary(ctx);
  }
}
