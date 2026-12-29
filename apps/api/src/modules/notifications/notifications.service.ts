import { HttpStatus, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Types, type Model } from 'mongoose';
import { ERROR_CODES } from '@forge/shared';
import { AppError } from '../../common/app.error';
import type { TenantContext } from '../../common/tenant/tenant-context';
import {
  Notification,
  type NotificationDocument,
} from './schemas/notification.schema';

@Injectable()
export class NotificationsService {
  constructor(
    @InjectModel(Notification.name)
    private readonly notificationModel: Model<NotificationDocument>,
  ) {}

  async createForTenant(input: {
    tenantId: string;
    type: string;
    title: string;
    body?: string;
    resourceType?: string;
    resourceId?: string;
  }): Promise<void> {
    await this.notificationModel.create({
      tenantId: new Types.ObjectId(input.tenantId),
      type: input.type,
      title: input.title,
      body: input.body ?? '',
      resourceType: input.resourceType ?? null,
      resourceId: input.resourceId ?? null,
      readAt: null,
    });
  }

  async listForTenant(ctx: TenantContext, limit = 50) {
    const bounded = Math.min(Math.max(limit, 1), 100);
    const tenantObjectId = new Types.ObjectId(ctx.tenantId);
    const [items, unreadCount] = await Promise.all([
      this.notificationModel
        .find({ tenantId: tenantObjectId })
        .sort({ createdAt: -1 })
        .limit(bounded)
        .lean()
        .exec(),
      this.notificationModel
        .countDocuments({ tenantId: tenantObjectId, readAt: null })
        .exec(),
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
        createdAt: (n as unknown as { createdAt?: Date }).createdAt ?? null,
      })),
    };
  }

  async markRead(ctx: TenantContext, notificationId: string) {
    if (!Types.ObjectId.isValid(notificationId)) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 'Notification not found', HttpStatus.NOT_FOUND);
    }
    const updated = await this.notificationModel
      .findOneAndUpdate(
        {
          _id: new Types.ObjectId(notificationId),
          tenantId: new Types.ObjectId(ctx.tenantId),
        },
        { $set: { readAt: new Date() } },
        { returnDocument: 'after' },
      )
      .lean()
      .exec();

    if (!updated) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 'Notification not found', HttpStatus.NOT_FOUND);
    }
    return { id: updated._id.toString(), readAt: updated.readAt };
  }
}
