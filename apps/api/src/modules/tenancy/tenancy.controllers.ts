import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { Request } from 'express';
import type { TenantContext } from '../../common/tenant/tenant-context';
import {
  CurrentTenant,
  RequirePermissions,
} from '../../common/tenant/tenant.decorators';
import { ApiKeysService } from '../api-keys/api-keys.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { TenantAuthGuard } from '../auth/guards/auth.guards';
import { MembershipsService } from '../memberships/memberships.service';
import { PermissionsGuard } from '../rbac/guards/permissions.guard';
import { RbacService } from '../rbac/rbac.service';
import { TenantsService } from '../tenants/tenants.service';
import {
  AddMemberDto,
  CreateApiKeyDto,
  CreateTenantDto,
  UpdateMemberDto,
  UpdateTenantDto,
} from './dto/tenancy.dto';
import { TenantContextGuard } from './guards/tenant-context.guard';

@Controller('public/tenants')
export class PublicTenantsController {
  constructor(private readonly tenantsService: TenantsService) {}

  @Get(':tenantSlug')
  getPublicTenant(@Param('tenantSlug') tenantSlug: string) {
    return this.tenantsService.getPublicTenantBySlug(tenantSlug);
  }
}

@Controller('tenants')
@UseGuards(TenantAuthGuard)
export class TenantsController {
  constructor(private readonly tenantsService: TenantsService) {}

  @Post()
  createTenant(@Body() dto: CreateTenantDto, @Req() req: Request) {
    return this.tenantsService.createTenantWithOwner(
      req.authUser!.sub,
      dto,
      req.requestId,
    );
  }

  @Get('mine')
  listMine(@Req() req: Request) {
    return this.tenantsService.listMyTenants(req.authUser!.sub);
  }

  @Get('current')
  @UseGuards(TenantContextGuard, PermissionsGuard)
  @RequirePermissions('tenant:read')
  getCurrent(@CurrentTenant() ctx: TenantContext) {
    return this.tenantsService.getCurrentTenant(ctx);
  }

  @Patch('current')
  @UseGuards(TenantContextGuard, PermissionsGuard)
  @RequirePermissions('tenant:update')
  updateCurrent(
    @CurrentTenant() ctx: TenantContext,
    @Body() dto: UpdateTenantDto,
    @Req() req: Request,
  ) {
    return this.tenantsService.updateCurrentTenant(ctx, dto, req.requestId);
  }
}

@Controller('roles')
@UseGuards(TenantAuthGuard, TenantContextGuard, PermissionsGuard)
export class RolesController {
  constructor(private readonly rbacService: RbacService) {}

  @Get()
  @RequirePermissions('members:read')
  listRoles(@CurrentTenant() ctx: TenantContext) {
    return this.rbacService.listTenantRoles(ctx);
  }
}

@Controller('members')
@UseGuards(TenantAuthGuard, TenantContextGuard, PermissionsGuard)
export class MembersController {
  constructor(private readonly membershipsService: MembershipsService) {}

  @Get()
  @RequirePermissions('members:read')
  listMembers(@CurrentTenant() ctx: TenantContext) {
    return this.membershipsService.listMembers(ctx);
  }

  @Post()
  @RequirePermissions('members:manage')
  addMember(
    @CurrentTenant() ctx: TenantContext,
    @Body() dto: AddMemberDto,
    @Req() req: Request,
  ) {
    return this.membershipsService.addMember(ctx, dto, req.requestId);
  }

  @Patch(':memberId')
  @RequirePermissions('members:manage')
  updateMember(
    @CurrentTenant() ctx: TenantContext,
    @Param('memberId') memberId: string,
    @Body() dto: UpdateMemberDto,
    @Req() req: Request,
  ) {
    return this.membershipsService.updateMember(ctx, memberId, dto, req.requestId);
  }
}

@Controller('api-keys')
@UseGuards(TenantAuthGuard, TenantContextGuard, PermissionsGuard)
export class ApiKeysController {
  constructor(private readonly apiKeysService: ApiKeysService) {}

  @Get()
  @RequirePermissions('api-keys:manage')
  listKeys(@CurrentTenant() ctx: TenantContext) {
    return this.apiKeysService.listKeys(ctx);
  }

  @Post()
  @RequirePermissions('api-keys:manage')
  createKey(
    @CurrentTenant() ctx: TenantContext,
    @Body() dto: CreateApiKeyDto,
    @Req() req: Request,
  ) {
    return this.apiKeysService.createKey(ctx, dto, req.requestId);
  }

  @Delete(':keyId')
  @RequirePermissions('api-keys:manage')
  revokeKey(
    @CurrentTenant() ctx: TenantContext,
    @Param('keyId') keyId: string,
    @Req() req: Request,
  ) {
    return this.apiKeysService.revokeKey(ctx, keyId, req.requestId);
  }
}

@Controller('audit-logs')
@UseGuards(TenantAuthGuard, TenantContextGuard, PermissionsGuard)
export class AuditLogsController {
  constructor(private readonly auditLogsService: AuditLogsService) {}

  @Get()
  @RequirePermissions('audit:read')
  listLogs(
    @CurrentTenant() ctx: TenantContext,
    @Query('limit') limit?: string,
    @Query('skip') skip?: string,
  ) {
    return this.auditLogsService.listForTenant(
      ctx,
      limit ? Number(limit) : 50,
      skip ? Number(skip) : 0,
    );
  }
}
