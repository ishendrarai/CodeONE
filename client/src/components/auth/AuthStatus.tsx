import { Link } from 'react-router-dom';
import AuthCard from './AuthCard';
import BrandLogo from './BrandLogo';
import LoadingSpinner from './LoadingSpinner';
import ProgressBar from './ProgressBar';
import { secondaryButtonClasses } from './SecondaryButton';

export default function AuthStatus({ title, description, canCancel = false }: {
  title: string;
  description?: string;
  canCancel?: boolean;
}) {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-5 bg-[#EFF8FF] px-4 py-10">
      <BrandLogo size="lg" />
      <AuthCard className="space-y-5 text-center">
        <LoadingSpinner />
        <div role="status" aria-live="polite" className="space-y-1.5">
          <h1 className="text-[20px] font-bold tracking-tight text-[#172333]">{title}</h1>
          {description && <p className="text-sm text-[#586575]">{description}</p>}
        </div>
        <ProgressBar indeterminate label={title} />
        {canCancel && (
          <Link to="/login" className={secondaryButtonClasses}>
            Cancel
          </Link>
        )}
      </AuthCard>
    </main>
  );
}
