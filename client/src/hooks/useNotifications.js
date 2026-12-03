import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  fetchNotifications,
  markAllNotificationsAsRead,
  markNotificationAsRead,
} from '../services/notificationService';

export function useNotifications() {
  return useQuery({
    queryKey: ['notifications'],
    queryFn: () => fetchNotifications({ limit: 50 }),
    staleTime: 30 * 1000,
    refetchInterval: 60 * 1000,
  });
}

function updateNotifications(queryClient, updater) {
  const previous = queryClient.getQueryData(['notifications']);
  if (previous) queryClient.setQueryData(['notifications'], updater(previous));
  return previous;
}

export function useMarkNotificationAsRead() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (notificationId) => markNotificationAsRead(notificationId),
    onMutate: async (notificationId) => {
      await queryClient.cancelQueries({ queryKey: ['notifications'] });
      const previous = updateNotifications(queryClient, (data) => {
        const notification = data.notifications.find((item) => item.id === notificationId);
        if (!notification || notification.readAt) return data;
        return {
          ...data,
          notifications: data.notifications.map((item) =>
            item.id === notificationId ? { ...item, readAt: new Date().toISOString() } : item,
          ),
          unreadCount: Math.max(data.unreadCount - 1, 0),
        };
      });
      return { previous };
    },
    onError: (_error, _notificationId, context) => {
      if (context?.previous) queryClient.setQueryData(['notifications'], context.previous);
    },
  });
}

export function useMarkAllNotificationsAsRead() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: markAllNotificationsAsRead,
    onMutate: async () => {
      await queryClient.cancelQueries({ queryKey: ['notifications'] });
      const previous = updateNotifications(queryClient, (data) => ({
        ...data,
        notifications: data.notifications.map((item) => ({
          ...item,
          readAt: item.readAt || new Date().toISOString(),
        })),
        unreadCount: 0,
      }));
      return { previous };
    },
    onError: (_error, _variables, context) => {
      if (context?.previous) queryClient.setQueryData(['notifications'], context.previous);
    },
  });
}
