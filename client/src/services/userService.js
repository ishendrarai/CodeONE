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

export async function getActiveSessions(signal) {
  const { data } = await api.get('/users/me/sessions', { signal });
  return data.data.sessions;
}

export async function revokeActiveSession(sessionId) {
  const { data } = await api.delete(`/users/me/sessions/${sessionId}`);
  return data.data;
}

export async function revokeOtherSessions() {
  const { data } = await api.delete('/users/me/sessions');
  return data.data;
}

export async function getSecurityActivity({ page = 1, limit = 20, signal } = {}) {
  const { data } = await api.get('/users/me/security-activity', {
    params: { page, limit },
    signal,
  });
  return data.data;
}

export async function exportUserData(format) {
  const { data } = await api.get('/users/me/export', {
    params: { format },
    responseType: 'blob',
  });
  return data;
}

export async function deleteUserAccount(confirmation) {
  const { data } = await api.delete('/users/me', { data: confirmation });
  return data;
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

export async function setupAuthenticator() {
  const { data } = await api.post('/users/me/authenticator/setup');
  return data.data;
}

export async function verifyAuthenticator({ setupToken, code }) {
  const { data } = await api.post('/users/me/authenticator/verify', { setupToken, code });
  return data.data;
}

export async function disableAuthenticator() {
  const { data } = await api.delete('/users/me/authenticator');
  return data.data;
}

export async function requestEmailTwoFactorChallenge(action) {
  const { data } = await api.post('/users/me/email-2fa/challenge', { action });
  return data.data;
}

export async function verifyEmailTwoFactorToggle({ challengeToken, code }) {
  const { data } = await api.post('/users/me/email-2fa/verify', { challengeToken, code });
  return data.data;
}

export async function requestPasswordChangeEmailCode() {
  const { data } = await api.post('/users/me/password/email-code');
  return data.data;
}

export async function changeUserPassword(payload) {
  const { data } = await api.post('/users/me/password', payload);
  return data.data;
}

export async function regenerateBackupCodes() {
  const { data } = await api.post('/users/me/backup-codes/regenerate');
  return data.data;
}
