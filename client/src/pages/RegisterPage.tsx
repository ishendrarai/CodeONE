import { useEffect, useRef, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { Eye, EyeOff, Loader2 } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { Link, useNavigate } from 'react-router-dom';
import OAuthButtons from '../components/auth/OAuthButtons';
import { Alert, AlertDescription, AlertTitle } from '../components/primitives/alert';
import { Button } from '../components/primitives/button';
import { Input } from '../components/primitives/input';
import { Label } from '../components/primitives/label';
import { useAuth } from '../context/AuthContext';
import { signupSchema, type SignupInput } from '../schemas/auth.schema';

function detectTimezone() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}

export default function RegisterPage() {
  const [showPassword, setShowPassword] = useState(false);
  const [apiError, setApiError] = useState('');
  const errorAlertRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (apiError) {
      errorAlertRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'nearest' });
    }
  }, [apiError]);
  const { register: registerAccount } = useAuth();
  const navigate = useNavigate();
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<SignupInput>({
    resolver: zodResolver(signupSchema),
    defaultValues: {
      name: '',
      email: '',
      handle: '',
      password: '',
      confirmPassword: '',
      timezone: detectTimezone(),
    },
  });

  const onSubmit = async (values: SignupInput) => {
    setApiError('');
    try {
      await registerAccount(values);
      navigate('/onboarding', { replace: true });
    } catch (error) {
      const message =
        (error as { response?: { data?: { error?: { message?: string } } } })?.response?.data
          ?.error?.message;
      setApiError(message || 'Unable to create your account. Please try again.');
    }
  };

  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-5 bg-app-bg px-4 py-8">
      <Link to="/" className="text-base font-bold tracking-tight text-accent">CodeONE</Link>
      <section className="w-full max-w-md space-y-6 rounded-xl border border-app-border bg-app-card p-6 shadow-card sm:p-8">
        <header className="space-y-2 text-center">
          <h1 className="text-2xl font-semibold tracking-tight text-ink">Create your CodeONE account</h1>
          <p className="text-sm text-ink-secondary">Set up a personal workspace for practice, contests and review.</p>
        </header>

        {apiError && (
          <div ref={errorAlertRef}>
            <Alert variant="destructive">
              <AlertTitle>Registration failed</AlertTitle>
              <AlertDescription>{apiError}</AlertDescription>
            </Alert>
          </div>
        )}

        <OAuthButtons />
        <div className="flex items-center gap-3 text-xs text-ink-secondary">
          <span aria-hidden className="h-px flex-1 bg-app-border" />
          or sign up with email
          <span aria-hidden className="h-px flex-1 bg-app-border" />
        </div>

        <form className="space-y-3" onSubmit={handleSubmit(onSubmit)} noValidate>
          <input type="hidden" {...register('timezone')} />

          <div className="space-y-2">
            <Label htmlFor="name">Name</Label>
            <Input
              id="name"
              autoComplete="name"
              aria-invalid={Boolean(errors.name)}
              {...register('name')}
            />
            {errors.name?.message && (
              <p className="text-sm text-red-600" role="alert">{errors.name.message}</p>
            )}
          </div>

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
            <Label htmlFor="handle">Username / handle</Label>
            <Input
              id="handle"
              autoComplete="username"
              aria-invalid={Boolean(errors.handle)}
              {...register('handle')}
            />
            {errors.handle?.message && (
              <p className="text-sm text-red-600" role="alert">{errors.handle.message}</p>
            )}
          </div>

          <div className="space-y-2">
            <Label htmlFor="password">Password</Label>
            <div className="relative">
              <Input
                id="password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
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

          <div className="space-y-2">
            <Label htmlFor="confirmPassword">Confirm password</Label>
            <Input
              id="confirmPassword"
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
              aria-invalid={Boolean(errors.confirmPassword)}
              {...register('confirmPassword')}
            />
            {errors.confirmPassword?.message && (
              <p className="text-sm text-red-600" role="alert">{errors.confirmPassword.message}</p>
            )}
          </div>

          <Button type="submit" size="lg" className="w-full" disabled={isSubmitting}>
            {isSubmitting && <Loader2 aria-hidden="true" className="mr-2 h-4 w-4 animate-spin" />}
            {isSubmitting ? 'Creating account…' : 'Create account'}
          </Button>
        </form>

        <p className="text-center text-sm text-ink-secondary">
          Already have an account?{' '}
          <Link className="font-medium text-accent hover:underline" to="/login">
            Sign in
          </Link>
        </p>
      </section>
    </main>
  );
}
