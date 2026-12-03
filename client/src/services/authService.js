/**
 * src/services/authService.js
 * Layer: Frontend / Service Layer
 * Responsibility: API communication for authentication endpoints (register, login, logout, refresh).
 * Interaction: Invokes Axios client and coordinates with AuthContext and in-memory token store.
 */

import api, { setAccessToken } from './api';

export async function registerUser(credentials) {
  const { data } = await api.post('/auth/register', credentials);
  if (data.data?.accessToken) {
    setAccessToken(data.data.accessToken);
  }
  return data.data;
}

export async function loginUser(credentials) {
  const { data } = await api.post('/auth/login', credentials);
  if (data.data?.accessToken) {
    setAccessToken(data.data.accessToken);
  }
  return data.data;
}

export async function verifyTwoFactorCode({ challengeToken, code }) {
  const { data } = await api.post('/auth/verify-2fa', { challengeToken, code });
  if (data.data?.accessToken) {
    setAccessToken(data.data.accessToken);
  }
  return data.data;
}

export async function resendTwoFactorCode(challengeToken) {
  const { data } = await api.post('/auth/resend-2fa', { challengeToken });
  return data.data;
}

export async function logoutUser() {
  try {
    await api.post('/auth/logout');
  } finally {
    setAccessToken(null);
  }
}

export async function refreshSession() {
  const { data } = await api.post('/auth/refresh');
  if (data.data?.accessToken) {
    setAccessToken(data.data.accessToken);
  }
  return data.data;
}

export async function requestPasswordReset(email, turnstileToken) {
  const { data } = await api.post('/auth/forgot-password', {
    email,
    ...(turnstileToken ? { turnstileToken } : {}),
  });
  return data.data;
}

export async function resetPassword(token, password) {
  const { data } = await api.post('/auth/reset-password', { token, password });
  return data.data;
}
