import { useEffect, useRef, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { UserPlus } from 'lucide-react';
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
<<<<<<< Updated upstream
  const [showPassword, setShowPassword] = useState(false);
  const [apiError, setApiError] = useState('');
  const errorAlertRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (apiError) {
      errorAlertRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'nearest' });
    }
  }, [apiError]);
  const { register: registerAccount } = useAuth();
=======
  const { register: registerAccount, isAuthenticated, isLoading } = useAuth();
>>>>>>> Stashed changes
  const navigate = useNavigate();
  const [apiError, setApiError] = useState('');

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
      timezone: detectTimezone(),
    },
  });

  if (!isLoading && isAuthenticated) {
    return <Navigate to="/dashboard" replace />;
  }

  const onSubmit = async (values: RegisterFormValues) => {
    setApiError('');
    try {
      await registerAccount({
        name: values.name,
        email: values.email,
        password: values.password,
        confirmPassword: values.confirmPassword,
        timezone: values.timezone,
      });
      navigate('/auth/loading', {
        replace: true,
        state: { from: '/onboarding', cancelTo: '/signup' },
      });
    } catch (error) {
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

<<<<<<< Updated upstream
        {apiError && (
          <div ref={errorAlertRef}>
            <Alert variant="destructive">
              <AlertTitle>Registration failed</AlertTitle>
              <AlertDescription>{apiError}</AlertDescription>
            </Alert>
          </div>
        )}
=======
        <FormError title="Registration failed" message={apiError} />
>>>>>>> Stashed changes

        <OAuthButtons />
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

      <AuthFooter text="Authentication and email delivery require implementation." />
    </main>
  );
}
