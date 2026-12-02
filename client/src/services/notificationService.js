import api from './api';

export async function fetchNotifications(params = {}) {
  const { data } = await api.get('/notifications', { params });
  return {
    notifications: data.data,
    unreadCount: data.unreadCount,
    total: data.total,
  };
}

export async function markNotificationAsRead(notificationId) {
  const { data } = await api.patch(`/notifications/${notificationId}/read`);
  return data;
}

export async function markAllNotificationsAsRead() {
  const { data } = await api.patch('/notifications/read-all');
  return data.data;
}
