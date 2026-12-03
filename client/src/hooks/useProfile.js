/**
 * src/hooks/useProfile.js
 * Layer: Frontend / Custom Hooks (TanStack Query)
 * Responsibility: Manages user profile settings and platform account linking mutations.
 * Interaction: Invokes userService; invalidates query keys on account link/unlink.
 */

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  getCurrentUserProfile,
  updateUserProfile,
  getLinkedPlatformAccounts,
  linkPlatformAccount,
  verifyPlatformOwnership,
  unlinkPlatformAccount,
  requestPlatformChallenge,
} from '../services/userService';

export function useUserProfile(userId) {
  return useQuery({
    queryKey: ['users', 'me', userId],
    queryFn: ({ signal }) => getCurrentUserProfile(signal),
    staleTime: 10 * 60 * 1000,
  });
}

export function usePlatformAccounts(userId) {
  return useQuery({
    queryKey: ['platform-accounts', userId],
    queryFn: ({ signal }) => getLinkedPlatformAccounts(signal),
    staleTime: 5 * 60 * 1000,
  });
}

export function useLinkPlatformAccount() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ platform, username }) => linkPlatformAccount(platform, username),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['platform-accounts'] });
      queryClient.invalidateQueries({ queryKey: ['users', 'me'] });
    },
  });
}

export function useVerifyPlatformOwnership() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ accountId, verificationCode }) =>
      verifyPlatformOwnership(accountId, verificationCode),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['platform-accounts'] });
    },
    onError: () => queryClient.invalidateQueries({ queryKey: ['platform-accounts'] }),
  });
}

export function useUnlinkPlatformAccount() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (accountId) => unlinkPlatformAccount(accountId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['platform-accounts'] });
      queryClient.invalidateQueries({ queryKey: ['analytics'] });
    },
  });
}

export function useRequestPlatformChallenge() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: requestPlatformChallenge,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['platform-accounts'] }),
  });
}

export function useUpdateUserProfile(userId, onUpdate) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: updateUserProfile,
    onSuccess: async (profile, changes) => {
      const queryKey = ['users', 'me', userId];
      await queryClient.cancelQueries({ queryKey });
      queryClient.setQueryData(queryKey, profile);
      if (changes.settings?.timezone !== undefined) {
        queryClient.invalidateQueries({ queryKey: ['analytics'] });
      }
      onUpdate(profile);
    },
  });
}
