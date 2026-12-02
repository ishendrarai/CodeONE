import React from 'react';
import { CheckCircle2, Clock, RefreshCw, ShieldAlert } from 'lucide-react';
import { Button } from '../primitives/button';
import { Input } from '../primitives/input';
import Badge from '../ui/Badge';
import Card from '../ui/Card';
import { usePlatformSync } from '../../hooks/usePlatformSync';
import { getUserApiError } from '../../services/userService';

const SYNC_STATUS_MESSAGES = {
  pending: 'Sync queued.',
  running: 'Sync in progress…',
  success: 'Sync completed successfully.',
  partial: 'Sync completed with partial data.',
  failed: 'Sync failed.',
  rate_limited: 'Sync paused by the platform rate limit.',
};

function getVerificationBadge(account) {
  if (!account) {
    return { variant: 'neutral', label: 'Not connected' };
  }
  switch (account.verificationStatus) {
    case 'verified':
      return { variant: 'success', label: 'Verified' };
    case 'pending':
      return { variant: 'warning', label: 'Pending check' };
    case 'failed':
      return { variant: 'danger', label: 'Verification failed' };
    default:
      return { variant: 'warning', label: 'Unverified' };
  }
}

function SyncControls({ account }) {
  const { logs, start, active } = usePlatformSync(account.id);
  const job = logs.data;
  const isFailure = job?.status === 'failed' || job?.status === 'rate_limited';

  return (
    <div className="space-y-2 rounded-lg border border-app-border bg-app-bg p-3 sm:p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button
          className="gap-2"
          variant="outline"
          disabled={active || start.isPending || logs.isPending}
          onClick={() => start.mutate()}
        >
          <RefreshCw size={15} aria-hidden className={active || start.isPending ? 'animate-spin' : ''} />
          {start.isPending ? 'Starting sync…' : 'Sync now'}
        </Button>
        <p className="flex items-center gap-1.5 text-xs text-ink-secondary">
          <Clock size={13} aria-hidden />
          <span>
            Last sync: {account.lastSynced ? new Date(account.lastSynced).toLocaleString() : 'Never'}
          </span>
        </p>
      </div>

      {logs.isPending && (
        <p role="status" className="text-xs text-ink-secondary">Checking sync status…</p>
      )}

      {job && (
        <div
          role={isFailure ? 'alert' : 'status'}
          className={`flex flex-wrap items-center justify-between gap-2 text-xs ${
            isFailure ? 'text-red-600' : 'text-ink-secondary'
          }`}
        >
          <span>
            {SYNC_STATUS_MESSAGES[job.status] || `Status: ${job.status}`}
            {job.errorMessage ? ` ${job.errorMessage}` : ''}
          </span>
          {typeof job.recordsFetched === 'number' && !active && !isFailure && (
            <span className="font-mono text-ink">
              {job.recordsFetched} {job.recordsFetched === 1 ? 'record' : 'records'} synced
            </span>
          )}
        </div>
      )}

      {start.isError && !active && (
        <p role="alert" className="text-xs text-red-600">
          {getUserApiError(start.error, 'Could not start synchronization.')}
        </p>
      )}

      {logs.isError && (
        <div className="flex flex-wrap items-center gap-2">
          <p role="alert" className="text-xs text-red-600">
            {getUserApiError(logs.error, 'Could not check sync status.')}
          </p>
          <Button
            variant="ghost"
            size="sm"
            disabled={logs.isFetching}
            onClick={() => logs.refetch()}
          >
            Retry status check
          </Button>
        </div>
      )}
    </div>
  );
}

export default function PlatformSyncCard({
  platform,
  account,
  isLinking,
  linkError,
  unlinkId,
  isUnlinking,
  unlinkError,
  onLink,
  onRequestChallenge,
  onStartUnlink,
  onCancelUnlink,
  onConfirmUnlink,
}) {
  const statusBadge = getVerificationBadge(account);
  const solvedCount = typeof account?.solvedCount === 'number' ? account.solvedCount : 0;

  function handleSubmit(event) {
    event.preventDefault();
    const handleValue = new FormData(event.currentTarget).get('handle')?.trim();
    if (!handleValue) return;
    onLink(platform.id, handleValue);
  }

  return (
    <Card hover={false} className="flex flex-col justify-between space-y-4 p-5 sm:p-6">
      <div className="space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-semibold text-ink">{platform.name}</h2>
              <Badge variant={platform.id} size="xs">{platform.apiTierLabel}</Badge>
            </div>
            <p className="text-xs text-ink-secondary">{platform.description}</p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge variant={statusBadge.variant}>{statusBadge.label}</Badge>
            {account && platform.partialData && (
              <Badge variant="neutral" size="xs">Partial data</Badge>
            )}
          </div>
        </div>

        {account ? (
          <div className="space-y-3 border-t border-app-border pt-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="rounded-lg border border-app-border bg-app-bg px-3 py-2">
                <p className="text-[11px] uppercase tracking-wide text-ink-secondary">Handle</p>
                <p className="truncate font-mono text-sm font-medium text-ink">@{account.username}</p>
                {(account.rank || account.rating != null) && (
                  <p className="truncate text-xs text-ink-secondary">
                    {[account.rating != null ? `${account.rating} rating` : null, account.rank]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                )}
              </div>

              <div className="rounded-lg border border-app-border bg-app-bg px-3 py-2">
                <p className="text-[11px] uppercase tracking-wide text-ink-secondary">Solved count</p>
                <p className="flex items-center gap-1.5 font-mono text-sm font-semibold text-ink">
                  <CheckCircle2 size={14} aria-hidden className="text-verdict-ac" />
                  <span>{solvedCount} solved</span>
                </p>
              </div>

              <div className="rounded-lg border border-app-border bg-app-bg px-3 py-2">
                <p className="text-[11px] uppercase tracking-wide text-ink-secondary">Last synced</p>
                <p className="text-sm font-medium text-ink">
                  {account.lastSynced ? new Date(account.lastSynced).toLocaleString() : 'Never'}
                </p>
              </div>
            </div>

            {platform.requiresChallenge && account.verificationStatus !== 'verified' && (
              <div className="flex flex-wrap items-center gap-3">
                <Button variant="outline" onClick={() => onRequestChallenge(account)}>
                  Begin ownership check
                </Button>
                <span className="flex items-center gap-1 text-xs text-ink-secondary">
                  <ShieldAlert size={14} aria-hidden />
                  Verify ownership to enable syncing
                </span>
              </div>
            )}

            {account.verificationStatus === 'verified' && account.isActive && (
              <SyncControls account={account} />
            )}

            {unlinkId === account.id ? (
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <p className="text-sm text-ink-secondary">Disconnect @{account.username}?</p>
                <Button variant="outline" onClick={onCancelUnlink} disabled={isUnlinking}>
                  Cancel
                </Button>
                <Button
                  variant="destructive"
                  disabled={isUnlinking}
                  onClick={() => onConfirmUnlink(account.id)}
                >
                  {isUnlinking ? 'Disconnecting…' : 'Disconnect account'}
                </Button>
              </div>
            ) : (
              <Button variant="ghost" className="px-0" onClick={() => onStartUnlink(account.id)}>
                Disconnect
              </Button>
            )}

            {unlinkId === account.id && unlinkError && (
              <p role="alert" className="text-sm text-red-600">
                {getUserApiError(unlinkError, 'Could not disconnect this account.')}
              </p>
            )}
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-3 border-t border-app-border pt-4">
            <label htmlFor={`${platform.id}-handle`} className="block text-sm font-medium">
              {platform.inputLabel}
            </label>
            <div className="flex flex-col gap-2 sm:flex-row">
              <Input
                id={`${platform.id}-handle`}
                name="handle"
                autoComplete="off"
                spellCheck={false}
                placeholder={platform.placeholder}
                required
                minLength={platform.minLength}
                maxLength={platform.maxLength}
                pattern={platform.pattern}
                disabled={isLinking}
                aria-describedby={`${platform.id}-handle-help`}
              />
              <Button type="submit" disabled={isLinking} className="shrink-0">
                {isLinking ? 'Connecting…' : platform.submitLabel}
              </Button>
            </div>
            <p id={`${platform.id}-handle-help`} className="text-xs text-ink-secondary">
              {platform.helpText}
            </p>
            {linkError && (
              <p role="alert" className="text-sm text-red-600">
                {getUserApiError(linkError, 'Could not add your handle.')}
              </p>
            )}
          </form>
        )}
      </div>
    </Card>
  );
}
