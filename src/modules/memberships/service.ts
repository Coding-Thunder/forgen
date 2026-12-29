import { Types } from 'mongoose';
import {
  ERROR_CODES,
  MEMBERSHIP_STATUSES,
  type MembershipStatus,
} from '@forge/shared';
import { recordTenantAction } from '@/modules/audit/service';
import { getUserModel } from '@/modules/auth/user.model';
import { findTenantRoleById } from '@/modules/rbac/service';
import { connectMongo } from '@/server/database/mongo';
import {
  BaseTenantScopedRepository,
  type TenantContext,
} from '@/server/repositories/base';
import { AppError } from '@/server/security/app-error';
import { getMembershipModel, type IMembership } from './model';

const membershipsRepo = new BaseTenantScopedRepository<IMembership>(getMembershipModel);

export async function listMembers(ctx: TenantContext) {
  await connectMongo();
  const members = await membershipsRepo.findMany(ctx, {}, { sort: { createdAt: 1 } });
  const userIds = members.map((m) => m.userId);
  const users = await getUserModel()
    .find({ _id: { $in: userIds } }, { name: 1, email: 1 })
    .lean()
    .exec();
  const userMap = new Map(users.map((u) => [u._id.toString(), u]));
  return members.map((m) => {
    const user = userMap.get(m.userId.toString());
    return {
      id: m._id.toString(),
      tenantId: m.tenantId.toString(),
      userId: m.userId.toString(),
      name: user?.name ?? null,
      email: user?.email ?? null,
      roleId: m.roleId.toString(),
      status: m.status,
    };
  });
}

export async function addMember(
  ctx: TenantContext,
  input: { email: string; roleId: string },
  requestId?: string,
) {
  await connectMongo();
  const role = await findTenantRoleById(ctx.tenantId, input.roleId);
  if (!role) {
    throw new AppError(ERROR_CODES.FORBIDDEN, 'Role does not belong to this tenant', 403);
  }
  const user = await getUserModel()
    .findOne({ email: input.email.trim().toLowerCase() })
    .lean()
    .exec();
  if (!user) {
    throw new AppError(ERROR_CODES.NOT_FOUND, 'No user found with this email', 404);
  }
  const existing = await membershipsRepo.findOne(ctx, { userId: user._id });
  if (existing) {
    throw new AppError(ERROR_CODES.CONFLICT, 'User is already a member of this workspace', 409);
  }
  const created = await membershipsRepo.create(ctx, {
    userId: user._id,
    roleId: role._id,
    status: MEMBERSHIP_STATUSES.ACTIVE,
    invitedByUserId: ctx.userId ? new Types.ObjectId(ctx.userId) : null,
  });
  await recordTenantAction(ctx, {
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

export async function updateMember(
  ctx: TenantContext,
  memberId: string,
  input: { roleId?: string; status?: MembershipStatus },
  requestId?: string,
) {
  await connectMongo();
  const existing = await membershipsRepo.findById(ctx, memberId);
  if (!existing) throw new AppError(ERROR_CODES.NOT_FOUND, 'Member not found', 404);

  const currentRole = await findTenantRoleById(ctx.tenantId, existing.roleId.toString());
  const isRemovingOwner =
    currentRole?.name === 'owner' &&
    ((input.status && input.status !== MEMBERSHIP_STATUSES.ACTIVE) ||
      (input.roleId && input.roleId !== existing.roleId.toString()));

  if (isRemovingOwner) {
    const ownerCount = await membershipsRepo.count(ctx, {
      roleId: existing.roleId,
      status: MEMBERSHIP_STATUSES.ACTIVE,
    });
    if (ownerCount <= 1) {
      throw new AppError(
        ERROR_CODES.LAST_OWNER_PROTECTED,
        'Cannot demote or disable the last active owner',
        409,
      );
    }
  }

  const updates: Record<string, unknown> = {};
  if (input.roleId) {
    const nextRole = await findTenantRoleById(ctx.tenantId, input.roleId);
    if (!nextRole) {
      throw new AppError(ERROR_CODES.FORBIDDEN, 'Role does not belong to this tenant', 403);
    }
    updates.roleId = nextRole._id;
  }
  if (input.status) updates.status = input.status;

  const updated = await membershipsRepo.updateById(ctx, memberId, { $set: updates });
  if (!updated) throw new AppError(ERROR_CODES.NOT_FOUND, 'Member not found', 404);

  await recordTenantAction(ctx, {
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
