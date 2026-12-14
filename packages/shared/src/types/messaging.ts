export const NOTIFICATION_TYPES = {
  NEW_MESSAGE: 'NEW_MESSAGE',
  MENTORSHIP_REQUEST: 'MENTORSHIP_REQUEST',
  MENTORSHIP_ACCEPTED: 'MENTORSHIP_ACCEPTED',
  JOB_APPLICATION: 'JOB_APPLICATION',
  SYSTEM: 'SYSTEM',
} as const;

export type NotificationType = (typeof NOTIFICATION_TYPES)[keyof typeof NOTIFICATION_TYPES];

export interface ThreadParticipantSummary {
  id: string;
  fullName: string;
  role: string;
  headline?: string;
  company?: string;
}

export interface ConversationThreadDto {
  id: string;
  participant: ThreadParticipantSummary;
  lastMessagePreview?: string;
  lastMessageAt: string;
  unreadCount: number;
}

export interface DirectMessageDto {
  id: string;
  threadId: string;
  senderId: string;
  senderName: string;
  body: string;
  readBy: string[];
  createdAt: string;
}

export interface NotificationDto {
  id: string;
  type: NotificationType;
  title: string;
  body: string;
  link?: string;
  isRead: boolean;
  createdAt: string;
}