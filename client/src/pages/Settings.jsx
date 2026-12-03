import React, { useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ExternalLink } from 'lucide-react';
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
  deleteUserAccount,
  exportUserData,
  getActiveSessions,
  getSecurityActivity,
  getUserApiError,
  revokeActiveSession,
  revokeOtherSessions,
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
      link.download = `codeone-user-data.${format}`;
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
                  {session.isCurrent ? 'This device (current session)' : session.userAgent || 'Unknown device'}
                </p>
                <p className="mt-1 text-xs text-ink-secondary">
                  {session.ipAddress || 'IP unavailable'} · Last active {formatDate(session.lastSeenAt || session.createdAt)}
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
          <Button variant="outline" onClick={() => activity.refetch()}>Refresh</Button>
        </div>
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
