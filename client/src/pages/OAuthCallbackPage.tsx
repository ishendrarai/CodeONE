import { useEffect, useRef } from 'react';
import AuthStatus from '../components/auth/AuthStatus';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

const useMockAuth = import.meta.env.VITE_USE_MOCK_AUTH === 'true';

export default function OAuthCallbackPage() {
  const { hydrateOAuthSession } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;

    const query = new URLSearchParams(location.search);
    const hash = new URLSearchParams(location.hash.replace(/^#/, ''));
    const authError = query.get('error') || hash.get('error');
    const authorizationCode = query.get('code');
    const hashAccessToken = hash.get('access_token');
    const requiresTwoFactor = hash.get('requires_2fa') === '1';
    const challengeToken = hash.get('challenge_token');

    if (authError) {
      navigate('/login', {
        replace: true,
        state: { authError: query.get('error_description') || authError },
      });
      return;
    }

    if (requiresTwoFactor && challengeToken) {
      navigate('/login', {
        replace: true,
        state: {
          twoFactorChallenge: {
            challengeToken,
            email: hash.get('email') || '',
            method: hash.get('method') === 'authenticator' ? 'authenticator' : 'email',
          },
        },
      });
      return;
    }

    if (!useMockAuth && !authorizationCode && !hashAccessToken && !query.has('state')) {
      navigate('/login', {
        replace: true,
        state: { authError: 'The identity provider returned an incomplete sign-in response.' },
      });
      return;
    }

    void hydrateOAuthSession()
      .then(() => navigate('/dashboard', { replace: true }))
      .catch(() =>
        navigate('/login', {
          replace: true,
          state: { authError: 'Unable to complete sign-in. Please try again.' },
        }),
      );
  }, [hydrateOAuthSession, location.hash, location.search, navigate]);

  return <AuthStatus title="Finishing sign-in" description="CodeONE is verifying your sign-in with the identity provider." />;
}
