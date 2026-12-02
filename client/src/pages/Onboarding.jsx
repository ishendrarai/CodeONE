import React, { useState } from 'react';
import { Info } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Alert } from '../components/primitives/alert';
import { Button } from '../components/primitives/button';
<<<<<<< Updated upstream
import CodeforcesVerificationDialog from '../components/profile/CodeforcesVerificationDialog';
import PlatformSyncCard from '../components/profile/PlatformSyncCard';
=======
import { Input } from '../components/primitives/input';
>>>>>>> Stashed changes
import Badge from '../components/ui/Badge';
import Card from '../components/ui/Card';
import { useAuth } from '../context/AuthContext';
import {
<<<<<<< Updated upstream
  useLinkPlatformAccount,
  usePlatformAccounts,
  useRequestPlatformChallenge,
  useUnlinkPlatformAccount,
  useVerifyPlatformOwnership,
=======
  useLinkPlatformAccount, usePlatformAccounts, useUnlinkPlatformAccount,
>>>>>>> Stashed changes
} from '../hooks/useProfile';
import { getUserApiError } from '../services/userService';

const SUPPORTED_PLATFORMS = [
  {
    id: 'codeforces',
    name: 'Codeforces',
    apiTierLabel: 'Official API',
    description: 'Syncs submissions, problem tags, rating history, and contest participation after ownership verification.',
    requiresChallenge: true,
    partialData: false,
    inputLabel: 'Public Codeforces handle',
    submitLabel: 'Add handle',
    placeholder: 'e.g. tourist',
    minLength: 3,
    maxLength: 24,
    pattern: '[a-zA-Z0-9_.\\-]+',
    helpText: 'Use 3–24 characters. Letters, numbers, dots, hyphens, and underscores are allowed.',
  },
  {
    id: 'atcoder',
    name: 'AtCoder',
    apiTierLabel: 'AtCoder Problems API',
    description: 'Syncs submission history and AC counts via AtCoder Problems (contest rating history unavailable).',
    requiresChallenge: false,
    partialData: true,
    inputLabel: 'Public AtCoder handle',
    submitLabel: 'Connect AtCoder',
    placeholder: 'e.g. chokudai',
    minLength: 2,
    maxLength: 32,
    pattern: '[a-zA-Z0-9_]+',
    helpText: 'Use 2–32 characters (letters, numbers, and underscores). Verified via public handle lookup.',
  },
  {
    id: 'codewars',
    name: 'Codewars',
    apiTierLabel: 'Official v1 API',
    description: 'Syncs completed katas, rank, and honor score (failed attempts and ratings omitted).',
    requiresChallenge: false,
    partialData: true,
    inputLabel: 'Public Codewars handle',
    submitLabel: 'Connect Codewars',
    placeholder: 'e.g. g964',
    minLength: 2,
    maxLength: 64,
    pattern: '[a-zA-Z0-9_.\\-]+',
    helpText: 'Use 2–64 characters. Letters, numbers, dots, hyphens, and underscores are allowed.',
  },
];

export default function Onboarding() {
  const { user } = useAuth();
  const accounts = usePlatformAccounts(user.id);
  const link = useLinkPlatformAccount();
  const unlink = useUnlinkPlatformAccount();
<<<<<<< Updated upstream

  const [verification, setVerification] = useState(null);
=======
>>>>>>> Stashed changes
  const [notice, setNotice] = useState('');
  const [unlinkId, setUnlinkId] = useState(null);
  const [linkingPlatform, setLinkingPlatform] = useState(null);

  const accountsByPlatform = new Map(
    (accounts.data || []).map((account) => [account.platformName, account])
  );

  function handleLink(platform, username) {
    setNotice('');
<<<<<<< Updated upstream
    setLinkingPlatform(platform);
    link.reset();
    link.mutate(
      { platform, username },
      {
        onSuccess: ({ account, verification: challenge, verified }) => {
          setLinkingPlatform(null);
          if (challenge) {
            setNotice(`${platform === 'codeforces' ? 'Codeforces' : platform} handle added.`);
            setVerification({ account, challenge });
          } else if (verified) {
            const label = SUPPORTED_PLATFORMS.find((p) => p.id === platform)?.name || platform;
            setNotice(`${label} handle connected and verified.`);
          }
        },
        onError: () => {
          setLinkingPlatform(platform);
        },
      }
    );
  }

  function requestChallenge(account) {
    request.reset();
    verify.reset();
    setNotice('');
    setVerification((current) => (current?.account.id === account.id ? current : { account }));
    request.mutate(account.id, {
      onSuccess: ({ account: updatedAccount, verification: challenge }) => {
        setVerification({ account: updatedAccount, challenge });
      },
    });
  }

  function confirmVerification(verificationCode) {
    request.reset();
    verify.mutate(
      { accountId: verification.account.id, verificationCode },
      {
        onSuccess: ({ verified }) => {
          if (!verified) return;
          setNotice('Handle verified successfully.');
          setVerification(null);
        },
      }
    );
  }

  function handleConfirmUnlink(accountId) {
    setNotice('');
    unlink.mutate(accountId, {
      onSuccess: () => {
        setUnlinkId(null);
        setNotice('Account disconnected.');
=======
    link.mutate({ platform: 'codeforces', username }, {
      onSuccess: () => {
        setNotice('Codeforces handle linked.');
>>>>>>> Stashed changes
      },
    });
  }

  const totalSolvedAcrossPlatforms = (accounts.data || []).reduce(
    (sum, acc) => sum + (typeof acc.solvedCount === 'number' ? acc.solvedCount : 0),
    0
  );

  return (
    <div className="space-y-6">
<<<<<<< Updated upstream
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Connected platforms</h1>
          <p className="text-sm text-ink-secondary">
            Link your public coding handles, verify ownership, and trigger live synchronization across platforms.
          </p>
        </div>
        {accounts.data && accounts.data.length > 0 && (
          <div className="rounded-lg border border-app-border bg-app-card px-4 py-2 text-right">
            <p className="text-[11px] uppercase tracking-wide text-ink-secondary">Synced solved total</p>
            <p className="font-mono text-lg font-bold text-ink">{totalSolvedAcrossPlatforms}</p>
          </div>
        )}
=======
      <header className="space-y-2">
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Connected platforms</h1>
        <p className="text-sm text-ink-secondary">Link your public coding handle and sync your activity.</p>
>>>>>>> Stashed changes
      </header>

      <div className="flex items-start gap-2.5 rounded-lg border border-accent-border bg-accent-subtle p-3 text-sm text-ink-secondary">
        <Info size={17} aria-hidden className="mt-0.5 shrink-0 text-accent" />
<<<<<<< Updated upstream
        <p>
          CodeONE connects only via approved public APIs and never requests platform passwords or session cookies.
        </p>
      </div>

      {notice && <p role="status" className="text-sm font-medium text-ink">{notice}</p>}

      {accounts.isPending && (
        <p role="status" className="text-sm text-ink-secondary">Loading connected accounts…</p>
      )}

      {accounts.isError && (
        <Card hover={false} className="space-y-3 p-5">
          <Alert variant="destructive">
            {getUserApiError(accounts.error, 'Could not load connected accounts.')}
          </Alert>
          <Button variant="outline" onClick={() => accounts.refetch()}>Retry</Button>
        </Card>
      )}

      <div className="space-y-4">
        {SUPPORTED_PLATFORMS.map((platform) => (
          <PlatformSyncCard
            key={platform.id}
            platform={platform}
            account={accountsByPlatform.get(platform.id) || null}
            isLinking={link.isPending && linkingPlatform === platform.id}
            linkError={link.isError && linkingPlatform === platform.id ? link.error : null}
            unlinkId={unlinkId}
            isUnlinking={unlink.isPending}
            unlinkError={unlink.isError ? unlink.error : null}
            onLink={handleLink}
            onRequestChallenge={requestChallenge}
            onStartUnlink={(id) => {
              unlink.reset();
              setUnlinkId(id);
            }}
            onCancelUnlink={() => setUnlinkId(null)}
            onConfirmUnlink={handleConfirmUnlink}
          />
        ))}
=======
        <p>Codeforces sync imports public submissions, contest history, and ratings from your linked handle.</p>
>>>>>>> Stashed changes
      </div>

      <Card hover={false} className="space-y-3 p-5 sm:p-6">
        <h2 className="font-semibold">Restricted platforms (manual import)</h2>
        <ul className="divide-y divide-app-border text-sm">
          <li className="flex flex-wrap items-center justify-between gap-2 py-2.5">
            <strong>LeetCode</strong>
            <Badge>Manual export only</Badge>
          </li>
          <li className="flex flex-wrap items-center justify-between gap-2 py-2.5">
            <strong>CodeChef</strong>
            <Badge>Manual export only</Badge>
          </li>
        </ul>
      </Card>

<<<<<<< Updated upstream
      <Link to="/dashboard" className="inline-block text-sm font-medium text-accent hover:underline">
        Go to dashboard
      </Link>

      {verification && (
        <CodeforcesVerificationDialog
          isOpen
          account={verification.account}
          challenge={verification.challenge}
          isRequesting={request.isPending}
          isVerifying={verify.isPending}
          onRequest={() => requestChallenge(verification.account)}
          onVerify={confirmVerification}
          onClose={() => {
            setVerification(null);
            request.reset();
            verify.reset();
          }}
          error={
            verify.isError
              ? getUserApiError(verify.error, 'Verification failed. Try again.')
              : request.isError
                ? getUserApiError(request.error, 'Could not request a verification code.')
                : ''
          }
        />
      )}
=======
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
              <Badge variant="success">Linked</Badge>
            </div>
            {account.platformName === 'codeforces' && account.isActive && (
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
>>>>>>> Stashed changes
    </div>
  );
}
