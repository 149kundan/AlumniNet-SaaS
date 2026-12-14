import mongoose from 'mongoose';
import {
  MEMBERSHIP_STATUSES,
  NOTIFICATION_TYPES,
  type ConversationThreadDto,
  type DirectMessageDto,
  type SendMessageInput,
  type StartThreadInput,
} from '@alumninet/shared';
import { AppError } from '../../core/errors/AppError.js';
import { emitDirectMessage } from '../../infra/socket.js';
import { UserModel } from '../users/user.model.js';
import { createNotification } from '../notifications/notification.service.js';
import {
  ConversationModel,
  DirectMessageModel,
  type DirectMessageDocument,
} from './messaging.model.js';

function buildParticipantKey(userA: string, userB: string): string {
  return [userA, userB].sort().join(':');
}

function mapMessage(
  doc: DirectMessageDocument,
  senderNameMap: Map<string, string>,
): DirectMessageDto {
  const senderId = String(doc.senderId);
  return {
    id: String(doc._id),
    threadId: String(doc.threadId),
    senderId,
    senderName: senderNameMap.get(senderId) ?? 'Member',
    body: doc.body,
    readBy: doc.readBy.map((id) => String(id)),
    createdAt: doc.createdAt.toISOString(),
  };
}

export async function listUserThreads(userId: string): Promise<ConversationThreadDto[]> {
  const userObjectId = new mongoose.Types.ObjectId(userId);
  const threads = await ConversationModel.find({ participants: userObjectId }).sort({
    lastMessageAt: -1,
  });

  if (threads.length === 0) return [];

  const otherUserIds = threads
    .map((t) => t.participants.find((p) => String(p) !== userId))
    .filter((id): id is mongoose.Types.ObjectId => Boolean(id));

  const users = await UserModel.find({ _id: { $in: otherUserIds } }).select(
    'role profile.fullName profile.headline profile.company',
  );
  const userMap = new Map(users.map((u) => [String(u._id), u]));

  const results: ConversationThreadDto[] = [];
  for (const thread of threads) {
    const otherId = thread.participants.find((p) => String(p) !== userId);
    if (!otherId) continue;
    const otherUser = userMap.get(String(otherId));
    if (!otherUser) continue;

    const unreadCount = await DirectMessageModel.countDocuments({
      threadId: thread._id,
      senderId: { $ne: userObjectId },
      readBy: { $ne: userObjectId },
    });

    results.push({
      id: String(thread._id),
      participant: {
        id: String(otherUser._id),
        fullName: otherUser.profile.fullName,
        role: otherUser.role,
        headline: otherUser.profile.headline,
        company: otherUser.profile.company,
      },
      lastMessagePreview: thread.lastMessagePreview,
      lastMessageAt: thread.lastMessageAt.toISOString(),
      unreadCount,
    });
  }

  return results;
}

export async function startOrGetThread(params: {
  tenantId: string;
  userId: string;
  input: StartThreadInput;
}): Promise<{ threadId: string }> {
  const { tenantId, userId, input } = params;

  if (userId === input.recipientId) {
    throw AppError.badRequest('You cannot message yourself');
  }
  if (!mongoose.Types.ObjectId.isValid(input.recipientId)) {
    throw AppError.badRequest('Invalid recipient ID');
  }

  const recipient = await UserModel.findOne({
    _id: new mongoose.Types.ObjectId(input.recipientId),
    membershipStatus: MEMBERSHIP_STATUSES.ACTIVE,
    deletedAt: null,
  }).select('profile.fullName');

  if (!recipient) {
    throw AppError.notFound('Recipient not found in this institution');
  }

  const participantKey = buildParticipantKey(userId, input.recipientId);

  let thread = await ConversationModel.findOne({ participantKey });
  if (!thread) {
    thread = await ConversationModel.create({
      tenantId: new mongoose.Types.ObjectId(tenantId),
      participants: [new mongoose.Types.ObjectId(userId), new mongoose.Types.ObjectId(input.recipientId)],
      participantKey,
      lastMessageAt: new Date(),
    });
  }

  if (input.initialMessage) {
    await sendMessageToThread({
      tenantId,
      userId,
      threadId: String(thread._id),
      input: { body: input.initialMessage },
    });
  }

  return { threadId: String(thread._id) };
}

export async function getThreadMessages(
  userId: string,
  threadId: string,
): Promise<DirectMessageDto[]> {
  if (!mongoose.Types.ObjectId.isValid(threadId)) {
    throw AppError.badRequest('Invalid thread ID');
  }

  const userObjectId = new mongoose.Types.ObjectId(userId);
  const thread = await ConversationModel.findOne({
    _id: new mongoose.Types.ObjectId(threadId),
    participants: userObjectId,
  });

  if (!thread) {
    throw AppError.notFound('Conversation not found');
  }

  await DirectMessageModel.updateMany(
    {
      threadId: thread._id,
      senderId: { $ne: userObjectId },
      readBy: { $ne: userObjectId },
    },
    { $addToSet: { readBy: userObjectId } },
  );

  const [messages, participants] = await Promise.all([
    DirectMessageModel.find({ threadId: thread._id }).sort({ createdAt: 1 }).limit(100),
    UserModel.find({ _id: { $in: thread.participants } }).select('profile.fullName'),
  ]);

  const senderNameMap = new Map(participants.map((u) => [String(u._id), u.profile.fullName]));
  return messages.map((m) => mapMessage(m, senderNameMap));
}

export async function sendMessageToThread(params: {
  tenantId: string;
  userId: string;
  threadId: string;
  input: SendMessageInput;
}): Promise<DirectMessageDto> {
  const { tenantId, userId, threadId, input } = params;

  if (!mongoose.Types.ObjectId.isValid(threadId)) {
    throw AppError.badRequest('Invalid thread ID');
  }

  const userObjectId = new mongoose.Types.ObjectId(userId);
  const thread = await ConversationModel.findOne({
    _id: new mongoose.Types.ObjectId(threadId),
    participants: userObjectId,
  });

  if (!thread) {
    throw AppError.notFound('Conversation not found');
  }

  const recipientId = thread.participants.find((p) => String(p) !== userId);
  if (!recipientId) {
    throw AppError.badRequest('Thread recipient missing');
  }

  const sender = await UserModel.findById(userObjectId).select('profile.fullName');
  const senderName = sender?.profile.fullName ?? 'Member';

  const message = await DirectMessageModel.create({
    tenantId: new mongoose.Types.ObjectId(tenantId),
    threadId: thread._id,
    senderId: userObjectId,
    body: input.body,
    readBy: [userObjectId],
  });

  thread.lastMessagePreview = input.body.slice(0, 140);
  thread.lastMessageAt = message.createdAt;
  await thread.save();

  const dto: DirectMessageDto = {
    id: String(message._id),
    threadId: String(thread._id),
    senderId: userId,
    senderName,
    body: message.body,
    readBy: [userId],
    createdAt: message.createdAt.toISOString(),
  };

  emitDirectMessage(tenantId, String(recipientId), dto);

  await createNotification({
    tenantId,
    userId: String(recipientId),
    type: NOTIFICATION_TYPES.NEW_MESSAGE,
    title: `New message from ${senderName}`,
    body: input.body.slice(0, 120),
    link: `/app/messages?thread=${String(thread._id)}`,
  });

  return dto;
}