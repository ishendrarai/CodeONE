import { getApiUrl } from '../../services/api';
import { secondaryButtonClasses } from './SecondaryButton';

export default function OAuthButtons() {
  return (
    <div className="grid gap-2.5">
      <a href={getApiUrl('/auth/google')} className={secondaryButtonClasses}>
        Continue with Google
      </a>
      <a href={getApiUrl('/auth/github')} className={secondaryButtonClasses}>
        Continue with GitHub
      </a>
    </div>
  );
}
