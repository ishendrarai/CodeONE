import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { Eye, EyeOff, Loader2 } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import OAuthButtons from '../components/auth/OAuthButtons';
import { Alert, AlertDescription, AlertTitle } from '../components/primitives/alert';
import { Button } from '../components/primitives/button';
import { Input } from '../components/primitives/input';
import { Label } from '../components/primitives/label';
import { useAuth } from '../context/AuthContext';
import { loginSchema, type LoginInput } from '../schemas/auth.schema';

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
  const [showPassword, setShowPassword] = useState(false);
  const [apiError, setApiError] = useState(() =>
    getInitialAuthError(location.search, location.state?.authError),
  );
  const { login } = useAuth();
  const navigate = useNavigate();
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });

  const onSubmit = async (values: LoginInput) => {
    setApiError('');
    try {
      await login(values);
      navigate(location.state?.from || '/dashboard', { replace: true });
    } catch (error) {
      const message =
        (error as { response?: { data?: { error?: { message?: string } } } })?.response?.data
          ?.error?.message;
      setApiError(message || 'Unable to sign in. Check your credentials and try again.');
    }
  };

  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-5 bg-app-bg px-4 py-8">
      <Link to="/" className="text-base font-bold tracking-tight text-accent">
        CodeONE
      </Link>
      <section className="w-full max-w-md space-y-6 rounded-xl border border-app-border bg-app-card p-6 shadow-card sm:p-8">
        <header className="space-y-2 text-center">
          <h1 className="text-2xl font-semibold tracking-tight text-ink">Welcome back</h1>
          <p className="text-sm text-ink-secondary">Sign in to continue your practice workspace.</p>
        </header>

        {location.state?.signOutIncomplete && (
          <Alert variant="destructive">
            <AlertTitle>Sign-out could not be confirmed</AlertTitle>
            <AlertDescription>
              Your local session was cleared, but the server did not confirm sign-out.
            </AlertDescription>
          </Alert>
        )}

        {apiError && (
          <Alert variant="destructive">
            <AlertTitle>Sign-in failed</AlertTitle>
            <AlertDescription>{apiError}</AlertDescription>
          </Alert>
        )}

        <OAuthButtons />
        <div className="flex items-center gap-3 text-xs text-ink-secondary">
          <span aria-hidden className="h-px flex-1 bg-app-border" />
          or continue with email
          <span aria-hidden className="h-px flex-1 bg-app-border" />
        </div>

        <form className="space-y-4" onSubmit={handleSubmit(onSubmit)} noValidate>
          <div className="space-y-2">
            <Label htmlFor="email">Email</Label>
            <Input
              id="email"
              type="email"
              autoComplete="email"
              aria-invalid={Boolean(errors.email)}
              {...register('email')}
            />
            {errors.email?.message && (
              <p className="text-sm text-red-600" role="alert">{errors.email.message}</p>
            )}
          </div>

          <div className="space-y-2">
            <Label htmlFor="password">Password</Label>
            <div className="relative">
              <Input
                id="password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                aria-invalid={Boolean(errors.password)}
                className="pr-10"
                {...register('password')}
              />
              <button
                type="button"
                className="absolute inset-y-0 right-0 flex items-center px-3 text-ink-muted hover:text-ink"
                onClick={() => setShowPassword((visible) => !visible)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            {errors.password?.message && (
              <p className="text-sm text-red-600" role="alert">{errors.password.message}</p>
            )}
          </div>

          <Button type="submit" size="lg" className="w-full" disabled={isSubmitting}>
            {isSubmitting && <Loader2 aria-hidden="true" className="mr-2 h-4 w-4 animate-spin" />}
            {isSubmitting ? 'Signing in…' : 'Sign in'}
          </Button>
        </form>
      </section>
      <p className="flex flex-wrap items-center justify-center gap-2 text-sm text-ink-secondary">
        New to CodeONE?{' '}
        <Link className="rounded-md border border-app-border bg-app-card px-3 py-2 font-medium text-accent hover:bg-app-hover" to="/register">
          Create an account
        </Link>
      </p>
    </main>
  );
}
