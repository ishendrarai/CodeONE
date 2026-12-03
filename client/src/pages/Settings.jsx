import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ChevronDown, ExternalLink } from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Alert } from '../components/primitives/alert';
import { Button } from '../components/primitives/button';
import { Input } from '../components/primitives/input';
import Modal from '../components/common/Modal';
import Card from '../components/ui/Card';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { useUpdateUserProfile, useUserProfile } from '../hooks/useProfile';
import { profileTimezoneSchema } from '../schemas/auth.schema';
import {
  changeUserPassword,
  deleteUserAccount,
  disableAuthenticator,
  exportUserData,
  getActiveSessions,
  getSecurityActivity,
  getUserApiError,
  regenerateBackupCodes,
  requestEmailTwoFactorChallenge,
  requestPasswordChangeEmailCode,
  revokeActiveSession,
  revokeOtherSessions,
  setupAuthenticator,
  verifyAuthenticator,
  verifyEmailTwoFactorToggle,
} from '../services/userService';

const timezoneOptions = ['UTC', ...(Intl.supportedValuesOf?.('timeZone') ?? [])];
const selectClass = 'h-9 w-full rounded-md border border-app-border bg-app-card px-3 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent';
const privacyToggles = [
  ['showRatings', 'Show ratings'],
  ['showSolvedHistory', 'Show solved history'],
  ['showPlatformHandles', 'Show platform handles'],
];
const notificationToggles = [
  ['emailContestReminders', 'Email contest reminders'],
  ['emailWeeklyDigest', 'Email weekly digest'],
  ['inAppContestReminders', 'In-app contest reminders'],
  ['inAppStreakAlerts', 'In-app streak alerts'],
  ['inAppGoalUpdates', 'In-app goal updates'],
];

function detectBrowserTimezone() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}

function formatDeviceName(userAgent) {
  if (!userAgent) return null;
  const ua = String(userAgent);
  let browser = 'Browser';
  if (/Edg\//i.test(ua)) browser = 'Microsoft Edge';
  else if (/OPR\//i.test(ua) || /Opera/i.test(ua)) browser = 'Opera';
  else if (/Chrome\//i.test(ua) && !/Chromium/i.test(ua)) browser = 'Chrome';
  else if (/Firefox\//i.test(ua)) browser = 'Firefox';
  else if (/Safari\//i.test(ua) && !/Chrome/i.test(ua)) browser = 'Safari';

  let os = '';
  if (/Windows NT/i.test(ua)) os = 'Windows';
  else if (/Mac OS X/i.test(ua) && !/iPhone|iPad/i.test(ua)) os = 'macOS';
  else if (/Android/i.test(ua)) os = 'Android';
  else if (/iPhone|iPad|iPod/i.test(ua)) os = 'iOS';
  else if (/Linux/i.test(ua)) os = 'Linux';

  return os ? `${browser} on ${os}` : browser;
}

function formatIpAddress(ip) {
  if (!ip) return 'IP unavailable';
  const cleaned = String(ip).replace(/^::ffff:/i, '').trim();
  if (cleaned === '::1' || cleaned === '127.0.0.1') {
    return '127.0.0.1 (Localhost)';
  }
  return cleaned;
}

export default function Settings() {
  const { user, updateProfile, logout } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const profile = useUserProfile(user.id);
  const update = useUpdateUserProfile(user.id, updateProfile);
  const { isDark, toggleTheme } = useTheme();
  const [feedback, setFeedback] = useState(null);
  const [isSigningOut, setIsSigningOut] = useState(false);
  const [activityPage, setActivityPage] = useState(1);
  const [exportingFormat, setExportingFormat] = useState(null);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deletePassword, setDeletePassword] = useState('');
  const [deleteError, setDeleteError] = useState(null);
  const [authSetup, setAuthSetup] = useState(null);
  const [authCode, setAuthCode] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [email2faChallenge, setEmail2faChallenge] = useState(null);
  const [email2faCode, setEmail2faCode] = useState('');
  const [email2faBusy, setEmail2faBusy] = useState(false);
  const [email2faCooldown, setEmail2faCooldown] = useState(0);
  const [backupCodes, setBackupCodes] = useState(null);
  const [backupCodesBusy, setBackupCodesBusy] = useState(false);
  const [backupCodesCopied, setBackupCodesCopied] = useState(false);

  useEffect(() => {
    if (email2faCooldown <= 0) return undefined;
    const timer = window.setTimeout(() => setEmail2faCooldown((prev) => Math.max(0, prev - 1)), 1000);
    return () => window.clearTimeout(timer);
  }, [email2faCooldown]);
  const [pwMethod, setPwMethod] = useState('old_password');
  const [pwChallenge, setPwChallenge] = useState(null);
  const [pwCode, setPwCode] = useState('');
  const [pwCurrent, setPwCurrent] = useState('');
  const [pwNew, setPwNew] = useState('');
  const [pwConfirm, setPwConfirm] = useState('');
  const [pwBusy, setPwBusy] = useState(false);
  const [pwCooldown, setPwCooldown] = useState(0);

  useEffect(() => {
    if (pwCooldown <= 0) return undefined;
    const timer = window.setTimeout(() => setPwCooldown((prev) => Math.max(0, prev - 1)), 1000);
    return () => window.clearTimeout(timer);
  }, [pwCooldown]);
  const [secretCopied, setSecretCopied] = useState(false);
  const [activityOpen, setActivityOpen] = useState(false);
  const timezoneInputRef = useRef(null);
  const settings = profile.data?.settings;
  const sessions = useQuery({
    queryKey: ['users', 'me', user.id, 'sessions'],
    queryFn: ({ signal }) => getActiveSessions(signal),
  });
  const activity = useQuery({
    queryKey: ['users', 'me', user.id, 'security-activity', activityPage],
    queryFn: ({ signal }) => getSecurityActivity({ page: activityPage, signal }),
  });
  const revokeSession = useMutation({
    mutationFn: revokeActiveSession,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['users', 'me', user.id, 'sessions'] }),
  });
  const revokeSessions = useMutation({
    mutationFn: revokeOtherSessions,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['users', 'me', user.id, 'sessions'] }),
  });
  const deleteAccount = useMutation({
    mutationFn: deleteUserAccount,
    onSuccess: () => {
      setShowDeleteModal(false);
      setDeleteConfirmText('');
      setDeletePassword('');
      window.dispatchEvent(new Event('auth:session-expired'));
      navigate('/login', { replace: true });
    },
    onError: (error) => setDeleteError(getUserApiError(error, 'Could not delete your account. Try again.')),
  });

  async function signOut() {
    setIsSigningOut(true);
    try {
      await logout();
      navigate('/login', { replace: true });
    } catch {
      navigate('/login', { replace: true, state: { signOutIncomplete: true } });
    }
  }

  function save(section, updates) {
    setFeedback({ section, pending: true });
    update.mutate(updates, {
      onSuccess: () => setFeedback({ section, message: `${section} saved.` }),
      onError: (error) => setFeedback({ section, error: getUserApiError(error, 'Could not save your changes. Try again.') }),
    });
  }

  function saveProfile(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const name = form.get('name').trim();
    const rawUsername = String(form.get('username') || '').trim();
    if (!name) {
      setFeedback({ section: 'Profile', error: 'Enter your full name.' });
      return;
    }
    if (rawUsername && !/^[a-zA-Z0-9_]{3,24}$/.test(rawUsername)) {
      setFeedback({
        section: 'Profile',
        error: 'Username must be 3–24 characters using letters, numbers, or underscores.',
      });
      return;
    }
    save('Profile', {
      name,
      avatarUrl: form.get('avatarUrl').trim() || null,
      settings: { username: rawUsername ? rawUsername.toLowerCase() : null },
    });
  }

  const publicHandle =
    profile.data?.settings?.username ||
    (profile.data?.name || user?.name || 'me').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') ||
    'me';

  function autoDetectTimezone() {
    const detected = detectBrowserTimezone();
    if (timezoneInputRef.current) {
      timezoneInputRef.current.value = detected;
    }
    setFeedback({ section: 'Timezone', message: `Detected timezone: ${detected}` });
  }

  function saveTimezone(event) {
    event.preventDefault();
    const timezone = new FormData(event.currentTarget).get('timezone');
    const result = profileTimezoneSchema.shape.timezone.safeParse(timezone);
    if (!result.success || result.data.length > 64 || !/^[a-z]/i.test(result.data)) {
      setFeedback({ section: 'Timezone', error: 'Enter a valid IANA timezone, such as Asia/Kolkata or UTC.' });
      return;
    }
    save('Timezone', { settings: { timezone: result.data } });
  }

  function savePrivacy(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const privacy = { profileVisibility: form.get('profileVisibility') };
    for (const [key] of privacyToggles) {
      privacy[key] = event.currentTarget.elements.namedItem(key).checked;
    }
    save('Privacy Controls', { settings: { privacy } });
  }

  function saveNotifications(event) {
    event.preventDefault();
    const notifications = {};
    for (const [key] of notificationToggles) {
      notifications[key] = event.currentTarget.elements.namedItem(key).checked;
    }
    save('Notification Toggles', { settings: { notifications } });
  }

  async function downloadExport(format) {
    setExportingFormat(format);
    try {
      const file = await exportUserData(format);
      const url = URL.createObjectURL(file);
      const link = document.createElement('a');
      link.href = url;
      const dateStamp = new Date().toISOString().slice(0, 10);
      link.download = `codeone-export-${dateStamp}.${format}`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setFeedback({ section: 'Full Data Export', message: `${format.toUpperCase()} export downloaded.` });
    } catch (error) {
      setFeedback({ section: 'Full Data Export', error: getUserApiError(error, 'Could not export your data. Try again.') });
    } finally {
      setExportingFormat(null);
    }
  }

  function submitDeleteAccount(event) {
    event.preventDefault();
    if (deleteConfirmText !== 'DELETE') {
      setDeleteError('Type DELETE exactly to confirm account deletion.');
      return;
    }
    setDeleteError(null);
    deleteAccount.mutate({ confirmText: deleteConfirmText, password: deletePassword || undefined });
  }

  return (
    <div className="space-y-6">
      <header className="space-y-2">
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Account settings</h1>
        <p className="text-sm text-ink-secondary">Manage your profile, privacy, notifications, sessions, security activity, and account data.</p>
      </header>

      <Card hover={false} className="space-y-4 p-5 sm:p-6">
        <h2 className="font-semibold">Appearance</h2>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-sm font-medium">Theme</p>
            <p className="mt-1 text-sm text-ink-secondary">Choose how CodeONE appears on this device.</p>
          </div>
          <label className="flex cursor-pointer items-center gap-3 text-sm font-medium">
            Dark mode
            <input type="checkbox" role="switch" checked={isDark} onChange={toggleTheme} className="peer sr-only" />
            <span aria-hidden className="relative h-6 w-11 rounded-full bg-app-border-strong after:absolute after:left-1 after:top-1 after:h-4 after:w-4 after:rounded-full after:bg-slate-50 after:transition-transform peer-checked:bg-accent-action peer-checked:after:translate-x-5 peer-focus-visible:ring-2 peer-focus-visible:ring-accent peer-focus-visible:ring-offset-2" />
          </label>
        </div>
      </Card>

      {profile.isPending && <p role="status" className="text-sm text-ink-secondary">Loading your settings…</p>}
      {profile.isError && (
        <div className="space-y-2">
          <Alert variant="destructive">{getUserApiError(profile.error, 'Could not load your account settings.')}</Alert>
          <Button variant="outline" onClick={() => profile.refetch()}>Retry</Button>
        </div>
      )}
      {profile.data && (
        <>
          <SettingsForm title="Profile" action="Save profile" onSubmit={saveProfile} pending={update.isPending} feedback={feedback}>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Full name" id="profile-name">
                <Input id="profile-name" name="name" autoComplete="name" required maxLength={100} defaultValue={profile.data.name} />
              </Field>
              <Field label="Email address" id="profile-email">
                <Input id="profile-email" type="email" readOnly value={profile.data.email} className="bg-app-bg" />
              </Field>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field
                label="Username"
                id="profile-username"
                hint="3–24 characters: letters, numbers, or underscores. Used for your Public Card URL."
              >
                <Input
                  id="profile-username"
                  name="username"
                  autoComplete="username"
                  maxLength={24}
                  placeholder="e.g. aryan_cp"
                  defaultValue={profile.data.settings?.username || ''}
                />
              </Field>
              <Field label="Avatar URL" id="profile-avatar">
                <Input id="profile-avatar" name="avatarUrl" type="url" autoComplete="url" defaultValue={profile.data.avatarUrl || ''} />
              </Field>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-app-border bg-app-bg px-3.5 py-2.5">
              <div className="text-xs text-ink-secondary">
                Public Card URL:{' '}
                <span className="font-mono font-medium text-ink">/u/{publicHandle}</span>
              </div>
              <Link to={`/u/${encodeURIComponent(publicHandle)}`}>
                <Button type="button" variant="outline" size="sm">
                  <ExternalLink size={13} className="mr-1.5" />
                  View Public Card
                </Button>
              </Link>
            </div>
          </SettingsForm>

          <SettingsForm title="Timezone" action="Save timezone" onSubmit={saveTimezone} pending={update.isPending} feedback={feedback} noValidate>
            <Field label="Account timezone" id="profile-timezone">
              <div className="flex flex-col gap-2 sm:flex-row">
                <Input ref={timezoneInputRef} id="profile-timezone" name="timezone" list="timezone-options" maxLength={64}
                  defaultValue={settings?.timezone || detectBrowserTimezone()} placeholder="Select or enter a timezone"
                  aria-describedby="timezone-hint" aria-invalid={feedback?.section === 'Timezone' && Boolean(feedback.error)}
                  required />
                <Button type="button" variant="outline" onClick={autoDetectTimezone} className="shrink-0">
                  Auto-detect
                </Button>
              </div>
              <datalist id="timezone-options">
                {timezoneOptions.map((timezone) => <option key={timezone} value={timezone} />)}
              </datalist>
              <span id="timezone-hint" className="block text-xs text-ink-secondary">
                Use a timezone such as UTC or Asia/Kolkata.
              </span>
            </Field>
          </SettingsForm>

          <SettingsForm title="Privacy Controls" action="Save privacy controls"
            onSubmit={savePrivacy} pending={update.isPending} feedback={feedback}>
            <p className="text-sm text-ink-secondary">Choose what other people can see on your profile.</p>
            <VisibilitySelect name="profileVisibility" label="Profile visibility" value={settings?.privacy?.profileVisibility || 'private'} />
            {privacyToggles.map(([key, label]) => (
              <ToggleRow key={key} name={key} label={label} defaultChecked={Boolean(settings?.privacy?.[key])} />
            ))}
          </SettingsForm>

          <SettingsForm title="Notification Toggles" action="Save notification preferences"
            onSubmit={saveNotifications} pending={update.isPending} feedback={feedback}>
            {notificationToggles.map(([key, label]) => (
              <ToggleRow key={key} name={key} label={label} defaultChecked={Boolean(settings?.notifications?.[key])} />
            ))}
          </SettingsForm>

          <Card hover={false} className="space-y-4 p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="font-semibold">Two-Factor Authentication (Email)</h2>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                      settings?.twoFactorEnabled
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        : 'bg-app-bg text-ink-secondary border border-app-border'
                    }`}
                  >
                    {settings?.twoFactorEnabled ? 'Enabled' : 'Disabled'}
                  </span>
                </div>
                <p className="mt-1 text-sm text-ink-secondary">
                  Require a 6-digit verification code sent to your email when signing in.
                </p>
              </div>
              {!email2faChallenge && (
                <Button
                  type="button"
                  variant={settings?.twoFactorEnabled ? 'outline' : 'default'}
                  disabled={email2faBusy}
                  onClick={async () => {
                    const action = settings?.twoFactorEnabled ? 'disable' : 'enable';
                    setEmail2faBusy(true);
                    setFeedback({ section: 'Two-Factor Authentication', pending: true });
                    try {
                      const data = await requestEmailTwoFactorChallenge(action);
                      setEmail2faChallenge(data);
                      setEmail2faCode('');
                      setEmail2faCooldown(30);
                      setFeedback(null);
                    } catch (err) {
                      setFeedback({
                        section: 'Two-Factor Authentication',
                        error: getUserApiError(err, 'Could not send verification code. Try again.'),
                      });
                    } finally {
                      setEmail2faBusy(false);
                    }
                  }}
                >
                  {settings?.twoFactorEnabled ? 'Disable Email 2FA' : 'Enable Email 2FA'}
                </Button>
              )}
            </div>

            {email2faChallenge && (
              <form
                className="space-y-3 rounded-lg border border-app-border bg-app-bg p-4"
                onSubmit={async (e) => {
                  e.preventDefault();
                  const trimmed = email2faCode.trim();
                  if (!/^\d{6}$/.test(trimmed)) {
                    setFeedback({
                      section: 'Two-Factor Authentication',
                      error: 'Enter the 6-digit verification code sent to your email.',
                    });
                    return;
                  }
                  setEmail2faBusy(true);
                  setFeedback({ section: 'Two-Factor Authentication', pending: true });
                  try {
                    const res = await verifyEmailTwoFactorToggle({
                      challengeToken: email2faChallenge.challengeToken,
                      code: trimmed,
                    });
                    await queryClient.invalidateQueries({ queryKey: ['users', 'me', user.id] });
                    setEmail2faChallenge(null);
                    setEmail2faCode('');
                    setEmail2faCooldown(0);
                    if (Array.isArray(res?.backupCodes) && res.backupCodes.length > 0) {
                      setBackupCodes(res.backupCodes);
                    }
                    setFeedback({
                      section: 'Two-Factor Authentication',
                      message: res?.twoFactorEnabled
                        ? 'Email Two-Factor Authentication enabled.'
                        : 'Email Two-Factor Authentication disabled.',
                    });
                  } catch (err) {
                    setFeedback({
                      section: 'Two-Factor Authentication',
                      error: getUserApiError(err, 'Invalid or expired verification code.'),
                    });
                  } finally {
                    setEmail2faBusy(false);
                  }
                }}
              >
                <p className="text-xs text-ink-secondary">
                  Enter the 6-digit verification code sent to{' '}
                  <span className="font-medium text-ink">{email2faChallenge.email}</span> to{' '}
                  {email2faChallenge.action === 'enable' ? 'enable' : 'disable'} Email 2FA:
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <Input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    placeholder="123456"
                    value={email2faCode}
                    onChange={(e) => setEmail2faCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    className="w-36 text-center font-mono tracking-widest"
                  />
                  <Button type="submit" disabled={email2faBusy}>
                    {email2faChallenge.action === 'enable' ? 'Confirm & Enable' : 'Confirm & Disable'}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    disabled={email2faBusy || email2faCooldown > 0}
                    onClick={async () => {
                      setEmail2faBusy(true);
                      setFeedback({ section: 'Two-Factor Authentication', pending: true });
                      try {
                        const data = await requestEmailTwoFactorChallenge(email2faChallenge.action);
                        setEmail2faChallenge(data);
                        setEmail2faCooldown(30);
                        setFeedback({
                          section: 'Two-Factor Authentication',
                          message: `A new 6-digit code was sent to ${data.email}.`,
                        });
                      } catch (err) {
                        setFeedback({
                          section: 'Two-Factor Authentication',
                          error: getUserApiError(err, 'Could not resend verification code.'),
                        });
                      } finally {
                        setEmail2faBusy(false);
                      }
                    }}
                  >
                    {email2faCooldown > 0 ? `Resend (${email2faCooldown}s)` : 'Resend code'}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    disabled={email2faBusy}
                    onClick={() => {
                      setEmail2faChallenge(null);
                      setEmail2faCode('');
                      setEmail2faCooldown(0);
                      setFeedback(null);
                    }}
                  >
                    Cancel
                  </Button>
                </div>
              </form>
            )}

            {feedback?.section === 'Two-Factor Authentication' && feedback.message && (
              <p role="status" className="text-sm text-verdict-ac">{feedback.message}</p>
            )}
            {feedback?.section === 'Two-Factor Authentication' && feedback.error && (
              <Alert variant="destructive">{feedback.error}</Alert>
            )}
          </Card>

          <Card hover={false} className="space-y-4 p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="font-semibold">Google Authenticator (TOTP)</h2>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                      settings?.authenticatorEnabled
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        : 'bg-app-bg text-ink-secondary border border-app-border'
                    }`}
                  >
                    {settings?.authenticatorEnabled ? 'Enabled' : 'Disabled'}
                  </span>
                </div>
                <p className="mt-1 text-sm text-ink-secondary">
                  Use Google Authenticator or any TOTP app for 6-digit verification codes without waiting for email.
                </p>
              </div>
              {settings?.authenticatorEnabled ? (
                <Button
                  type="button"
                  variant="outline"
                  disabled={authBusy}
                  onClick={async () => {
                    setAuthBusy(true);
                    setFeedback({ section: 'Google Authenticator', pending: true });
                    try {
                      await disableAuthenticator();
                      await queryClient.invalidateQueries({ queryKey: ['users', 'me', user.id] });
                      setFeedback({ section: 'Google Authenticator', message: 'Google Authenticator disabled.' });
                    } catch (err) {
                      setFeedback({
                        section: 'Google Authenticator',
                        error: getUserApiError(err, 'Could not disable Google Authenticator.'),
                      });
                    } finally {
                      setAuthBusy(false);
                    }
                  }}
                >
                  Disable Authenticator
                </Button>
              ) : (
                !authSetup && (
                  <Button
                    type="button"
                    variant="default"
                    disabled={authBusy}
                    onClick={async () => {
                      setAuthBusy(true);
                      setFeedback(null);
                      try {
                        const data = await setupAuthenticator();
                        setAuthSetup(data);
                        setAuthCode('');
                      } catch (err) {
                        setFeedback({
                          section: 'Google Authenticator',
                          error: getUserApiError(err, 'Could not start authenticator setup.'),
                        });
                      } finally {
                        setAuthBusy(false);
                      }
                    }}
                  >
                    Set up Google Authenticator
                  </Button>
                )
              )}
            </div>

            {authSetup && !settings?.authenticatorEnabled && (
              <div className="space-y-4 rounded-lg border border-app-border bg-app-bg p-4">
                <p className="text-xs text-ink-secondary">
                  1. Scan this QR code with <strong>Google Authenticator</strong> (or enter the setup key manually):
                </p>
                <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
                  <img
                    src={`https://api.qrserver.com/v1/create-qr-code/?size=160x160&data=${encodeURIComponent(authSetup.otpauthUrl)}`}
                    alt="Google Authenticator QR code"
                    width={160}
                    height={160}
                    className="rounded-lg border border-app-border bg-white p-2"
                  />
                  <div className="space-y-2">
                    <div className="text-xs font-medium text-ink">Manual Setup Key</div>
                    <div className="flex flex-wrap items-center gap-2">
                      <code className="rounded border border-app-border bg-app-card px-2.5 py-1.5 font-mono text-xs text-ink">
                        {authSetup.secret}
                      </code>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          navigator.clipboard?.writeText(authSetup.secret);
                          setSecretCopied(true);
                          setTimeout(() => setSecretCopied(false), 2000);
                        }}
                      >
                        {secretCopied ? 'Copied' : 'Copy Key'}
                      </Button>
                    </div>
                  </div>
                </div>
                <form
                  className="flex flex-wrap items-end gap-2"
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const trimmed = authCode.trim();
                    if (!/^\d{6}$/.test(trimmed)) {
                      setFeedback({ section: 'Google Authenticator', error: 'Enter the 6-digit code from your app.' });
                      return;
                    }
                    setAuthBusy(true);
                    setFeedback({ section: 'Google Authenticator', pending: true });
                    try {
                      const res = await verifyAuthenticator({ setupToken: authSetup.setupToken, code: trimmed });
                      setAuthSetup(null);
                      setAuthCode('');
                      if (Array.isArray(res?.backupCodes) && res.backupCodes.length > 0) {
                        setBackupCodes(res.backupCodes);
                      }
                      await queryClient.invalidateQueries({ queryKey: ['users', 'me', user.id] });
                      setFeedback({ section: 'Google Authenticator', message: 'Google Authenticator enabled.' });
                    } catch (err) {
                      setFeedback({
                        section: 'Google Authenticator',
                        error: getUserApiError(err, 'Invalid 6-digit code. Try again.'),
                      });
                    } finally {
                      setAuthBusy(false);
                    }
                  }}
                >
                  <div className="w-48">
                    <Field label="2. Enter 6-digit code" id="authenticator-verify-code">
                      <Input
                        id="authenticator-verify-code"
                        inputMode="numeric"
                        maxLength={6}
                        placeholder="123456"
                        value={authCode}
                        onChange={(e) => setAuthCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      />
                    </Field>
                  </div>
                  <Button type="submit" variant="default" disabled={authBusy}>
                    Verify &amp; Enable
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    disabled={authBusy}
                    onClick={() => {
                      setAuthSetup(null);
                      setAuthCode('');
                    }}
                  >
                    Cancel
                  </Button>
                </form>
              </div>
            )}

            {feedback?.section === 'Google Authenticator' && feedback.message && (
              <p role="status" className="text-sm text-verdict-ac">{feedback.message}</p>
            )}
            {feedback?.section === 'Google Authenticator' && feedback.error && (
              <Alert variant="destructive">{feedback.error}</Alert>
            )}
          </Card>

          {(settings?.twoFactorEnabled || settings?.authenticatorEnabled || backupCodes) && (
            <Card hover={false} className="space-y-4 p-5 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="font-semibold">2FA Recovery Backup Codes</h2>
                    <span className="rounded-full border border-app-border bg-app-bg px-2 py-0.5 text-[11px] font-medium text-ink-secondary">
                      {settings?.backupCodesRemaining ?? 0} remaining
                    </span>
                  </div>
                  <p className="mt-1 text-sm text-ink-secondary">
                    Use any single-use 8-character backup code to sign in if you lose access to your email or authenticator app.
                  </p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  disabled={backupCodesBusy}
                  onClick={async () => {
                    setBackupCodesBusy(true);
                    setFeedback({ section: 'Backup Codes', pending: true });
                    try {
                      const res = await regenerateBackupCodes();
                      setBackupCodes(res?.backupCodes || []);
                      await queryClient.invalidateQueries({ queryKey: ['users', 'me', user.id] });
                      setFeedback({
                        section: 'Backup Codes',
                        message: 'New backup codes generated. Save them in a safe place; old codes are invalidated.',
                      });
                    } catch (err) {
                      setFeedback({
                        section: 'Backup Codes',
                        error: getUserApiError(err, 'Could not regenerate backup codes.'),
                      });
                    } finally {
                      setBackupCodesBusy(false);
                    }
                  }}
                >
                  Regenerate Backup Codes
                </Button>
              </div>

              {Array.isArray(backupCodes) && backupCodes.length > 0 && (
                <div className="space-y-3 rounded-lg border border-app-border bg-app-bg p-4">
                  <p className="text-xs font-medium text-ink">
                    Save these one-time recovery codes now — they will not be shown again:
                  </p>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {backupCodes.map((code) => (
                      <code
                        key={code}
                        className="rounded border border-app-border bg-app-card px-2.5 py-1.5 text-center font-mono text-xs text-ink"
                      >
                        {code}
                      </code>
                    ))}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        navigator.clipboard?.writeText(backupCodes.join('\n'));
                        setBackupCodesCopied(true);
                        setTimeout(() => setBackupCodesCopied(false), 2000);
                      }}
                    >
                      {backupCodesCopied ? 'Copied all' : 'Copy all codes'}
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        const accountLabel = profile.data?.email || user?.email || 'CodeONE Account';
                        const content = [
                          'CodeONE — 2FA Recovery Backup Codes',
                          `Account: ${accountLabel}`,
                          `Generated: ${new Date().toISOString()}`,
                          '',
                          'Each code can be used once if you lose access to your email or authenticator app:',
                          '',
                          ...backupCodes.map((code, idx) => `${idx + 1}. ${code}`),
                          '',
                        ].join('\n');
                        const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
                        const url = URL.createObjectURL(blob);
                        const link = document.createElement('a');
                        link.href = url;
                        link.download = 'codeone-2fa-backup-codes.txt';
                        document.body.appendChild(link);
                        link.click();
                        link.remove();
                        URL.revokeObjectURL(url);
                      }}
                    >
                      Download .txt
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => setBackupCodes(null)}
                    >
                      Done
                    </Button>
                  </div>
                </div>
              )}

              {feedback?.section === 'Backup Codes' && feedback.message && (
                <p role="status" className="text-sm text-verdict-ac">{feedback.message}</p>
              )}
              {feedback?.section === 'Backup Codes' && feedback.error && (
                <Alert variant="destructive">{feedback.error}</Alert>
              )}
            </Card>
          )}

          <Card hover={false} className="space-y-4 p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-semibold">Reset Password</h2>
                <p className="mt-1 text-sm text-ink-secondary">
                  Update your password using your current password or a 6-digit code sent to your email.
                </p>
              </div>
              <div className="inline-flex rounded-lg border border-app-border bg-app-bg p-1 text-xs font-medium">
                <button
                  type="button"
                  onClick={() => {
                    setPwMethod('old_password');
                    setFeedback(null);
                  }}
                  className={`rounded-md px-3 py-1.5 transition-colors ${
                    pwMethod === 'old_password'
                      ? 'bg-app-card text-ink shadow-sm'
                      : 'text-ink-secondary hover:text-ink'
                  }`}
                >
                  Old Password
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPwMethod('email_code');
                    setFeedback(null);
                  }}
                  className={`rounded-md px-3 py-1.5 transition-colors ${
                    pwMethod === 'email_code'
                      ? 'bg-app-card text-ink shadow-sm'
                      : 'text-ink-secondary hover:text-ink'
                  }`}
                >
                  Email Code
                </button>
              </div>
            </div>

            {pwMethod === 'email_code' && !pwChallenge && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-app-border bg-app-bg p-4">
                <p className="text-sm text-ink-secondary">
                  Send a 6-digit verification code to your account email to reset your password.
                </p>
                <Button
                  type="button"
                  disabled={pwBusy}
                  onClick={async () => {
                    setPwBusy(true);
                    setFeedback({ section: 'Reset Password', pending: true });
                    try {
                      const data = await requestPasswordChangeEmailCode();
                      setPwChallenge(data);
                      setPwCode('');
                      setPwCooldown(30);
                      setFeedback(null);
                    } catch (err) {
                      setFeedback({
                        section: 'Reset Password',
                        error: getUserApiError(err, 'Could not send verification code.'),
                      });
                    } finally {
                      setPwBusy(false);
                    }
                  }}
                >
                  Send Verification Code
                </Button>
              </div>
            )}

            {(pwMethod === 'old_password' || pwChallenge) && (
              <form
                className="space-y-4"
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (pwMethod === 'old_password' && !pwCurrent) {
                    setFeedback({ section: 'Reset Password', error: 'Enter your current password.' });
                    return;
                  }
                  if (pwMethod === 'email_code' && !/^\d{6}$/.test(pwCode.trim())) {
                    setFeedback({ section: 'Reset Password', error: 'Enter the 6-digit verification code sent to your email.' });
                    return;
                  }
                  if (pwNew.length < 12 || !/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).+$/.test(pwNew)) {
                    setFeedback({
                      section: 'Reset Password',
                      error: 'New password must be 12+ characters with uppercase, lowercase, number, and special character.',
                    });
                    return;
                  }
                  if (pwNew !== pwConfirm) {
                    setFeedback({ section: 'Reset Password', error: 'New passwords do not match.' });
                    return;
                  }
                  setPwBusy(true);
                  setFeedback({ section: 'Reset Password', pending: true });
                  try {
                    await changeUserPassword(
                      pwMethod === 'old_password'
                        ? { method: 'old_password', currentPassword: pwCurrent, newPassword: pwNew }
                        : { method: 'email_code', challengeToken: pwChallenge.challengeToken, code: pwCode.trim(), newPassword: pwNew }
                    );
                    setPwCurrent('');
                    setPwNew('');
                    setPwConfirm('');
                    setPwCode('');
                    setPwChallenge(null);
                    setFeedback({ section: 'Reset Password', message: 'Password updated successfully.' });
                  } catch (err) {
                    setFeedback({
                      section: 'Reset Password',
                      error: getUserApiError(err, 'Could not update password. Try again.'),
                    });
                  } finally {
                    setPwBusy(false);
                  }
                }}
              >
                {pwMethod === 'email_code' && pwChallenge && (
                  <div className="space-y-3 rounded-lg border border-app-border bg-app-bg p-4">
                    <p className="text-xs text-ink-secondary">
                      Enter the 6-digit code sent to <span className="font-medium text-ink">{pwChallenge.email}</span>.
                    </p>
                    <Field label="6-digit verification code" id="pw-email-code">
                      <div className="flex flex-wrap items-center gap-2">
                        <Input
                          id="pw-email-code"
                          type="text"
                          inputMode="numeric"
                          maxLength={6}
                          placeholder="123456"
                          value={pwCode}
                          onChange={(e) => setPwCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                          className="w-40 text-center font-mono tracking-widest"
                        />
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={pwBusy || pwCooldown > 0}
                          onClick={async () => {
                            setPwBusy(true);
                            setFeedback({ section: 'Reset Password', pending: true });
                            try {
                              const data = await requestPasswordChangeEmailCode();
                              setPwChallenge(data);
                              setPwCooldown(30);
                              setFeedback({
                                section: 'Reset Password',
                                message: `A new 6-digit code was sent to ${data.email}.`,
                              });
                            } catch (err) {
                              setFeedback({
                                section: 'Reset Password',
                                error: getUserApiError(err, 'Could not resend verification code.'),
                              });
                            } finally {
                              setPwBusy(false);
                            }
                          }}
                        >
                          {pwCooldown > 0 ? `Resend (${pwCooldown}s)` : 'Resend code'}
                        </Button>
                      </div>
                    </Field>
                  </div>
                )}

                {pwMethod === 'old_password' && (
                  <Field label="Current password" id="pw-current">
                    <Input
                      id="pw-current"
                      type="password"
                      autoComplete="current-password"
                      value={pwCurrent}
                      onChange={(e) => setPwCurrent(e.target.value)}
                      placeholder="Enter your current password"
                    />
                  </Field>
                )}

                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="New password" id="pw-new">
                    <Input
                      id="pw-new"
                      type="password"
                      autoComplete="new-password"
                      value={pwNew}
                      onChange={(e) => setPwNew(e.target.value)}
                      placeholder="12+ chars, upper, lower, digit, symbol"
                    />
                  </Field>
                  <Field label="Confirm new password" id="pw-confirm">
                    <Input
                      id="pw-confirm"
                      type="password"
                      autoComplete="new-password"
                      value={pwConfirm}
                      onChange={(e) => setPwConfirm(e.target.value)}
                      placeholder="Re-enter new password"
                    />
                  </Field>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Button type="submit" disabled={pwBusy}>
                    {pwMethod === 'email_code' ? 'Verify & Reset Password' : 'Update Password'}
                  </Button>
                  {pwMethod === 'email_code' && pwChallenge && (
                    <Button
                      type="button"
                      variant="outline"
                      disabled={pwBusy}
                      onClick={() => {
                        setPwChallenge(null);
                        setPwCode('');
                        setFeedback(null);
                      }}
                    >
                      Cancel
                    </Button>
                  )}
                </div>
              </form>
            )}

            {feedback?.section === 'Reset Password' && feedback.message && (
              <p role="status" className="text-sm text-verdict-ac">{feedback.message}</p>
            )}
            {feedback?.section === 'Reset Password' && feedback.error && (
              <Alert variant="destructive">{feedback.error}</Alert>
            )}
          </Card>
        </>
      )}

      <Card hover={false} className="space-y-4 p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-semibold">Active Sessions</h2>
            <p className="mt-1 text-sm text-ink-secondary">Review devices signed in to your account.</p>
          </div>
          <Button variant="outline" onClick={() => revokeSessions.mutate()} disabled={revokeSessions.isPending || sessions.isLoading}>
            {revokeSessions.isPending ? 'Revoking…' : 'Revoke all other sessions'}
          </Button>
        </div>
        {sessions.isPending && <p role="status" className="text-sm text-ink-secondary">Loading sessions…</p>}
        {sessions.isError && <Alert variant="destructive">{getUserApiError(sessions.error, 'Could not load active sessions.')}</Alert>}
        {revokeSession.isError && <Alert variant="destructive">{getUserApiError(revokeSession.error, 'Could not revoke this session.')}</Alert>}
        {revokeSessions.isError && <Alert variant="destructive">{getUserApiError(revokeSessions.error, 'Could not revoke other sessions.')}</Alert>}
        {sessions.data?.length === 0 && <p className="text-sm text-ink-secondary">No active sessions found.</p>}
        <ul className="divide-y divide-app-border">
          {sessions.data?.map((session) => (
            <li key={session.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div className="min-w-0">
                <p className="text-sm font-medium">
                  {formatDeviceName(session.userAgent) || (session.isCurrent ? 'This device' : 'Unknown device')}
                  {session.isCurrent && (
                    <span className="ml-2 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700">
                      Current session
                    </span>
                  )}
                </p>
                <p className="mt-1 text-xs text-ink-secondary">
                  {formatIpAddress(session.ipAddress)} · Last active {formatDate(session.lastSeenAt || session.createdAt)}
                </p>
              </div>
              <Button variant="outline" onClick={() => revokeSession.mutate(session.id)} disabled={revokeSession.isPending}>
                Revoke
              </Button>
            </li>
          ))}
        </ul>
      </Card>

      <Card hover={false} className="space-y-4 p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-semibold">Security Activity Log</h2>
            <p className="mt-1 text-sm text-ink-secondary">Recent security events for your account.</p>
          </div>
          <div className="flex items-center gap-2">
            {activityOpen && (
              <Button variant="outline" onClick={() => activity.refetch()}>Refresh</Button>
            )}
            <Button
              type="button"
              variant="outline"
              aria-expanded={activityOpen}
              onClick={() => setActivityOpen((prev) => !prev)}
            >
              <span>{activityOpen ? 'Hide logs' : 'Show logs'}</span>
              <ChevronDown
                size={15}
                className={`ml-1.5 transition-transform duration-200 ${activityOpen ? 'rotate-180' : ''}`}
              />
            </Button>
          </div>
        </div>
        {activityOpen && (
          <>
            {activity.isPending && <p role="status" className="text-sm text-ink-secondary">Loading security activity…</p>}
            {activity.isError && <Alert variant="destructive">{getUserApiError(activity.error, 'Could not load security activity.')}</Alert>}
            {activity.data?.logs?.length === 0 && <p className="text-sm text-ink-secondary">No security activity recorded.</p>}
            <ul className="divide-y divide-app-border">
              {activity.data?.logs?.map((entry) => (
                <li key={entry.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div>
                    <p className="text-sm font-medium">{entry.action.replace(/_/g, ' ')}</p>
                    <p className="mt-1 text-xs text-ink-secondary">{entry.resourceType} · {formatDate(entry.createdAt)}</p>
                  </div>
                  <span className="text-xs capitalize text-ink-secondary">{entry.status}</span>
                </li>
              ))}
            </ul>
            {activity.data?.pagination && (
              <div className="flex items-center justify-between gap-3">
                <p className="text-xs text-ink-secondary">
                  Page {activity.data.pagination.page} of {Math.max(1, activity.data.pagination.pages)}
                </p>
                <div className="flex gap-2">
                  <Button variant="outline" onClick={() => setActivityPage((page) => page - 1)} disabled={activityPage <= 1 || activity.isFetching}>Previous</Button>
                  <Button variant="outline" onClick={() => setActivityPage((page) => page + 1)} disabled={activityPage >= activity.data.pagination.pages || activity.isFetching}>Next</Button>
                </div>
              </div>
            )}
          </>
        )}
      </Card>

      <Card hover={false} className="space-y-4 p-5 sm:p-6">
        <div>
          <h2 className="font-semibold">Full Data Export</h2>
          <p className="mt-1 text-sm text-ink-secondary">Download a copy of your profile and user-owned data.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => downloadExport('json')} disabled={Boolean(exportingFormat)}>
            {exportingFormat === 'json' ? 'Preparing JSON…' : 'Download JSON'}
          </Button>
          <Button variant="outline" onClick={() => downloadExport('csv')} disabled={Boolean(exportingFormat)}>
            {exportingFormat === 'csv' ? 'Preparing CSV…' : 'Download CSV'}
          </Button>
        </div>
        {feedback?.section === 'Full Data Export' && (
          feedback.error
            ? <p role="alert" className="text-sm text-red-600">{feedback.error}</p>
            : <p role="status" className="text-sm text-ink">{feedback.message}</p>
        )}
      </Card>

      <Card hover={false} className="space-y-4 border-red-200 p-5 sm:p-6">
        <div>
          <h2 className="font-semibold text-red-700">Delete Account</h2>
          <p className="mt-1 text-sm text-ink-secondary">Permanently delete your account and associated user data.</p>
        </div>
        <Button variant="destructive" onClick={() => { setDeleteError(null); setShowDeleteModal(true); }}>
          Delete account
        </Button>
      </Card>

      <Link to="/onboarding" className="inline-block text-sm font-medium text-accent hover:underline">Manage connected platforms</Link>

      <Card hover={false} className="flex flex-wrap items-center justify-between gap-4 p-5 sm:p-6">
        <h2 className="font-semibold">Session</h2>
        <Button variant="outline" onClick={signOut} disabled={isSigningOut}>
          {isSigningOut ? 'Signing out…' : 'Sign out'}
        </Button>
      </Card>

      <Modal
        open={showDeleteModal}
        onClose={() => {
          if (deleteAccount.isPending) return;
          setShowDeleteModal(false);
          setDeleteConfirmText('');
          setDeletePassword('');
          setDeleteError(null);
        }}
        title="Delete your account?"
        description="This action is permanent and cannot be undone."
      >
        <form onSubmit={submitDeleteAccount} className="space-y-4">
          <p className="text-sm text-ink-secondary">Type DELETE to confirm. If you use a password to sign in, enter it below.</p>
          <Field label="Type DELETE to confirm" id="delete-confirm-text">
            <Input id="delete-confirm-text" value={deleteConfirmText} onChange={(event) => setDeleteConfirmText(event.target.value)} autoComplete="off" required />
          </Field>
          <Field label="Password (if applicable)" id="delete-password">
            <Input id="delete-password" type="password" value={deletePassword} onChange={(event) => setDeletePassword(event.target.value)} autoComplete="current-password" />
          </Field>
          {deleteError && <p role="alert" className="text-sm text-red-600">{deleteError}</p>}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => {
              setShowDeleteModal(false);
              setDeleteConfirmText('');
              setDeletePassword('');
              setDeleteError(null);
            }} disabled={deleteAccount.isPending}>Cancel</Button>
            <Button type="submit" variant="destructive" disabled={deleteAccount.isPending || deleteConfirmText !== 'DELETE'}>
              {deleteAccount.isPending ? 'Deleting…' : 'Permanently delete'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

function SettingsForm({ title, section = title, action, onSubmit, pending, feedback, noValidate, children }) {
  const current = feedback?.section === section ? feedback : null;
  return (
    <Card hover={false} className="space-y-4 p-5 sm:p-6">
      <h2 className="font-semibold">{title}</h2>
      <form onSubmit={onSubmit} noValidate={noValidate}>
        <fieldset disabled={pending} className="space-y-4">
          {children}
          <Button type="submit">{current?.pending ? 'Saving…' : action}</Button>
        </fieldset>
        {current?.error && <p role="alert" className="mt-3 text-sm text-red-600">{current.error}</p>}
        {current?.message && <p role="status" className="mt-3 text-sm text-ink">{current.message}</p>}
      </form>
    </Card>
  );
}

function Field({ id, label, children }) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-sm font-medium">{label}</label>
      {children}
    </div>
  );
}

function VisibilitySelect({ name, label, value }) {
  return (
    <div className="grid items-center gap-1.5 sm:grid-cols-[1fr_12rem]">
      <label htmlFor={name} className="text-sm font-medium">{label}</label>
      <select id={name} name={name} defaultValue={value === 'public' || value === 'private' ? value : ''} className={selectClass}>
        <option value="" disabled>Choose visibility</option>
        <option value="private">Private</option>
        <option value="public">Public</option>
      </select>
    </div>
  );
}

function ToggleRow({ name, label, defaultChecked }) {
  return (
    <label htmlFor={name} className="flex items-center justify-between gap-3 text-sm">
      <span className="font-medium">{label}</span>
      <input id={name} name={name} type="checkbox" defaultChecked={defaultChecked} className="h-4 w-4 accent-accent" />
    </label>
  );
}

function formatDate(value) {
  if (!value) return 'unavailable';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'unavailable' : date.toLocaleString();
}
