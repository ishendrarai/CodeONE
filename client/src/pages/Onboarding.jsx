import React, { useState } from 'react';
import { Info, RefreshCw } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Alert } from '../components/primitives/alert';
import { Button } from '../components/primitives/button';
import { Input } from '../components/primitives/input';
import CodeforcesVerificationDialog from '../components/profile/CodeforcesVerificationDialog';
import Badge from '../components/ui/Badge';
import Card from '../components/ui/Card';
import { useAuth } from '../context/AuthContext';
import {
  useLinkPlatformAccount, usePlatformAccounts, useRequestPlatformChallenge,
  useUnlinkPlatformAccount, useVerifyPlatformOwnership,
} from '../hooks/useProfile';
import { usePlatformSync } from '../hooks/usePlatformSync';
import { getUserApiError } from '../services/userService';

const syncMessages = {
  pending: 'Sync queued.',
  running: 'Sync in progress…',
  success: 'Sync completed successfully.',
  partial: 'Sync completed with partial data.',
  failed: 'Sync failed.',
  rate_limited: 'Sync paused by the platform rate limit.',
};

export default function Onboarding() {
  const { user } = useAuth();
  const accounts = usePlatformAccounts(user.id);
  const link = useLinkPlatformAccount();
  const request = useRequestPlatformChallenge();
  const verify = useVerifyPlatformOwnership();
  const unlink = useUnlinkPlatformAccount();
  const [verification, setVerification] = useState(null);
  const [notice, setNotice] = useState('');
  const [unlinkId, setUnlinkId] = useState(null);
  const codeforces = accounts.data?.find((account) => account.platformName === 'codeforces');

  function addHandle(event) {
    event.preventDefault();
    const username = new FormData(event.currentTarget).get('handle').trim();
    setNotice('');
    link.mutate({ platform: 'codeforces', username }, {
      onSuccess: ({ account, verification: challenge }) => {
        setNotice('Codeforces handle added.');
        setVerification({ account, challenge });
      },
    });
  }

  function requestChallenge(account) {
    request.reset();
    verify.reset();
    setNotice('');
    setVerification((current) => current?.account.id === account.id ? current : { account });
    request.mutate(account.id, {
      onSuccess: ({ account: updatedAccount, verification: challenge }) => {
        setVerification({ account: updatedAccount, challenge });
      },
    });
  }

  function confirmVerification(verificationCode) {
    request.reset();
    verify.mutate({ accountId: verification.account.id, verificationCode }, {
      onSuccess: ({ verified }) => {
        if (!verified) return;
        setNotice('Handle verified successfully.');
        setVerification(null);
      },
    });
  }

  return (
    <div className="space-y-6">
      <header className="space-y-2">
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Connected platforms</h1>
        <p className="text-sm text-ink-secondary">Link your public coding handle, verify ownership, and sync your activity.</p>
      </header>

      <div className="flex items-start gap-2.5 rounded-lg border border-accent-border bg-accent-subtle p-3 text-sm text-ink-secondary">
        <Info size={17} aria-hidden className="mt-0.5 shrink-0 text-accent" />
        <p>Codeforces sync imports public submissions, contest history, and ratings after ownership verification.</p>
      </div>

      <Card hover={false} className="space-y-3 p-5 sm:p-6">
        <h2 className="font-semibold">Platform capabilities</h2>
        <ul className="divide-y divide-app-border text-sm">
          <li className="flex flex-wrap items-center justify-between gap-2 py-3">
            <strong>Codeforces</strong>
            <Badge variant={codeforces?.verificationStatus === 'verified' ? 'success' : 'accent'}>
              {codeforces ? 'Handle linked' : 'Public API available'}
            </Badge>
          </li>
          <li className="flex flex-wrap items-center justify-between gap-2 py-3">
            <strong>LeetCode</strong><Badge>Unavailable</Badge>
          </li>
          <li className="flex flex-wrap items-center justify-between gap-2 py-3">
            <strong>CodeChef</strong><Badge>Unavailable</Badge>
          </li>
        </ul>
      </Card>

      <Card hover={false} className="space-y-4 p-5 sm:p-6">
        <h2 className="font-semibold">Platform accounts</h2>
        {notice && <p role="status" className="text-sm text-ink">{notice}</p>}
        {accounts.isPending && <p role="status" className="text-sm text-ink-secondary">Loading connected accounts…</p>}
        {accounts.isError && (
          <div className="space-y-2">
            <Alert variant="destructive">{getUserApiError(accounts.error, 'Could not load connected accounts.')}</Alert>
            <Button variant="outline" onClick={() => accounts.refetch()}>Retry</Button>
          </div>
        )}
        {accounts.data?.map((account) => (
          <div key={account.id} className="space-y-4 border-t border-app-border pt-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0 space-y-1">
                <h3 className="font-semibold">{account.platformName === 'codeforces' ? 'Codeforces' : account.platformName}</h3>
                <p className="break-all text-sm text-ink-secondary">@{account.username}</p>
              </div>
              <Badge variant={account.verificationStatus === 'verified' ? 'success' : 'warning'} className="capitalize">
                {account.verificationStatus === 'failed' ? 'Verification failed' : account.verificationStatus}
              </Badge>
            </div>
            {account.platformName === 'codeforces' && account.verificationStatus !== 'verified' && (
              <Button className="mr-3" variant="outline" onClick={() => requestChallenge(account)}>Begin ownership check</Button>
            )}
            {account.platformName === 'codeforces' && account.verificationStatus === 'verified' && account.isActive && (
              <SyncControls account={account} />
            )}
            {unlinkId === account.id ? (
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-sm text-ink-secondary">Disconnect @{account.username}?</p>
                <Button variant="outline" onClick={() => setUnlinkId(null)} disabled={unlink.isPending}>Cancel</Button>
                <Button variant="destructive" disabled={unlink.isPending} onClick={() => {
                  setNotice('');
                  unlink.mutate(account.id, { onSuccess: () => {
                    setUnlinkId(null);
                    setNotice('Account disconnected.');
                  } });
                }}>
                  {unlink.isPending ? 'Disconnecting…' : 'Disconnect account'}
                </Button>
              </div>
            ) : (
              <Button variant="ghost" className="px-0" onClick={() => { unlink.reset(); setUnlinkId(account.id); }}>Disconnect</Button>
            )}
            {unlinkId === account.id && unlink.isError && (
              <p role="alert" className="text-sm text-red-600">{getUserApiError(unlink.error, 'Could not disconnect this account.')}</p>
            )}
          </div>
        ))}
        {accounts.isSuccess && !codeforces && (
          <form onSubmit={addHandle} className="space-y-3">
            <h3 className="font-semibold">Codeforces connection</h3>
            <label htmlFor="platform-handle" className="block text-sm font-medium">Public Codeforces handle</label>
            <Input id="platform-handle" name="handle" autoComplete="off" spellCheck={false}
              required minLength={3} maxLength={24} pattern="[a-zA-Z0-9_.\-]+"
              disabled={link.isPending} aria-describedby="platform-handle-help"
            />
            <p id="platform-handle-help" className="text-xs text-ink-secondary">
              Use 3–24 characters. Letters, numbers, dots, hyphens, and underscores are allowed.
            </p>
            {link.isError && <p role="alert" className="text-sm text-red-600">{getUserApiError(link.error, 'Could not add your handle.')}</p>}
            <Button type="submit" disabled={link.isPending}>{link.isPending ? 'Adding handle…' : 'Add handle'}</Button>
          </form>
        )}
      </Card>

      <Link to="/dashboard" className="inline-block text-sm font-medium text-accent hover:underline">Go to dashboard</Link>

      {verification && (
        <CodeforcesVerificationDialog
          isOpen
          account={verification.account}
          challenge={verification.challenge}
          isRequesting={request.isPending}
          isVerifying={verify.isPending}
          onRequest={() => requestChallenge(verification.account)}
          onVerify={confirmVerification}
          onClose={() => { setVerification(null); request.reset(); verify.reset(); }}
          error={verify.isError ? getUserApiError(verify.error, 'Verification failed. Try again.')
            : request.isError ? getUserApiError(request.error, 'Could not request a verification code.') : ''}
        />
      )}
    </div>
  );
}

function SyncControls({ account }) {
  const { logs, start, active } = usePlatformSync(account.id);
  const job = logs.data;

  return (
    <div className="space-y-2 rounded-lg border border-app-border bg-app-bg p-3 sm:p-4">
      <div className="flex flex-wrap items-center gap-3">
        <Button className="gap-2" variant="outline" disabled={active || start.isPending || logs.isPending} onClick={() => start.mutate()}>
          <RefreshCw size={15} aria-hidden />
          {start.isPending ? 'Starting sync…' : 'Sync now'}
        </Button>
        <p className="text-sm text-ink-secondary">Last sync {account.lastSynced ? new Date(account.lastSynced).toLocaleString() : 'Never'}</p>
      </div>
      {logs.isPending && <p role="status" className="text-sm text-ink-secondary">Checking sync status…</p>}
      {job && (
        <p role={job.status === 'failed' || job.status === 'rate_limited' ? 'alert' : 'status'} className="text-sm text-ink-secondary">
          {syncMessages[job.status]} {job.errorMessage}
        </p>
      )}
      {start.isError && !active && <p role="alert" className="text-sm text-red-600">{getUserApiError(start.error, 'Could not start synchronization.')}</p>}
      {logs.isError && (
        <div className="flex flex-wrap items-center gap-2">
          <p role="alert" className="text-sm text-red-600">{getUserApiError(logs.error, 'Could not check sync status.')}</p>
          <Button variant="ghost" size="sm" disabled={logs.isFetching} onClick={() => logs.refetch()}>Retry status check</Button>
        </div>
      )}
    </div>
  );
}
