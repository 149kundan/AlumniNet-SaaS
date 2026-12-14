import type { Server as HttpServer } from 'node:http';
import { Server as SocketIOServer } from 'socket.io';
import type { DirectMessageDto, NotificationDto } from '@alumninet/shared';
import { env } from '../config/env.js';
import { logger } from '../core/logger/logger.js';
import { verifyAccessToken } from '../core/security/jwt.js';

let io: SocketIOServer | null = null;

function userRoom(tenantId: string, userId: string): string {
  return `tenant:${tenantId}:user:${userId}`;
}

export function initSocketServer(httpServer: HttpServer): SocketIOServer {
  const allowedOrigins = env.CLIENT_ORIGIN_ALLOWLIST.split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  io = new SocketIOServer(httpServer, {
    cors: {
      origin: allowedOrigins,
      credentials: true,
    },
  });

  io.use((socket, next) => {
    try {
      const token =
        typeof socket.handshake.auth?.token === 'string'
          ? socket.handshake.auth.token
          : undefined;
      if (!token) {
        return next(new Error('Authentication token required'));
      }

      const decoded = verifyAccessToken(token);
      if (!decoded.sub || !decoded.tenantId) {
        return next(new Error('Invalid token claims'));
      }

      socket.data.userId = decoded.sub;
      socket.data.tenantId = decoded.tenantId;
      return next();
    } catch {
      return next(new Error('Invalid or expired socket token'));
    }
  });

  io.on('connection', (socket) => {
    const { tenantId, userId } = socket.data as { tenantId: string; userId: string };
    socket.join(userRoom(tenantId, userId));
    logger.debug({ tenantId, userId, socketId: socket.id }, 'Socket client connected');
  });

  return io;
}

export function emitDirectMessage(
  tenantId: string,
  recipientUserId: string,
  message: DirectMessageDto,
): void {
  if (!io) return;
  io.to(userRoom(tenantId, recipientUserId)).emit('message:new', message);
}

export function emitNotification(
  tenantId: string,
  recipientUserId: string,
  notification: NotificationDto,
): void {
  if (!io) return;
  io.to(userRoom(tenantId, recipientUserId)).emit('notification:new', notification);
}