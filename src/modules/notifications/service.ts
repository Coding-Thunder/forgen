import { Types } from 'mongoose';
import { ERROR_CODES } from '@forge/shared';
import { connectMongo } from '@/server/database/mongo';
import type { TenantContext } from '@/server/repositories/base';
import { AppError } from '@/server/security/app-error';
import { getNotificationModel } from './model';

export async function createTenantNotification(input: {
  tenantId: string;
  type: string;
  title: string;
  body?: string;
  resourceType?: string;
  resourceId?: string;
}): Promise<void> {
  await connectMongo();
  await getNotificationModel().create({
    tenantId: new Types.ObjectId(input.tenantId),
    type: input.type,
    title: input.title,
    body: input.body ?? '',
    resourceType: input.resourceType ?? null,
    resourceId: input.resourceId ?? null,
    readAt: null,
  });
}

export async function listNotificationsForTenant(ctx: TenantContext, limit = 50) {
  await connectMongo();
  const bounded = Math.min(Math.max(limit, 1), 100);
  const tenantObjectId = new Types.ObjectId(ctx.tenantId);
  const [items, unreadCount] = await Promise.all([
    getNotificationModel()
      .find({ tenantId: tenantObjectId })
      .sort({ createdAt: -1 })
      .limit(bounded)
      .lean()
      .exec(),
    getNotificationModel().countDocuments({ tenantId: tenantObjectId, readAt: null }).exec(),
  ]);
  return {
    unreadCount,
    items: items.map((n) => ({
      id: n._id.toString(),
      type: n.type,
      title: n.title,
      body: n.body,
      resourceType: n.resourceType,
      resourceId: n.resourceId,
      readAt: n.readAt,
      createdAt: n.createdAt ?? null,
    })),
  };
}

export async function markNotificationRead(ctx: TenantContext, notificationId: string) {
  await connectMongo();
  if (!Types.ObjectId.isValid(notificationId)) {
    throw new AppError(ERROR_CODES.NOT_FOUND, 'Notification not found', 404);
  }
  const updated = await getNotificationModel()
    .findOneAndUpdate(
      { _id: new Types.ObjectId(notificationId), tenantId: new Types.ObjectId(ctx.tenantId) },
      { $set: { readAt: new Date() } },
      { returnDocument: 'after' },
    )
    .lean()
    .exec();
  if (!updated) throw new AppError(ERROR_CODES.NOT_FOUND, 'Notification not found', 404);
  return { id: updated._id.toString(), readAt: updated.readAt };
}
