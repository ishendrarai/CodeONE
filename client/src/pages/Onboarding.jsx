import React, { useRef, useState } from 'react';
import { Info } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Alert } from '../components/primitives/alert';
import { Button } from '../components/primitives/button';
import CodeforcesVerificationDialog from '../components/profile/CodeforcesVerificationDialog';
import ManualImportCard from '../components/profile/ManualImportCard';
import PlatformSyncCard from '../components/profile/PlatformSyncCard';
import Badge from '../components/ui/Badge';
import Card from '../components/ui/Card';
import { useAuth } from '../context/AuthContext';
import {
  useLinkPlatformAccount,
  usePlatformAccounts,
  useRequestPlatformChallenge,
  useUnlinkPlatformAccount,
  useVerifyPlatformOwnership,
} from '../hooks/useProfile';
import { MANUAL_IMPORT_PLATFORMS } from '../services/submissionService';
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
  const request = useRequestPlatformChallenge();
  const verify = useVerifyPlatformOwnership();

  const [verification, setVerification] = useState(null);
  const [notice, setNotice] = useState('');
  const [unlinkId, setUnlinkId] = useState(null);
  const [linkingPlatform, setLinkingPlatform] = useState(null);
  const [importOpen, setImportOpen] = useState(false);
  const importButton = useRef(null);

  const accountsByPlatform = new Map(
    (accounts.data || []).map((account) => [account.platformName, account])
  );

  function handleLink(platform, username) {
    setNotice('');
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
      },
    });
  }

  const syncedAccounts = SUPPORTED_PLATFORMS.map(({ id }) => accountsByPlatform.get(id)).filter(Boolean);
  const totalSolvedAcrossPlatforms = syncedAccounts.reduce(
    (sum, acc) => sum + (typeof acc.solvedCount === 'number' ? acc.solvedCount : 0),
    0
  );

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Connected platforms</h1>
          <p className="text-sm text-ink-secondary">
            Link your public coding handles, verify ownership, and trigger live synchronization across platforms.
          </p>
        </div>
        {syncedAccounts.length > 0 && (
          <div className="rounded-lg border border-app-border bg-app-card px-4 py-2 text-right">
            <p className="text-[11px] uppercase tracking-wide text-ink-secondary">Synced solved total</p>
            <p className="font-mono text-lg font-bold text-ink">{totalSolvedAcrossPlatforms}</p>
          </div>
        )}
      </header>

      <div className="flex items-start gap-2.5 rounded-lg border border-accent-border bg-accent-subtle p-3 text-sm text-ink-secondary">
        <Info size={17} aria-hidden className="mt-0.5 shrink-0 text-accent" />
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
      </div>

      <Card hover={false} className="space-y-3 p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold">Manual import</h2>
          <Button ref={importButton} variant="outline" onClick={() => setImportOpen(true)}>
            Import submissions
          </Button>
        </div>
        <ul className="divide-y divide-app-border text-sm">
          {MANUAL_IMPORT_PLATFORMS.map(({ id, name }) => (
            <li key={id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
              <strong>{name}</strong>
              <Badge>Manual export only</Badge>
            </li>
          ))}
        </ul>
      </Card>

      <Link to="/dashboard" className="inline-block text-sm font-medium text-accent hover:underline">
        Go to dashboard
      </Link>

      {importOpen && (
        <ManualImportCard onClose={() => {
          setImportOpen(false);
          importButton.current?.focus();
        }} />
      )}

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
    </div>
  );
}
