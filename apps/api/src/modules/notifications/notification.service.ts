import mongoose from 'mongoose';
import type { NotificationDto, NotificationType } from '@alumninet/shared';
import { emitNotification } from '../../infra/socket.js';
import { NotificationModel, type NotificationDocument } from './notification.model.js';

function mapNotification(doc: NotificationDocument): NotificationDto {
  return {
    id: String(doc._id),
    type: doc.type,
    title: doc.title,
    body: doc.body,
    link: doc.link,
    isRead: doc.isRead,
    createdAt: doc.createdAt.toISOString(),
  };
}

export async function createNotification(input: {
  tenantId: string;
  userId: string;
  type: NotificationType;
  title: string;
  body: string;
  link?: string;
}): Promise<NotificationDto> {
  const created = await NotificationModel.create({
    tenantId: new mongoose.Types.ObjectId(input.tenantId),
    userId: new mongoose.Types.ObjectId(input.userId),
    type: input.type,
    title: input.title,
    body: input.body,
    link: input.link,
    isRead: false,
  });

  const dto = mapNotification(created);
  emitNotification(input.tenantId, input.userId, dto);
  return dto;
}

export async function listUserNotifications(userId: string): Promise<{
  items: NotificationDto[];
  unreadCount: number;
}> {
  const userObjectId = new mongoose.Types.ObjectId(userId);
  const [docs, unreadCount] = await Promise.all([
    NotificationModel.find({ userId: userObjectId }).sort({ createdAt: -1 }).limit(25),
    NotificationModel.countDocuments({ userId: userObjectId, isRead: false }),
  ]);

  return {
    items: docs.map(mapNotification),
    unreadCount,
  };
}

export async function markNotificationRead(userId: string, notificationId: string): Promise<void> {
  if (!mongoose.Types.ObjectId.isValid(notificationId)) return;
  await NotificationModel.updateOne(
    { _id: new mongoose.Types.ObjectId(notificationId), userId: new mongoose.Types.ObjectId(userId) },
    { $set: { isRead: true } },
  );
}

export async function markAllNotificationsRead(userId: string): Promise<void> {
  await NotificationModel.updateMany(
    { userId: new mongoose.Types.ObjectId(userId), isRead: false },
    { $set: { isRead: true } },
  );
}