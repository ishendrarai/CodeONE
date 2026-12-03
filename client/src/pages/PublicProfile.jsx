import React, { useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { Share2, Check, ArrowLeft } from 'lucide-react';
import Card from '../components/ui/Card';
import Badge from '../components/ui/Badge';
import Button from '../components/ui/Button';
import Heatmap from '../components/charts/Heatmap';
import { useAuth } from '../context/AuthContext';
import { useDashboard } from '../hooks/useAnalytics';
import { usePlatformAccounts } from '../hooks/useProfile';

export default function PublicProfile() {
  const { handle } = useParams();
  const { user } = useAuth();
  const { data } = useDashboard();
  const { data: accounts = [] } = usePlatformAccounts(user?.id);
  const [copied, setCopied] = useState(false);

  const displayName = user?.name || handle || 'CodeONE User';
  const displayUsername = user?.settings?.username || handle;
  const initials = displayName
    .split(' ')
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const handleShare = () => {
    navigator.clipboard.writeText(window.location.href);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="min-h-screen bg-app-bg text-ink py-10 px-4 sm:px-6">
      <div className="max-w-4xl mx-auto space-y-6">
        <div className="flex items-center justify-between">
          <Link
            to="/dashboard"
            className="inline-flex items-center gap-1.5 text-xs font-mono text-ink-secondary hover:text-ink"
          >
            <ArrowLeft size={13} />
            <span>Back to Dashboard</span>
          </Link>

          <Button
            size="sm"
            variant="secondary"
            onClick={handleShare}
            leftIcon={copied ? <Check size={12} className="text-verdict-ac" /> : <Share2 size={12} />}
          >
            {copied ? 'Link Copied!' : 'Share Public Card'}
          </Button>
        </div>

        <Card className="p-6 sm:p-8 bg-white space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-6">
            <div className="flex items-start gap-4">
              <div className="w-16 h-16 rounded-2xl bg-ink text-white flex items-center justify-center font-mono text-xl font-bold shrink-0 shadow-sm">
                {initials}
              </div>

              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-xl font-bold text-ink">{displayName}</h1>
                  {displayUsername && (
                    <span className="text-xs font-mono text-ink-muted">@{displayUsername}</span>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  {accounts.map((acc) => (
                    <Badge key={acc.id} variant="accent" size="xs">
                      {acc.platformName}: @{acc.username} {acc.rating ? `(${acc.rating})` : ''}
                    </Badge>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex gap-6 font-mono text-sm">
              <div>
                <div className="text-ink-muted text-xs">Solved</div>
                <div className="text-xl font-bold">{data?.totalSolved || 0}</div>
              </div>
              <div>
                <div className="text-ink-muted text-xs">Streak</div>
                <div className="text-xl font-bold">{data?.currentStreak || 0}d</div>
              </div>
            </div>
          </div>

          <Heatmap data={data?.heatmap || []} />
        </Card>

        {/* Footer Credit */}
        <div className="text-center font-mono text-[11px] text-ink-muted py-4">
          Verified by <span className="font-bold text-ink">CodeONE</span> • Zero-Credential Aggregation
        </div>
      </div>
    </div>
  );
}
