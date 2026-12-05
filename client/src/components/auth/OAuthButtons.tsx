import type { MouseEvent } from 'react';
import { getApiUrl } from '../../services/api';
import { secondaryButtonClasses } from './SecondaryButton';
import { turnstileSiteKey } from './TurnstileWidget';

interface OAuthButtonsProps {
  turnstileToken?: string;
  onRequireTurnstile?: () => void;
}

export default function OAuthButtons({ turnstileToken, onRequireTurnstile }: OAuthButtonsProps) {
  const buildOAuthHref = (path: string) => {
    const base = getApiUrl(path);
    if (!turnstileToken) return base;
    const sep = base.includes('?') ? '&' : '?';
    return `${base}${sep}turnstileToken=${encodeURIComponent(turnstileToken)}`;
  };

  const handleOAuthClick = (event: MouseEvent<HTMLAnchorElement>) => {
    if (turnstileSiteKey && !turnstileToken) {
      event.preventDefault();
      onRequireTurnstile?.();
    }
  };

  return (
    <div className="grid gap-2.5">
      <a
        href={buildOAuthHref('/auth/google')}
        onClick={handleOAuthClick}
        className={secondaryButtonClasses}
      >
        Continue with Google
      </a>
      <a
        href={buildOAuthHref('/auth/github')}
        onClick={handleOAuthClick}
        className={secondaryButtonClasses}
      >
        Continue with GitHub
      </a>
    </div>
  );
}
