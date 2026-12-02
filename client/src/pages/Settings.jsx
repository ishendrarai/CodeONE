import React, { useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Alert } from '../components/primitives/alert';
import { Button } from '../components/primitives/button';
import { Input } from '../components/primitives/input';
import Card from '../components/ui/Card';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { useUpdateUserProfile, useUserProfile } from '../hooks/useProfile';
import { profileTimezoneSchema } from '../schemas/auth.schema';
import { getUserApiError } from '../services/userService';

const timezoneOptions = ['UTC', ...(Intl.supportedValuesOf?.('timeZone') ?? [])];
const selectClass = 'h-9 w-full rounded-md border border-app-border bg-app-card px-3 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent';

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
  const profile = useUserProfile(user.id);
  const update = useUpdateUserProfile(user.id, updateProfile);
  const { isDark, toggleTheme } = useTheme();
  const [feedback, setFeedback] = useState(null);
  const [isSigningOut, setIsSigningOut] = useState(false);
  const timezoneInputRef = useRef(null);
  const settings = profile.data?.settings;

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
    if (!name) {
      setFeedback({ section: 'Profile', error: 'Enter your full name.' });
      return;
    }
    save('Profile', { name, avatarUrl: form.get('avatarUrl').trim() || null });
  }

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
    const selections = {};
    for (const [key, value] of form.entries()) {
      if (value === 'private' || value === 'public') selections[key] = value;
    }
    if (Object.keys(selections).length === 0) {
      setFeedback({ section: 'Privacy preferences', error: 'Choose at least one visibility preference.' });
      return;
    }
    save('Privacy preferences', { settings: selections });
  }

  return (
    <div className="space-y-6">
      <header className="space-y-2">
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Account settings</h1>
        <p className="text-sm text-ink-secondary">Manage your profile, appearance, timezone, and privacy preferences.</p>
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
            <Field label="Avatar URL" id="profile-avatar">
              <Input id="profile-avatar" name="avatarUrl" type="url" autoComplete="url" defaultValue={profile.data.avatarUrl || ''} />
            </Field>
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

          <SettingsForm title="Privacy and data" section="Privacy preferences" action="Save privacy preferences"
            onSubmit={savePrivacy} pending={update.isPending} feedback={feedback}>
            <p className="text-sm text-ink-secondary">These preferences are stored on your account. Public profile and activity sharing controls are unavailable.</p>
            <VisibilitySelect name="profileVisibility" label="Profile visibility" value={settings?.profileVisibility} />
            <VisibilitySelect name="practiceActivityVisibility" label="Practice activity visibility" value={settings?.practiceActivityVisibility} />
          </SettingsForm>
        </>
      )}

      <Link to="/onboarding" className="inline-block text-sm font-medium text-accent hover:underline">Manage connected platforms</Link>

      <Card hover={false} className="flex flex-wrap items-center justify-between gap-4 p-5 sm:p-6">
        <h2 className="font-semibold">Session</h2>
        <Button variant="outline" onClick={signOut} disabled={isSigningOut}>
          {isSigningOut ? 'Signing out…' : 'Sign out'}
        </Button>
      </Card>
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
