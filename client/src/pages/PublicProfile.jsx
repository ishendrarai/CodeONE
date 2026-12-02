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
                <h1 className="text-xl font-bold text-ink">{displayName}</h1>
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
<<<<<<< Updated upstream

        {/* ─── 365-Day Activity Heatmap ─── */}
        {data?.heatmap && (
          <Card className="p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-sm font-semibold text-ink">365-Day Activity Telemetry</h2>
              <span className="text-xs font-mono text-ink-muted">
                {data.heatmap.filter((d) => (d.count || 0) > 0).length} Active Days
              </span>
            </div>
            <Heatmap data={data.heatmap} />
          </Card>
        )}

        {/* ─── Top Topic Proficiencies ─── */}
        <Card className="p-6">
          <h2 className="text-sm font-semibold text-ink mb-1">Top Algorithmic Proficiencies</h2>
          <p className="text-xs text-ink-secondary mb-4">Verified Accepted submissions by topic</p>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {[
              { topic: 'Bit Manipulation', count: 37, accuracy: 88, tag: 'Super Strong' },
              { topic: 'Greedy Algorithms', count: 56, accuracy: 82, tag: 'Very Strong' },
              { topic: 'Binary Search', count: 41, accuracy: 76, tag: 'Strong' },
            ].map((t) => (
              <div key={t.topic} className="p-3 bg-app-bg border border-app-border rounded-xl space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-ink">{t.topic}</span>
                  <Badge variant="success" size="xs">
                    {t.accuracy}% AC
                  </Badge>
                </div>
                <p className="text-[11px] font-mono text-ink-muted">{t.count} solved</p>
              </div>
            ))}
          </div>
        </Card>

        {/* ─── Recent Contests ─── */}
        <Card className="p-6">
          <h2 className="text-sm font-semibold text-ink mb-1">Recent Contest Participations</h2>
          <p className="text-xs text-ink-secondary mb-4">Official rated competition record</p>

          <div className="divide-y divide-app-border">
            {[
              { name: 'Codeforces Round 984 (Div. 3)', rank: 412, delta: '+48', date: 'Nov 18, 2024' },
              { name: 'AtCoder Beginner Contest 387', rank: 820, delta: '+24', date: 'Nov 12, 2024' },
              { name: 'Codeforces Round 983 (Div. 2)', rank: 1890, delta: '-32', date: 'Nov 04, 2024' },
            ].map((c, i) => (
              <div key={i} className="py-2.5 flex items-center justify-between text-xs font-mono">
                <div>
                  <p className="font-semibold text-ink">{c.name}</p>
                  <p className="text-[11px] text-ink-muted">{c.date} • Rank #{c.rank}</p>
                </div>
                <span className={`font-bold ${c.delta.startsWith('+') ? 'text-verdict-ac' : 'text-verdict-wa'}`}>
                  {c.delta}
                </span>
              </div>
            ))}
          </div>
        </Card>

        {/* Footer Credit */}
        <div className="text-center font-mono text-[11px] text-ink-muted py-4">
          Verified by <span className="font-bold text-ink">CodeONE</span> • Zero-Credential Aggregation
        </div>
=======
>>>>>>> Stashed changes
      </div>
    </div>
  );
}
