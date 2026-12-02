import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { KeyRound } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { Link, useSearchParams } from 'react-router-dom';
import { z } from 'zod';
import {
  AuthCard,
  AuthFooter,
  BrandLogo,
  FormError,
  PasswordInput,
  PrimaryButton,
} from '../components/auth';
import { resetPassword } from '../services/authService';

const resetSchema = z
  .object({
    password: z
      .string()
      .min(12, 'Password must be at least 12 characters.')
      .max(128, 'Password must be 128 characters or fewer.')
      .regex(
        /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).+$/,
        'Include lowercase, uppercase, a number, and a symbol.',
      ),
    confirmPassword: z.string().min(1, 'Please confirm your password.'),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match.',
    path: ['confirmPassword'],
  });

type ResetValues = z.infer<typeof resetSchema>;

export default function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') || '';
  const [apiError, setApiError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ResetValues>({
    resolver: zodResolver(resetSchema),
    defaultValues: { password: '', confirmPassword: '' },
  });

  const onSubmit = async ({ password }: ResetValues) => {
    setApiError('');
    try {
      const res = await resetPassword(token, password);
      setSuccessMessage(res?.message || 'Your password has been reset. Please sign in.');
    } catch (error) {
      const message =
        (error as { response?: { data?: { error?: { message?: string } } } })?.response?.data
          ?.error?.message;
      setApiError(message || 'Unable to reset password. Request a new reset link.');
    }
  };

  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-5 bg-[#EFF8FF] px-4 py-10">
      <BrandLogo size="lg" />

      <AuthCard className="space-y-5">
        <header className="space-y-1 text-center">
          <h1 className="text-[22px] font-bold tracking-tight text-[#172333]">Set new password</h1>
          <p className="text-sm text-[#586575]">Choose a strong password for your CodeONE account.</p>
        </header>

        <FormError message={!token ? 'Missing password reset token.' : apiError} />

        {successMessage ? (
          <div className="space-y-4">
            <p role="status" className="rounded-lg border border-[#CBDCE8] bg-[#EFF7FD] p-3 text-sm text-[#172333]">
              {successMessage}
            </p>
            <Link
              to="/login"
              className="inline-flex h-10 w-full items-center justify-center rounded-lg bg-[#0875DF] px-4 text-sm font-semibold text-white hover:bg-[#0663BF]"
            >
              Sign in
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-3.5" noValidate>
            <PasswordInput
              id="password"
              label="New password"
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
            <PrimaryButton
              type="submit"
              disabled={!token}
              isLoading={isSubmitting}
              icon={<KeyRound className="h-4 w-4" aria-hidden="true" />}
            >
              Reset password
            </PrimaryButton>
          </form>
        )}
      </AuthCard>

      <AuthFooter text="Password resets revoke active sessions for security." />
    </main>
  );
}
