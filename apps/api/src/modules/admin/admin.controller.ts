import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Put,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { Request } from 'express';
import { AdminAuthGuard } from '../auth/guards/auth.guards';
import { HealthService } from '../health/health.service';
import { AdminService } from './admin.service';
import {
  AdminGrantCreditsDto,
  CreatePlanDto,
  UpdateTenantStatusDto,
  UpsertCmsEntryDto,
  UpsertPlatformSettingDto,
} from './dto/admin.dto';

@Controller('admin')
@UseGuards(AdminAuthGuard)
export class AdminController {
  constructor(
    private readonly admin: AdminService,
    private readonly health: HealthService,
  ) {}

  @Get('overview')
  getOverview() {
    return this.admin.getOverview();
  }

  @Get('health')
  getHealth() {
    return this.health.getReady();
  }

  @Get('tenants')
  listTenants() {
    return this.admin.listTenants();
  }

  @Patch('tenants/:tenantId/status')
  updateTenantStatus(
    @Param('tenantId') tenantId: string,
    @Body() dto: UpdateTenantStatusDto,
    @Req() req: Request,
  ) {
    return this.admin.updateTenantStatus(
      req.authUser!.sub,
      tenantId,
      dto.status,
      req.requestId,
    );
  }

  @Post('tenants/:tenantId/credits/grant')
  grantCredits(
    @Param('tenantId') tenantId: string,
    @Body() dto: AdminGrantCreditsDto,
    @Req() req: Request,
  ) {
    return this.admin.grantTenantCredits(
      req.authUser!.sub,
      tenantId,
      dto,
      req.requestId,
    );
  }

  @Get('users')
  listUsers() {
    return this.admin.listUsers();
  }

  @Get('plans')
  listPlans() {
    return this.admin.listPlans();
  }

  @Post('plans')
  createPlan(@Body() dto: CreatePlanDto, @Req() req: Request) {
    return this.admin.createPlan(req.authUser!.sub, dto, req.requestId);
  }

  @Get('ai-usage')
  getAiUsage() {
    return this.admin.getAiUsage();
  }

  @Get('cms')
  listCms() {
    return this.admin.listCmsEntries();
  }

  @Put('cms')
  upsertCms(@Body() dto: UpsertCmsEntryDto, @Req() req: Request) {
    return this.admin.upsertCmsEntry(req.authUser!.sub, dto, req.requestId);
  }

  @Get('settings')
  listSettings() {
    return this.admin.listSettings();
  }

  @Put('settings')
  upsertSetting(@Body() dto: UpsertPlatformSettingDto, @Req() req: Request) {
    return this.admin.upsertSetting(req.authUser!.sub, dto, req.requestId);
  }

  @Get('audit-logs')
  listAuditLogs(@Query('limit') limit?: string) {
    return this.admin.listAuditLogs(limit ? Number(limit) : 100);
  }
}
