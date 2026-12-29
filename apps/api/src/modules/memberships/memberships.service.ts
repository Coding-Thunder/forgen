import { HttpStatus, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Types, type Model } from 'mongoose';
import { ERROR_CODES, MEMBERSHIP_STATUSES } from '@forge/shared';
import { AppError } from '../../common/app.error';
import type { TenantContext } from '../../common/tenant/tenant-context';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { User, type UserDocument } from '../auth/schemas/user.schema';
import { RbacService } from '../rbac/rbac.service';
import type { AddMemberDto, UpdateMemberDto } from '../tenancy/dto/tenancy.dto';
import { MembershipsRepository } from './memberships.repository';

@Injectable()
export class MembershipsService {
  constructor(
    private readonly membershipsRepo: MembershipsRepository,
    @InjectModel(User.name) private readonly userModel: Model<UserDocument>,
    private readonly rbacService: RbacService,
    private readonly auditLogs: AuditLogsService,
  ) {}

  async listMembers(ctx: TenantContext) {
    const members = await this.membershipsRepo.findMany(ctx, {}, { sort: { createdAt: 1 } });
    return members.map((m) => ({
      id: m._id.toString(),
      tenantId: m.tenantId.toString(),
      userId: m.userId.toString(),
      roleId: m.roleId.toString(),
      status: m.status,
    }));
  }

  async addMember(ctx: TenantContext, dto: AddMemberDto, requestId?: string) {
    const role = await this.rbacService.findTenantRoleById(ctx.tenantId, dto.roleId);
    if (!role) {
      throw new AppError(
        ERROR_CODES.FORBIDDEN,
        'Role does not belong to this tenant',
        HttpStatus.FORBIDDEN,
      );
    }

    const user = await this.userModel
      .findOne({ email: dto.email.trim().toLowerCase() })
      .lean()
      .exec();
    if (!user) {
      throw new AppError(
        ERROR_CODES.NOT_FOUND,
        'No user found with this email',
        HttpStatus.NOT_FOUND,
      );
    }

    const existing = await this.membershipsRepo.findOne(ctx, { userId: user._id });
    if (existing) {
      throw new AppError(
        ERROR_CODES.CONFLICT,
        'User is already a member of this workspace',
        HttpStatus.CONFLICT,
      );
    }

    const created = await this.membershipsRepo.create(ctx, {
      userId: user._id,
      roleId: role._id,
      status: MEMBERSHIP_STATUSES.ACTIVE,
      invitedByUserId: ctx.userId ? new Types.ObjectId(ctx.userId) : null,
    });

    await this.auditLogs.recordTenantAction(ctx, {
      action: 'member.added',
      resourceType: 'membership',
      resourceId: created._id.toString(),
      metadata: { targetUserId: user._id.toString(), roleName: role.name },
      requestId,
    });

    return {
      id: created._id.toString(),
      tenantId: created.tenantId.toString(),
      userId: created.userId.toString(),
      roleId: created.roleId.toString(),
      status: created.status,
    };
  }

  async updateMember(
    ctx: TenantContext,
    memberId: string,
    dto: UpdateMemberDto,
    requestId?: string,
  ) {
    const existing = await this.membershipsRepo.findById(ctx, memberId);
    if (!existing) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 'Member not found', HttpStatus.NOT_FOUND);
    }

    const currentRole = await this.rbacService.findTenantRoleById(
      ctx.tenantId,
      existing.roleId.toString(),
    );

    const isRemovingOwner =
      currentRole?.name === 'owner' &&
      ((dto.status && dto.status !== MEMBERSHIP_STATUSES.ACTIVE) ||
        (dto.roleId && dto.roleId !== existing.roleId.toString()));

    if (isRemovingOwner) {
      const ownerCount = await this.membershipsRepo.count(ctx, {
        roleId: existing.roleId,
        status: MEMBERSHIP_STATUSES.ACTIVE,
      });
      if (ownerCount <= 1) {
        throw new AppError(
          ERROR_CODES.LAST_OWNER_PROTECTED,
          'Cannot demote or disable the last active owner',
          HttpStatus.CONFLICT,
        );
      }
    }

    const updates: Record<string, unknown> = {};
    if (dto.roleId) {
      const nextRole = await this.rbacService.findTenantRoleById(ctx.tenantId, dto.roleId);
      if (!nextRole) {
        throw new AppError(
          ERROR_CODES.FORBIDDEN,
          'Role does not belong to this tenant',
          HttpStatus.FORBIDDEN,
        );
      }
      updates.roleId = nextRole._id;
    }
    if (dto.status) {
      updates.status = dto.status;
    }

    const updated = await this.membershipsRepo.updateById(ctx, memberId, { $set: updates });
    if (!updated) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 'Member not found', HttpStatus.NOT_FOUND);
    }

    await this.auditLogs.recordTenantAction(ctx, {
      action: 'member.updated',
      resourceType: 'membership',
      resourceId: memberId,
      metadata: { status: updated.status, roleId: updated.roleId.toString() },
      requestId,
    });

    return {
      id: updated._id.toString(),
      tenantId: updated.tenantId.toString(),
      userId: updated.userId.toString(),
      roleId: updated.roleId.toString(),
      status: updated.status,
    };
  }
}
