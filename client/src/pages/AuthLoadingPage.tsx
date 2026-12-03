import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  AuthCard,
  AuthFooter,
  BrandLogo,
  FormError,
  LoadingSpinner,
  ProgressBar,
  SecondaryButton,
} from '../components/auth';
import { useAuth } from '../context/AuthContext';

const VERIFICATION_TIMEOUT_MS = 8000;

export default function AuthLoadingPage() {
  const { isAuthenticated, isLoading } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [timedOut, setTimedOut] = useState(false);

  const destination = (location.state as { from?: string } | null)?.from || '/dashboard';
  const cancelDestination = (location.state as { cancelTo?: string } | null)?.cancelTo || '/login';

  useEffect(() => {
    if (!isLoading && isAuthenticated) {
      navigate(destination, { replace: true });
    }
  }, [isLoading, isAuthenticated, destination, navigate]);

  useEffect(() => {
    if (!isLoading) return undefined;
    const timer = window.setTimeout(() => setTimedOut(true), VERIFICATION_TIMEOUT_MS);
    return () => window.clearTimeout(timer);
  }, [isLoading]);

  const verificationFailed = timedOut || (!isLoading && !isAuthenticated);

  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-5 bg-[#EFF8FF] px-4 py-10">
      <BrandLogo size="lg" />

      <AuthCard className="space-y-5 text-center">
        {!verificationFailed ? (
          <>
            <LoadingSpinner />

            <div role="status" aria-live="polite" className="space-y-1.5">
              <h1 className="text-[20px] font-bold tracking-tight text-[#172333]">
                Checking your session
              </h1>
              <p className="text-sm leading-relaxed text-[#586575]">
                Please wait while CodeONE verifies the representative authentication state.
              </p>
            </div>

            <ProgressBar indeterminate label="Verifying authentication session" />

            <div className="flex justify-center">
              <span className="inline-flex items-center rounded-md bg-[#E3EFFB] px-3 py-1 text-xs font-medium text-[#172333]">
                Authentication loading
              </span>
            </div>

            <SecondaryButton onClick={() => navigate(cancelDestination, { replace: true })}>
              Cancel
            </SecondaryButton>
          </>
        ) : (
          <div className="space-y-4 text-left">
            <div className="space-y-1 text-center">
              <h1 className="text-[20px] font-bold tracking-tight text-[#172333]">
                Session verification failed
              </h1>
              <p className="text-sm text-[#586575]">
                {timedOut
                  ? 'Verification took too long and was stopped.'
                  : 'Your session is missing or has expired.'}
              </p>
            </div>

            <FormError
              message={
                timedOut
                  ? 'Unable to reach the authentication service. Please sign in again.'
                  : 'Please sign in or create an account to continue.'
              }
            />

            <div className="grid gap-2.5 sm:grid-cols-2">
              <Link
                to="/login"
                className="inline-flex h-10 items-center justify-center rounded-lg bg-[#0875DF] px-4 text-sm font-semibold text-white hover:bg-[#0663BF]"
              >
                Return to Login
              </Link>
              <Link
                to="/signup"
                className="inline-flex h-10 items-center justify-center rounded-lg border border-[#CBDCE8] bg-[#EFF7FD] px-4 text-sm font-medium text-[#172333] hover:bg-[#E2F0FB]"
              >
                Sign Up
              </Link>
            </div>
          </div>
        )}
      </AuthCard>

      <AuthFooter text="Authentication status is representative until implementation is verified." />
    </main>
  );
}
