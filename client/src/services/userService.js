/**
 * src/services/userService.js
 * Layer: Frontend / Service Layer
 * Responsibility: API communication for profile retrieval, settings updates, and linked platform accounts.
 * Interaction: Invoked by useProfile and useAuth custom hooks.
 */

import api from './api';

export async function getCurrentUserProfile(signal) {
  const { data } = await api.get('/users/me', { signal });
  return data.data;
}

export async function updateUserProfile(updates) {
  const { data } = await api.patch('/users/me', updates);
  return data.data;
}

export async function getLinkedPlatformAccounts(signal) {
  const { data } = await api.get('/platform-accounts', { signal });
  return data.data;
}

export async function linkPlatformAccount(platform, username) {
  const { data } = await api.post('/platform-accounts', { platform, username });
  return data.data;
}

export async function verifyPlatformOwnership(accountId, verificationCode) {
  const { data } = await api.post(`/platform-accounts/${accountId}/verify`, { action: 'verify', verificationCode });
  return data.data;
}

export async function unlinkPlatformAccount(accountId) {
  const { data } = await api.delete(`/platform-accounts/${accountId}`);
  return data.data;
}


export async function requestPlatformChallenge(accountId) {
  const { data } = await api.post(`/platform-accounts/${accountId}/verify`, { action: 'initiate' });
  return data.data;
}

export async function startPlatformSync(accountId) {
  const { data } = await api.post(`/sync/platform-accounts/${accountId}`);
  return data.data;
}

export async function getPlatformSyncLogs(accountId, signal) {
  const { data } = await api.get('/sync/logs', {
    params: { platformAccountId: accountId },
    signal,
  });
  return data.data;
}

export function getUserApiError(error, fallback) {
  const apiError = error?.response?.data?.error;
  const detail = apiError?.details?.[0];
  return detail?.issue || (typeof detail === 'string' ? detail : null) || apiError?.message || fallback;
}
