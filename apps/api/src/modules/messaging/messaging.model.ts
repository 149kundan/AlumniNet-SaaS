import mongoose, { Schema, type Document } from 'mongoose';
import { tenantIsolationPlugin } from '../../core/plugins/tenantIsolationPlugin.js';

export interface ConversationDocument extends Document {
  _id: mongoose.Types.ObjectId;
  tenantId: mongoose.Types.ObjectId;
  participants: mongoose.Types.ObjectId[];
  participantKey: string;
  lastMessagePreview?: string;
  lastMessageAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

const conversationSchema = new Schema<ConversationDocument>(
  {
    tenantId: { type: Schema.Types.ObjectId, ref: 'Tenant', required: true, index: true },
    participants: [{ type: Schema.Types.ObjectId, ref: 'User', required: true }],
    participantKey: { type: String, required: true },
    lastMessagePreview: { type: String, trim: true, maxlength: 200 },
    lastMessageAt: { type: Date, default: Date.now, index: true },
  },
  { timestamps: true },
);

conversationSchema.index({ tenantId: 1, participantKey: 1 }, { unique: true });
conversationSchema.index({ tenantId: 1, participants: 1, lastMessageAt: -1 });
conversationSchema.plugin(tenantIsolationPlugin);

export const ConversationModel = mongoose.model<ConversationDocument>(
  'Conversation',
  conversationSchema,
);

export interface DirectMessageDocument extends Document {
  _id: mongoose.Types.ObjectId;
  tenantId: mongoose.Types.ObjectId;
  threadId: mongoose.Types.ObjectId;
  senderId: mongoose.Types.ObjectId;
  body: string;
  readBy: mongoose.Types.ObjectId[];
  createdAt: Date;
  updatedAt: Date;
}

const directMessageSchema = new Schema<DirectMessageDocument>(
  {
    tenantId: { type: Schema.Types.ObjectId, ref: 'Tenant', required: true, index: true },
    threadId: { type: Schema.Types.ObjectId, ref: 'Conversation', required: true, index: true },
    senderId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    body: { type: String, required: true, trim: true, maxlength: 2000 },
    readBy: [{ type: Schema.Types.ObjectId, ref: 'User' }],
  },
  { timestamps: true },
);

directMessageSchema.index({ tenantId: 1, threadId: 1, createdAt: 1 });
directMessageSchema.plugin(tenantIsolationPlugin);

export const DirectMessageModel = mongoose.model<DirectMessageDocument>(
  'DirectMessage',
  directMessageSchema,
);