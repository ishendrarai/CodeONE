import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { LogIn, X } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { z } from 'zod';
import {
  AuthCard,
  AuthFooter,
  BrandLogo,
  Divider,
  FormError,
  FormInput,
  OAuthButtons,
  PasswordInput,
  PrimaryButton,
  SecondaryButton,
} from '../components/auth';
import { useAuth } from '../context/AuthContext';
import { requestPasswordReset } from '../services/authService';
import { loginSchema, type LoginInput } from '../schemas/auth.schema';

const recoverySchema = z.object({
  email: z.string().trim().email('Enter a valid email address.'),
});

function getInitialAuthError(search: string, stateError?: string) {
  if (stateError) return stateError;
  const params = new URLSearchParams(search);
  const error = params.get('error');
  if (!error) return '';
  if (error === 'oauth_not_configured') {
    const provider = params.get('provider');
    const label = provider === 'github' ? 'GitHub' : provider === 'google' ? 'Google' : 'OAuth';
    return `${label} sign-in is not configured yet. Please sign in with email and password.`;
  }
  if (error === 'oauth') {
    return 'OAuth sign-in failed or was cancelled. Please try again.';
  }
  return 'Sign-in could not be completed. Please try again.';
}

export default function LoginPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const { login, verifyTwoFactor, isAuthenticated, isLoading } = useAuth();
  const locationState = location.state as {
    authError?: string;
    from?: string;
    signOutIncomplete?: boolean;
    twoFactorChallenge?: {
      challengeToken: string;
      email: string;
      method?: 'email' | 'authenticator';
    };
  } | null;

  const [apiError, setApiError] = useState(() =>
    getInitialAuthError(location.search, location.state?.authError),
  );
  const [recoveryOpen, setRecoveryOpen] = useState(false);
  const [recoveryNotice, setRecoveryNotice] = useState('');
  const [recoveryDevUrl, setRecoveryDevUrl] = useState('');
  const [recoveryError, setRecoveryError] = useState('');
  const [twoFactorChallenge, setTwoFactorChallenge] = useState<{
    challengeToken: string;
    email: string;
    method?: 'email' | 'authenticator';
  } | null>(() => locationState?.twoFactorChallenge ?? null);
  const [twoFactorCode, setTwoFactorCode] = useState('');
  const [verifying2FA, setVerifying2FA] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });

  const recoveryForm = useForm<{ email: string }>({
    resolver: zodResolver(recoverySchema),
    defaultValues: { email: '' },
  });

  if (!isLoading && isAuthenticated) {
    return <Navigate to="/dashboard" replace />;
  }

  const onSubmit = async (values: LoginInput) => {
    if (isSubmitting) return;
    setApiError('');
    try {
      const res = await login(values);
      if (res && 'requiresTwoFactor' in res && res.requiresTwoFactor) {
        setTwoFactorChallenge({
          challengeToken: res.challengeToken,
          email: res.email,
          method: res.method || 'email',
        });
        setTwoFactorCode('');
        return;
      }
      navigate('/auth/loading', {
        replace: true,
        state: { from: locationState?.from || '/dashboard', cancelTo: '/login' },
      });
    } catch (error) {
      const message =
        (error as { response?: { data?: { error?: { message?: string } } } })?.response?.data
          ?.error?.message;
      setApiError(message || 'Unable to sign in. Check your credentials and try again.');
    }
  };

  const onVerify2FASubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!twoFactorChallenge || verifying2FA) return;
    const trimmed = twoFactorCode.trim();
    if (!/^\d{6}$/.test(trimmed)) {
      setApiError('Enter the 6-digit verification code sent to your email.');
      return;
    }
    setApiError('');
    setVerifying2FA(true);
    try {
      await verifyTwoFactor(twoFactorChallenge.challengeToken, trimmed);
      navigate('/auth/loading', {
        replace: true,
        state: { from: locationState?.from || '/dashboard', cancelTo: '/login' },
      });
    } catch (error) {
      const message =
        (error as { response?: { data?: { error?: { message?: string } } } })?.response?.data
          ?.error?.message;
      setApiError(message || 'Invalid or expired verification code.');
    } finally {
      setVerifying2FA(false);
    }
  };

  const onRecoverySubmit = async ({ email }: { email: string }) => {
    setRecoveryError('');
    setRecoveryNotice('');
    setRecoveryDevUrl('');
    try {
      const res = await requestPasswordReset(email);
      setRecoveryNotice(
        res?.message || 'If an account with that email exists, a password reset link has been sent.',
      );
      if (res?.devResetUrl) {
        setRecoveryDevUrl(res.devResetUrl);
      }
    } catch (error) {
      const message =
        (error as { response?: { data?: { error?: { message?: string } } } })?.response?.data
          ?.error?.message;
      setRecoveryError(message || 'Unable to process password reset right now.');
    }
  };

  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-5 bg-[#EFF8FF] px-4 py-8">
      <BrandLogo size="lg" />
      <AuthCard className="space-y-5">
        <header className="space-y-1.5 text-center">
          <h1 className="text-[22px] font-bold tracking-tight text-[#172333]">Welcome back</h1>
          <p className="text-sm text-[#586575]">Sign in to continue your practice workspace.</p>
        </header>

        {locationState?.signOutIncomplete && (
          <FormError
            title="Sign-out could not be confirmed"
            message="Your local session was cleared, but the server did not confirm sign-out."
          />
        )}

        <FormError title="Sign-in failed" message={apiError} />

        {twoFactorChallenge ? (
          <form className="space-y-4" onSubmit={onVerify2FASubmit} noValidate>
            <div className="rounded-lg border border-[#CBDCE8] bg-[#EFF7FD] p-3 text-xs text-[#172333]">
              {twoFactorChallenge.method === 'authenticator' ? (
                <>Open your <span className="font-semibold">Google Authenticator</span> app and enter the 6-digit code for CodeONE.</>
              ) : (
                <>We sent a 6-digit verification code to <span className="font-semibold">{twoFactorChallenge.email}</span>. Enter it below to complete sign-in.</>
              )}
            </div>

            <FormInput
              id="two-factor-code"
              label="6-digit verification code"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              placeholder="123456"
              value={twoFactorCode}
              onChange={(event) => setTwoFactorCode(event.target.value.replace(/\D/g, '').slice(0, 6))}
            />

            <div className="grid gap-2 sm:grid-cols-2">
              <SecondaryButton
                onClick={() => {
                  setTwoFactorChallenge(null);
                  setTwoFactorCode('');
                  setApiError('');
                }}
              >
                Back
              </SecondaryButton>
              <PrimaryButton type="submit" isLoading={verifying2FA}>
                Verify &amp; Sign in
              </PrimaryButton>
            </div>
          </form>
        ) : (
          <>
            <OAuthButtons />
            <Divider text="or continue with email" />

            <form className="space-y-3.5" onSubmit={handleSubmit(onSubmit)} noValidate>
              <FormInput
                id="email"
                label="Email or username"
                type="text"
                autoComplete="username"
                placeholder="you@example.com or username"
                error={errors.email?.message}
                {...register('email')}
              />

              <div className="space-y-1.5">
                <PasswordInput
                  id="password"
                  label="Password"
                  autoComplete="current-password"
                  error={errors.password?.message}
                  {...register('password')}
                />
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => {
                      setRecoveryNotice('');
                      setRecoveryOpen(true);
                    }}
                    className="text-xs font-medium text-[#0875DF] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0875DF] rounded"
                  >
                    Forgot password?
                  </button>
                </div>
              </div>

              <PrimaryButton
                type="submit"
                isLoading={isSubmitting}
                icon={<LogIn className="h-4 w-4" aria-hidden="true" />}
              >
                Sign in
              </PrimaryButton>
            </form>
          </>
        )}
      </AuthCard>

      <div className="flex flex-wrap items-center justify-center gap-2.5 text-xs text-[#586575]">
        <span>New to CodeONE?</span>
        <Link
          to="/register"
          className="inline-flex h-8 items-center justify-center rounded-lg border border-[#CBDCE8] bg-[#EFF7FD] px-3.5 text-xs font-medium text-[#172333] transition-colors hover:bg-[#E2F0FB] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0875DF]"
        >
          Create an account
        </Link>
      </div>

      <AuthFooter text="Protected by Argon2id hashing and rotating HttpOnly session cookies." />

      {recoveryOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="recovery-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#172333]/40 px-4"
        >
          <AuthCard className="space-y-4">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 id="recovery-title" className="text-lg font-bold text-[#172333]">
                  Reset your password
                </h2>
                <p className="text-xs text-[#586575]">
                  Enter your account email to request a password reset link.
                </p>
              </div>
              <button
                type="button"
                aria-label="Close password recovery"
                onClick={() => setRecoveryOpen(false)}
                className="rounded p-1 text-[#586575] hover:text-[#172333] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0875DF]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {recoveryError && <FormError message={recoveryError} />}

            {recoveryNotice && (
              <div role="status" className="space-y-1.5 rounded-lg border border-[#CBDCE8] bg-[#EFF7FD] p-3 text-xs text-[#172333]">
                <p>{recoveryNotice}</p>
                {recoveryDevUrl && (
                  <a
                    href={recoveryDevUrl}
                    className="inline-block font-semibold text-[#0875DF] underline"
                  >
                    Open password reset link (local dev preview)
                  </a>
                )}
              </div>
            )}

            <form
              onSubmit={recoveryForm.handleSubmit(onRecoverySubmit)}
              className="space-y-3"
              noValidate
            >
              <FormInput
                id="recovery-email"
                label="Email address"
                type="email"
                error={recoveryForm.formState.errors.email?.message}
                {...recoveryForm.register('email')}
              />
              <div className="grid gap-2 sm:grid-cols-2">
                <SecondaryButton onClick={() => setRecoveryOpen(false)}>Close</SecondaryButton>
                <PrimaryButton type="submit" isLoading={recoveryForm.formState.isSubmitting}>
                  Send reset link
                </PrimaryButton>
              </div>
            </form>
          </AuthCard>
        </div>
      )}
    </main>
  );
}
