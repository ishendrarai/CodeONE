import api from './api';

export async function getCoachConversations(signal) {
  const { data } = await api.get('/coach/conversations', { signal });
  return data.data.conversations;
}

export async function createCoachConversation(title) {
  const { data } = await api.post('/coach/conversations', { title });
  return data.data;
}

export async function getCoachConversation(conversationId, signal) {
  const { data } = await api.get(`/coach/conversations/${conversationId}`, { signal });
  return data.data;
}

export async function sendCoachMessage(conversationId, content) {
  const { data } = await api.post(`/coach/conversations/${conversationId}/messages`, { content });
  return data.data;
}

export function getCoachApiError(error, fallback) {
  return error?.response?.data?.error?.message || fallback;
}
