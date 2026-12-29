import { HttpStatus, Inject, Injectable, Optional } from '@nestjs/common';
import { Types } from 'mongoose';
import {
  ERROR_CODES,
  LEAD_STATUSES,
  PRODUCT_STATUSES,
  PROJECT_STATUSES,
  type LeadStatus,
  type StorageProvider,
} from '@forge/shared';
import { AppError } from '../../common/app.error';
import { sha256Hex } from '../../common/crypto.util';
import { validateUploadedImage } from '../../common/image-validation.util';
import type { TenantContext } from '../../common/tenant/tenant-context';
import { EnvService } from '../../config/env.service';
import { STORAGE_PROVIDER } from '../../storage/storage.tokens';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { NotificationsService } from '../notifications/notifications.service';
import {
  LeadsRepository,
  ProductsRepository,
  ProjectsRepository,
  RoomsRepository,
} from './catalogue.repositories';
import type { UploadedImageInput } from './catalogue.service';
import type {
  CreateProjectDto,
  CreatePublicLeadDto,
  UpdateProjectDto,
} from './dto/catalogue.dto';

@Injectable()
export class CustomerFlowService {
  constructor(
    private readonly roomsRepo: RoomsRepository,
    private readonly projectsRepo: ProjectsRepository,
    private readonly leadsRepo: LeadsRepository,
    private readonly productsRepo: ProductsRepository,
    @Inject(STORAGE_PROVIDER) private readonly storage: StorageProvider,
    private readonly env: EnvService,
    private readonly auditLogs: AuditLogsService,
    @Optional() private readonly notifications?: NotificationsService,
  ) {}

  private makePublicContext(tenantId: string): TenantContext {
    return {
      tenantId,
      userId: null,
      membershipId: null,
      roleId: null,
      roleName: 'public_customer',
      permissions: new Set(['rooms:write', 'catalogue:read']),
      authSource: 'session',
    };
  }

  async uploadPublicRoom(
    tenantId: string,
    customerSessionToken: string,
    file: UploadedImageInput | undefined,
  ) {
    if (!customerSessionToken || customerSessionToken.length < 16) {
      throw new AppError(
        ERROR_CODES.BAD_REQUEST,
        'A valid customer session token is required',
        HttpStatus.BAD_REQUEST,
      );
    }

    const validated = validateUploadedImage(file?.buffer, this.env.all.MAX_UPLOAD_BYTES);
    const stored = await this.storage.putObject({
      tenantId,
      category: 'rooms',
      filenameHint: file?.originalname ?? 'room',
      mimeType: validated.mimeType,
      bytes: validated.bytes,
    });

    const ctx = this.makePublicContext(tenantId);
    const room = await this.roomsRepo.create(ctx, {
      customerSessionHash: sha256Hex(customerSessionToken),
      ownerUserId: null,
      storageKey: stored.key,
      mimeType: stored.mimeType,
      bytes: stored.bytes,
      checksumSha256: stored.checksumSha256,
      analysisCache: null,
    });

    return {
      id: room._id.toString(),
      mimeType: room.mimeType,
      bytes: room.bytes,
    };
  }

  async readPublicRoomBytes(
    tenantId: string,
    roomId: string,
    customerSessionToken: string,
  ) {
    const ctx = this.makePublicContext(tenantId);
    const room = await this.roomsRepo.findById(ctx, roomId);
    if (
      !room ||
      !room.customerSessionHash ||
      room.customerSessionHash !== sha256Hex(customerSessionToken)
    ) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 'Room photo not found', HttpStatus.NOT_FOUND);
    }
    return this.storage.getObject(tenantId, room.storageKey);
  }

  async listRooms(ctx: TenantContext) {
    const rooms = await this.roomsRepo.findMany(ctx, {}, { sort: { createdAt: -1 } });
    return rooms.map((r) => ({
      id: r._id.toString(),
      mimeType: r.mimeType,
      bytes: r.bytes,
      createdAt: (r as unknown as { createdAt?: Date }).createdAt ?? null,
    }));
  }

  async deleteProject(ctx: TenantContext, projectId: string, requestId?: string) {
    const deleted = await this.projectsRepo.deleteById(ctx, projectId);
    if (!deleted) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 'Project not found', HttpStatus.NOT_FOUND);
    }
    await this.auditLogs.recordTenantAction(ctx, {
      action: 'project.deleted',
      resourceType: 'project',
      resourceId: projectId,
      requestId,
    });
    return { deleted: true, id: projectId };
  }

  async readTenantRoomBytes(ctx: TenantContext, roomId: string) {
    const room = await this.roomsRepo.findById(ctx, roomId);
    if (!room) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 'Room photo not found', HttpStatus.NOT_FOUND);
    }
    return this.storage.getObject(ctx.tenantId, room.storageKey);
  }

  async createProject(ctx: TenantContext, dto: CreateProjectDto, requestId?: string) {
    let roomObjectId: Types.ObjectId | null = null;
    if (dto.roomId) {
      const room = await this.roomsRepo.findById(ctx, dto.roomId);
      if (!room) {
        throw new AppError(ERROR_CODES.NOT_FOUND, 'Room not found in this tenant', HttpStatus.NOT_FOUND);
      }
      roomObjectId = room._id;
    }

    const productIds = await this.verifyTenantProductIds(ctx, dto.productIds ?? [], false);
    const created = await this.projectsRepo.create(ctx, {
      name: dto.name.trim(),
      roomId: roomObjectId,
      productIds,
      ownerUserId: ctx.userId ? new Types.ObjectId(ctx.userId) : null,
      status: PROJECT_STATUSES.ACTIVE,
      notes: dto.notes?.trim() ?? '',
    });

    await this.auditLogs.recordTenantAction(ctx, {
      action: 'project.created',
      resourceType: 'project',
      resourceId: created._id.toString(),
      requestId,
    });

    return {
      id: created._id.toString(),
      name: created.name,
      roomId: created.roomId ? created.roomId.toString() : null,
      productIds: created.productIds.map((id) => id.toString()),
      status: created.status,
      notes: created.notes,
    };
  }

  async listProjects(ctx: TenantContext) {
    const items = await this.projectsRepo.findMany(ctx, {}, { sort: { createdAt: -1 } });
    return items.map((p) => ({
      id: p._id.toString(),
      name: p.name,
      roomId: p.roomId ? p.roomId.toString() : null,
      productIds: p.productIds.map((id) => id.toString()),
      status: p.status,
      notes: p.notes,
    }));
  }

  async updateProject(ctx: TenantContext, projectId: string, dto: UpdateProjectDto) {
    const updates: Record<string, unknown> = {};
    if (dto.name !== undefined) updates.name = dto.name.trim();
    if (dto.status !== undefined) updates.status = dto.status;
    if (dto.notes !== undefined) updates.notes = dto.notes.trim();

    const updated = await this.projectsRepo.updateById(ctx, projectId, { $set: updates });
    if (!updated) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 'Project not found', HttpStatus.NOT_FOUND);
    }
    return {
      id: updated._id.toString(),
      name: updated.name,
      status: updated.status,
      notes: updated.notes,
    };
  }

  async submitPublicLead(
    tenantId: string,
    dto: CreatePublicLeadDto,
    customerSessionToken?: string,
  ) {
    const ctx = this.makePublicContext(tenantId);

    let roomObjectId: Types.ObjectId | null = null;
    if (dto.roomId) {
      const room = await this.roomsRepo.findById(ctx, dto.roomId);
      if (!room) {
        throw new AppError(ERROR_CODES.FORBIDDEN, 'Referenced room is invalid', HttpStatus.FORBIDDEN);
      }
      if (
        customerSessionToken &&
        room.customerSessionHash &&
        room.customerSessionHash !== sha256Hex(customerSessionToken)
      ) {
        throw new AppError(ERROR_CODES.FORBIDDEN, 'Referenced room is invalid', HttpStatus.FORBIDDEN);
      }
      roomObjectId = room._id;
    }

    const productIds = await this.verifyTenantProductIds(ctx, dto.productIds ?? [], true);

    const created = await this.leadsRepo.create(ctx, {
      projectId: null,
      roomId: roomObjectId,
      productIds,
      customerName: dto.customerName.trim(),
      customerEmail: dto.customerEmail.trim().toLowerCase(),
      customerPhone: dto.customerPhone?.trim() || null,
      message: dto.message?.trim() ?? '',
      status: LEAD_STATUSES.NEW,
    });

    if (this.notifications) {
      await this.notifications.createForTenant({
        tenantId,
        type: 'lead.created',
        title: `New enquiry from ${created.customerName}`,
        body: created.customerEmail,
        resourceType: 'lead',
        resourceId: created._id.toString(),
      });
    }

    return {
      id: created._id.toString(),
      status: created.status,
    };
  }

  async listLeads(ctx: TenantContext, status?: LeadStatus) {
    const filter: Record<string, unknown> = status ? { status } : {};
    const items = await this.leadsRepo.findMany(ctx, filter, { sort: { createdAt: -1 } });
    return items.map((l) => ({
      id: l._id.toString(),
      customerName: l.customerName,
      customerEmail: l.customerEmail,
      customerPhone: l.customerPhone,
      message: l.message,
      roomId: l.roomId ? l.roomId.toString() : null,
      productIds: l.productIds.map((id) => id.toString()),
      status: l.status,
      createdAt: (l as unknown as { createdAt?: Date }).createdAt ?? null,
    }));
  }

  async updateLeadStatus(
    ctx: TenantContext,
    leadId: string,
    status: LeadStatus,
    requestId?: string,
  ) {
    const updated = await this.leadsRepo.updateById(ctx, leadId, { $set: { status } });
    if (!updated) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 'Lead not found', HttpStatus.NOT_FOUND);
    }

    await this.auditLogs.recordTenantAction(ctx, {
      action: 'lead.status_updated',
      resourceType: 'lead',
      resourceId: leadId,
      metadata: { status },
      requestId,
    });

    return { id: updated._id.toString(), status: updated.status };
  }

  private async verifyTenantProductIds(
    ctx: TenantContext,
    rawIds: string[],
    requireActive: boolean,
  ): Promise<Types.ObjectId[]> {
    const unique = [...new Set(rawIds.filter(Boolean))];
    const verified: Types.ObjectId[] = [];

    for (const id of unique) {
      const product = await this.productsRepo.findById(ctx, id);
      if (!product || (requireActive && product.status !== PRODUCT_STATUSES.ACTIVE)) {
        throw new AppError(
          ERROR_CODES.FORBIDDEN,
          'Referenced product is not available for this tenant',
          HttpStatus.FORBIDDEN,
        );
      }
      verified.push(product._id);
    }
    return verified;
  }
}
