import mongoose, { Schema, type Document } from 'mongoose';
import { NOTIFICATION_TYPES, type NotificationType } from '@alumninet/shared';
import { tenantIsolationPlugin } from '../../core/plugins/tenantIsolationPlugin.js';

export interface NotificationDocument extends Document {
  _id: mongoose.Types.ObjectId;
  tenantId: mongoose.Types.ObjectId;
  userId: mongoose.Types.ObjectId;
  type: NotificationType;
  title: string;
  body: string;
  link?: string;
  isRead: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const notificationSchema = new Schema<NotificationDocument>(
  {
    tenantId: { type: Schema.Types.ObjectId, ref: 'Tenant', required: true, index: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    type: {
      type: String,
      enum: Object.values(NOTIFICATION_TYPES),
      default: NOTIFICATION_TYPES.SYSTEM,
      required: true,
    },
    title: { type: String, required: true, trim: true, maxlength: 160 },
    body: { type: String, required: true, trim: true, maxlength: 500 },
    link: { type: String, trim: true, maxlength: 250 },
    isRead: { type: Boolean, default: false, index: true },
  },
  { timestamps: true },
);

notificationSchema.index({ tenantId: 1, userId: 1, createdAt: -1 });
notificationSchema.plugin(tenantIsolationPlugin);

export const NotificationModel = mongoose.model<NotificationDocument>(
  'Notification',
  notificationSchema,
);