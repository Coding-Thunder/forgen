import { Controller, Get, Param, Patch, Query, UseGuards } from '@nestjs/common';
import type { TenantContext } from '../../common/tenant/tenant-context';
import {
  CurrentTenant,
  RequirePermissions,
} from '../../common/tenant/tenant.decorators';
import { TenantAuthGuard } from '../auth/guards/auth.guards';
import { PermissionsGuard } from '../rbac/guards/permissions.guard';
import { TenantContextGuard } from '../tenancy/guards/tenant-context.guard';
import { NotificationsService } from './notifications.service';

@Controller('notifications')
@UseGuards(TenantAuthGuard, TenantContextGuard, PermissionsGuard)
export class NotificationsController {
  constructor(private readonly notifications: NotificationsService) {}

  @Get()
  @RequirePermissions('tenant:read')
  list(@CurrentTenant() ctx: TenantContext, @Query('limit') limit?: string) {
    return this.notifications.listForTenant(ctx, limit ? Number(limit) : 50);
  }

  @Patch(':notificationId/read')
  @RequirePermissions('tenant:read')
  markRead(
    @CurrentTenant() ctx: TenantContext,
    @Param('notificationId') notificationId: string,
  ) {
    return this.notifications.markRead(ctx, notificationId);
  }
}
