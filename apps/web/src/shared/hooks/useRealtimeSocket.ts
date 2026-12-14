import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { io, type Socket } from 'socket.io-client';
import type { DirectMessageDto, NotificationDto } from '@alumninet/shared';
import { useAuth } from '@/app/providers/AuthProvider';
import { getAccessToken } from '@/shared/api/httpClient';

const API_BASE_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:4000/api/v1';
const SOCKET_ORIGIN = API_BASE_URL.replace(/\/api\/v1\/?$/, '');

export function useRealtimeSocket(): void {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!user) return;
    const token = getAccessToken();
    if (!token) return;

    const socket: Socket = io(SOCKET_ORIGIN, {
      auth: { token },
      withCredentials: true,
      transports: ['websocket', 'polling'],
    });

    socket.on('message:new', (msg: DirectMessageDto) => {
      void queryClient.invalidateQueries({ queryKey: ['messages', 'threads'] });
      void queryClient.invalidateQueries({
        queryKey: ['messages', 'thread', msg.threadId],
      });
    });

    socket.on('notification:new', (_notif: NotificationDto) => {
      void queryClient.invalidateQueries({ queryKey: ['notifications'] });
    });

    return () => {
      socket.disconnect();
    };
  }, [user, queryClient]);
}