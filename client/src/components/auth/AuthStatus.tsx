import { Loader2 } from 'lucide-react';
import { Link } from 'react-router-dom';

export default function AuthStatus({ title, description, canCancel = false }: {
  title: string;
  description?: string;
  canCancel?: boolean;
}) {
  return (
    <main className="grid min-h-screen place-items-center bg-app-bg px-4 py-10">
      <div className="w-full max-w-md space-y-6 text-center">
        <Link to="/" className="text-xl font-bold tracking-tight text-accent">CodeONE</Link>
        <section className="space-y-5 rounded-xl border border-app-border bg-app-card p-6 shadow-card sm:p-8">
          <div role="status" className="space-y-3">
            <Loader2 aria-hidden className="mx-auto h-8 w-8 animate-spin text-accent motion-reduce:animate-none" />
            <h1 className="text-xl font-semibold tracking-tight">{title}</h1>
            {description && <p className="text-sm text-ink-secondary">{description}</p>}
          </div>
          <div aria-hidden className="auth-progress h-2 overflow-hidden rounded-full bg-accent-subtle" />
          {canCancel && (
            <Link to="/login" className="block rounded-md border border-app-border bg-app-bg p-2 text-sm font-medium hover:bg-app-hover">
              Cancel
            </Link>
          )}
        </section>
      </div>
    </main>
  );
}
