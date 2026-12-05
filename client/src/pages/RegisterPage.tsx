import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { UserPlus, X } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { z } from 'zod';
import {
  AuthCard,
  AuthFooter,
  BrandLogo,
  Checkbox,
  Divider,
  FormError,
  FormInput,
  OAuthButtons,
  PasswordInput,
  PrimaryButton,
  SecondaryButton,
  TurnstileWidget,
  turnstileSiteKey,
} from '../components/auth';
import { useAuth } from '../context/AuthContext';

function detectTimezone() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}

const registerFormSchema = z
  .object({
    name: z.string().trim().min(1, 'Full name is required.').max(100, 'Full name is too long.'),
    email: z.string().trim().email('Enter a valid email address.').transform((val) => val.toLowerCase()),
    password: z
      .string()
      .min(12, 'Password must be at least 12 characters.')
      .max(128, 'Password must be 128 characters or fewer.')
      .regex(
        /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).+$/,
        'Include lowercase, uppercase, a number, and a symbol.',
      ),
    confirmPassword: z.string().min(1, 'Please confirm your password.'),
    acceptedRepresentativeData: z.boolean().refine((val) => val === true, {
      message: 'Please acknowledge the representative workspace notice before continuing.',
    }),
    timezone: z.string().optional(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match.',
    path: ['confirmPassword'],
  });

type RegisterFormValues = z.infer<typeof registerFormSchema>;

export default function RegisterPage() {
  const { register: registerAccount, isAuthenticated, isLoading } = useAuth();
  const navigate = useNavigate();
  const [apiError, setApiError] = useState('');
  const [termsOpen, setTermsOpen] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState('');
  const [turnstileReset, setTurnstileReset] = useState(0);
  const detectedTimezone = detectTimezone();

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RegisterFormValues>({
    resolver: zodResolver(registerFormSchema),
    defaultValues: {
      name: '',
      email: '',
      password: '',
      confirmPassword: '',
      acceptedRepresentativeData: false,
      timezone: detectedTimezone,
    },
  });

  if (!isLoading && isAuthenticated) {
    return <Navigate to="/dashboard" replace />;
  }

  const onSubmit = async (values: RegisterFormValues) => {
    if (turnstileSiteKey && !turnstileToken) {
      setApiError('Please complete the Cloudflare verification before creating an account.');
      return;
    }
    setApiError('');
    try {
      await registerAccount({
        name: values.name,
        email: values.email,
        password: values.password,
        timezone: values.timezone,
        ...(turnstileToken ? { turnstileToken } : {}),
      });
      navigate('/auth/loading', {
        replace: true,
        state: { from: '/onboarding', cancelTo: '/signup' },
      });
    } catch (error) {
      setTurnstileToken('');
      setTurnstileReset((prev) => prev + 1);
      const message =
        (error as { response?: { data?: { error?: { message?: string } } } })?.response?.data
          ?.error?.message;
      setApiError(message || 'Unable to create your account. Please try again.');
    }
  };

  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-5 bg-[#EFF8FF] px-4 py-8">
      <BrandLogo size="lg" />

      <AuthCard className="space-y-5">
        <header className="space-y-1.5 text-center">
          <h1 className="text-[22px] font-bold tracking-tight text-[#172333]">
            Create your CodeONE account
          </h1>
          <p className="text-sm text-[#586575]">
            Set up a personal workspace for practice, contests and review.
          </p>
        </header>

        <FormError title="Registration failed" message={apiError} />

        <OAuthButtons
          turnstileToken={turnstileToken}
          onRequireTurnstile={() =>
            setApiError('Please complete the Cloudflare verification before continuing.')
          }
        />
        <Divider text="or sign up with email" />

        <form className="space-y-3.5" onSubmit={handleSubmit(onSubmit)} noValidate>
          <input type="hidden" {...register('timezone')} />

          <FormInput
            id="name"
            label="Full name"
            autoComplete="name"
            error={errors.name?.message}
            {...register('name')}
          />

          <FormInput
            id="email"
            label="Email address"
            type="email"
            autoComplete="email"
            error={errors.email?.message}
            {...register('email')}
          />

          <PasswordInput
            id="password"
            label="Password"
            autoComplete="new-password"
            error={errors.password?.message}
            {...register('password')}
          />
          <p className="text-[11px] text-[#586575]">
            Use 12+ characters with uppercase, lowercase, a number, and a symbol.
          </p>

          <PasswordInput
            id="confirmPassword"
            label="Confirm password"
            autoComplete="new-password"
            error={errors.confirmPassword?.message}
            {...register('confirmPassword')}
          />

          <Checkbox
            id="acceptedRepresentativeData"
            label="I understand this workspace currently uses representative data"
            error={errors.acceptedRepresentativeData?.message}
            {...register('acceptedRepresentativeData')}
          />

          <p className="text-[11px] text-[#586575]">
            By creating an account, you agree to our{' '}
            <button
              type="button"
              onClick={() => setTermsOpen(true)}
              className="rounded font-medium text-[#0875DF] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0875DF]"
            >
              Terms and Conditions
            </button>
            .
          </p>

          <p className="text-[11px] text-[#586575]">
            Detected timezone: <span className="font-mono font-medium text-[#172333]">{detectedTimezone}</span> (editable in Settings)
          </p>

          <TurnstileWidget
            onVerify={setTurnstileToken}
            onExpire={() => setTurnstileToken('')}
            resetCounter={turnstileReset}
          />

          <PrimaryButton
            type="submit"
            isLoading={isSubmitting}
            icon={<UserPlus className="h-4 w-4" aria-hidden="true" />}
          >
            Create account
          </PrimaryButton>
        </form>

        <p className="text-center text-xs text-[#586575]">
          Already have an account?{' '}
          <Link
            to="/login"
            className="font-medium text-[#0875DF] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0875DF] rounded"
          >
            Sign in
          </Link>
        </p>
      </AuthCard>

      <AuthFooter text="Protected by Argon2id hashing and rotating HttpOnly session cookies." />

      {termsOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="terms-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#172333]/40 px-4"
        >
          <AuthCard className="space-y-4">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 id="terms-title" className="text-lg font-bold text-[#172333]">
                  Terms and Conditions
                </h2>
                <p className="text-xs text-[#586575]">
                  CodeONE workspace terms, data handling, and usage guidelines.
                </p>
              </div>
              <button
                type="button"
                aria-label="Close terms and conditions"
                onClick={() => setTermsOpen(false)}
                className="rounded p-1 text-[#586575] hover:text-[#172333] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0875DF]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="max-h-64 space-y-3 overflow-y-auto rounded-lg border border-[#CBDCE8] bg-[#F8FBFE] p-3.5 text-xs leading-relaxed text-[#334155]">
              <div>
                <h3 className="font-semibold text-[#172333]">1. Account &amp; Workspace Usage</h3>
                <p>
                  You are responsible for keeping your login credentials secure. CodeONE provides personal analytics, contest tracking, and practice tools for individual competitive programming use.
                </p>
              </div>
              <div>
                <h3 className="font-semibold text-[#172333]">2. Representative Data &amp; Platform Syncing</h3>
                <p>
                  Some workspace views may display representative sample data until you link and sync your external competitive programming handles. Linked handles are synced using public profile endpoints.
                </p>
              </div>
              <div>
                <h3 className="font-semibold text-[#172333]">3. Privacy &amp; Security</h3>
                <p>
                  Passwords are hashed with Argon2id and sessions use rotating HttpOnly cookies. OAuth sign-in via Google or GitHub only accesses your verified email, display name, and avatar.
                </p>
              </div>
              <div>
                <h3 className="font-semibold text-[#172333]">4. Data Control &amp; Deletion</h3>
                <p>
                  You can export your workspace data or permanently delete your account at any time from Settings.
                </p>
              </div>
            </div>

            <SecondaryButton onClick={() => setTermsOpen(false)}>Close</SecondaryButton>
          </AuthCard>
        </div>
      )}
    </main>
  );
}
