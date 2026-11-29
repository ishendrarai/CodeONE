import React, { useEffect, useRef, useState } from 'react';
import { Copy, X } from 'lucide-react';
import { Button } from '../primitives/button';

export default function CodeforcesVerificationDialog({
  isOpen,
  onClose,
  account,
  challenge,
  onRequest,
  onVerify,
  isRequesting,
  isVerifying,
  error,
}) {
  const dialogRef = useRef(null);
  const [copyStatus, setCopyStatus] = useState('');
  const code = challenge?.challengeCode;
  const busy = isRequesting || isVerifying;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!isOpen) return;
    dialog.showModal();
    return () => dialog.close();
  }, [isOpen]);

  useEffect(() => setCopyStatus(''), [code]);

  async function copyCode() {
    try {
      await navigator.clipboard.writeText(code);
      setCopyStatus('Code copied.');
    } catch {
      setCopyStatus('Select and copy the code manually.');
    }
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="ownership-title"
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) onClose();
      }}
      className="fixed inset-0 m-auto h-fit max-h-[90vh] w-[calc(100%-2rem)] max-w-lg overflow-auto rounded-card border border-app-border bg-app-card text-ink shadow-modal backdrop:bg-slate-950/50"
    >
      <div className="flex items-center justify-between gap-4 border-b border-app-border px-5 py-4">
        <h2 id="ownership-title" className="font-semibold">Verify handle ownership</h2>
        <Button variant="ghost" size="icon" onClick={onClose} aria-label="Close verification" disabled={busy}>
          <X size={18} aria-hidden />
        </Button>
      </div>
      <div className="space-y-4 p-5 sm:p-6">
        {!code && !error && (
          <p role="status" className="text-sm text-ink-secondary">
            {isRequesting ? 'Requesting a verification code…' : 'A verification code is unavailable.'}
          </p>
        )}
        {code && (
          <>
            <p className="text-sm text-ink-secondary">
              Add this code to the First Name, Last Name, or Organization field in your Codeforces profile settings
              for <strong>@{account.username}</strong>. Save the profile, then verify here.
            </p>
            <div className="flex flex-wrap items-center gap-2 rounded-lg border border-app-border bg-app-bg p-3">
              <code className="min-w-0 flex-1 break-all text-sm">{code}</code>
              <Button variant="outline" size="sm" onClick={copyCode} className="gap-1.5" disabled={busy}>
                <Copy size={14} aria-hidden /> Copy code
              </Button>
            </div>
            {challenge.expiresAt && (
              <p className="text-xs text-ink-secondary">
                Expires at {new Date(challenge.expiresAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}.
              </p>
            )}
          </>
        )}
        {copyStatus && <p role="status" className="text-sm text-ink-secondary">{copyStatus}</p>}
        {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
        <div className="flex flex-wrap justify-end gap-2">
          {onRequest && (
            <Button variant="outline" onClick={onRequest} disabled={busy}>
              {isRequesting ? 'Requesting code…' : 'Get a new code'}
            </Button>
          )}
          {code && (
            <Button onClick={() => onVerify(code)} disabled={busy}>
              {isVerifying ? 'Verifying…' : 'Verify profile'}
            </Button>
          )}
        </div>
      </div>
    </dialog>
  );
}
