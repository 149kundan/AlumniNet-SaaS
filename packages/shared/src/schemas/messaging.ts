import { z } from 'zod';

export const startThreadSchema = z.object({
  recipientId: z.string().min(1, 'Recipient is required'),
  initialMessage: z.string().trim().min(1, 'Message cannot be empty').max(2000).optional(),
});

export const sendMessageSchema = z.object({
  body: z.string().trim().min(1, 'Message cannot be empty').max(2000),
});

export type StartThreadInput = z.infer<typeof startThreadSchema>;
export type SendMessageInput = z.infer<typeof sendMessageSchema>;