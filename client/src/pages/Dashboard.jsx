import React from 'react';
import { Link } from 'react-router-dom';
import {
  Code2,
  Flame,
  Trophy,
  RefreshCw,
  ArrowRight,
  CheckCircle,
  Zap,
} from 'lucide-react';
import Card from '../components/ui/Card';
import Badge from '../components/ui/Badge';
import Button from '../components/ui/Button';
import Heatmap from '../components/charts/Heatmap';
import RatingChart from '../components/charts/RatingChart';
import DifficultyChart from '../components/charts/DifficultyChart';
import TopicBars from '../components/charts/TopicBars';
import { useAuth } from '../context/AuthContext';
import { useCountdown } from '../hooks/useCountdown';
import { useCountUp } from '../hooks/useCountUp';
import { useDashboard } from '../hooks/useAnalytics';
import { usePlatformAccounts } from '../hooks/useProfile';
import { usePlatformSync } from '../hooks/usePlatformSync';
import { formatTimeAgo, getVerdictBadgeClass } from '../lib/format';

function ContestCountdown({ targetTime }) {
  const countdown = useCountdown(targetTime);
  return (
    <div className="text-right font-mono bg-white border border-app-border px-3 py-1.5 rounded-lg shadow-sm">
      <div className="text-sm font-bold text-accent tabular">
        {countdown.hours}h {countdown.minutes}m {countdown.seconds}s
      </div>
      <div className="text-[9px] uppercase tracking-wider text-ink-muted">Ticking Live</div>
    </div>
  );
}

export default function Dashboard() {
  const { user } = useAuth();
  const dashboardQuery = useDashboard();
  const accountsQuery = usePlatformAccounts(user?.id);

  const data = dashboardQuery.data;
  const accounts = accountsQuery.data || [];
  const cfAccount = accounts.find((a) => a.platformName === 'codeforces');
  const sync = usePlatformSync(cfAccount?.id);

  const nextContestTime = data?.upcomingContests?.[0]?.startTime;

  const solvedCount = useCountUp(data?.totalSolved || 0, 700);
  const streakDays = useCountUp(data?.currentStreak || 0, 700);
  const cfRating = useCountUp(cfAccount?.rating || 0, 700);

  const handleSyncPlatform = () => {
    if (!cfAccount?.id) return;
    sync.start.mutate();
  };

  if (dashboardQuery.isPending) {
    return (
      <div className="space-y-6">
        <div className="h-8 w-48 bg-app-hover rounded animate-pulse" />
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 bg-white border border-app-border rounded-card animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* Top Header & Greeting */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="max-w-full break-words text-xl font-bold tracking-tight text-ink">
              Welcome back{user?.name ? `, ${user.name}` : ''}
            </h1>
          </div>
          <p className="text-xs text-ink-secondary mt-0.5">
            Live practice activity, contests, and synced platform progress.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Link to="/onboarding">
            <Button size="sm" variant="secondary">
              {accounts.length > 0 ? 'Manage Handles' : 'Connect Codeforces'}
            </Button>
          </Link>
          {cfAccount && (
            <Button
              size="sm"
              onClick={handleSyncPlatform}
              loading={sync.start.isPending || sync.isSyncing}
              leftIcon={<RefreshCw size={12} />}
            >
              Sync Codeforces
            </Button>
          )}
        </div>
      </div>

<<<<<<< Updated upstream
      {/* ─── "Today" Focus Banner ─── */}
      <Card className="p-5 bg-gradient-to-r from-app-card to-accent-subtle/40 border-app-border">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-center">
          {/* Daily Goal Ring */}
          <div className="flex items-center gap-4">
            <ProgressRing progress={100} size={54} strokeWidth={5}>
              <span className="font-mono text-xs font-bold text-ink">2/2</span>
            </ProgressRing>
            <div>
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-semibold text-ink">Daily Goal Met</span>
                <CheckCircle size={13} className="text-verdict-ac" />
              </div>
              <p className="text-[11px] text-ink-secondary mt-0.5">2 Accepted submissions logged today</p>
            </div>
          </div>

          {/* Current Streak Status */}
          <div className="flex items-center gap-3.5 md:border-x md:border-app-border md:px-6">
            <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-600 shrink-0">
              <Flame size={20} className="fill-amber-500" />
            </div>
            <div>
              <div className="flex items-baseline gap-1.5">
                <span className="font-mono text-lg font-bold text-ink">19 Days</span>
                <span className="text-[10px] font-mono text-ink-muted">(Best: 42d)</span>
              </div>
              <p className="text-[11px] text-ink-secondary mt-0.5">Next milestone: 21 Days (3 wks)</p>
            </div>
          </div>

          {/* Next Contest Live Ticking Countdown */}
          <div className="flex items-center justify-between md:pl-2">
            <div>
              <p className="mono-label">Next Live Contest</p>
              <p className="text-xs font-bold text-ink truncate mt-0.5 max-w-[180px]">
                {data.upcomingContests?.[0]?.title}
              </p>
              <p className="text-[10px] font-mono text-verdict-ac font-semibold">Registered</p>
            </div>
            <ContestCountdown targetTime={nextContestTime} />
          </div>
        </div>
      </Card>

      {/* ─── Four Key Stat Cards (Count-Up Numbers) ─── */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="p-4">
          <div className="flex items-center justify-between mb-2">
            <span className="mono-label">Total Solved</span>
            <Code2 size={15} className="text-ink-muted" />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="font-mono text-2xl font-bold text-ink tabular">{solvedCount}</span>
            <span className="text-xs font-mono text-verdict-ac font-semibold">+14 this wk</span>
          </div>
          <p className="text-[11px] text-ink-muted mt-1">Across CF (684) & AtCoder (295)</p>
        </Card>

        <Card className="p-4">
          <div className="flex items-center justify-between mb-2">
            <span className="mono-label">Active Streak</span>
            <Flame size={15} className="text-amber-500 fill-amber-500" />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="font-mono text-2xl font-bold text-ink tabular">{streakDays}d</span>
            <span className="text-xs font-mono text-ink-muted">214 active / 365d</span>
          </div>
          <p className="text-[11px] text-ink-muted mt-1">Single-hue timezone engine</p>
        </Card>

        <Card className="p-4">
          <div className="flex items-center justify-between mb-2">
            <span className="mono-label">Codeforces Rating</span>
            <Trophy size={15} className="text-[#1890FF]" />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="font-mono text-2xl font-bold text-[#1890FF] tabular">{cfRating}</span>
            <span className="text-xs font-mono text-ink-muted">Peak: 1,845</span>
          </div>
          <p className="text-[11px] text-ink-muted mt-1">Candidate Master candidate</p>
        </Card>

        <Card className="p-4">
          <div className="flex items-center justify-between mb-2">
            <span className="mono-label">Global Percentile</span>
            <span className="w-2 h-2 rounded-full bg-verdict-ac" />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="font-mono text-2xl font-bold text-ink tabular">Top 1.6%</span>
            <span className="text-xs font-mono text-ink-muted">#1,204</span>
          </div>
          <p className="text-[11px] text-ink-muted mt-1">Based on active CF competitors</p>
        </Card>
      </div>

      {/* ─── 365-Day Single-Hue Heatmap Section ─── */}
      <Card className="p-6">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-sm font-semibold text-ink">365-Day Activity Heatmap</h2>
            <p className="text-xs text-ink-secondary mt-0.5">
              Consolidated Accepted submissions across all verified platforms
            </p>
          </div>
          <Badge variant="neutral" size="xs">
            Past 12 Months
          </Badge>
        </div>

        <Heatmap data={data.heatmap} />
      </Card>

      {/* ─── Charts Row: Rating Progression & Difficulty Distribution ─── */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Rating Progression Line Chart */}
        <Card className="p-6 lg:col-span-2">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-sm font-semibold text-ink">Rating Trajectory</h2>
              <p className="text-xs text-ink-secondary mt-0.5">
                Official contest rating changes with 1900 CM milestone threshold
              </p>
            </div>
            <Badge variant="codeforces" size="xs">
              Codeforces & AtCoder
            </Badge>
          </div>

          <RatingChart />
        </Card>

        {/* Difficulty Distribution Donut */}
        <Card className="p-6">
          <div className="mb-4">
            <h2 className="text-sm font-semibold text-ink">Problem Difficulty</h2>
            <p className="text-xs text-ink-secondary mt-0.5">Verified solved distribution</p>
          </div>

          <DifficultyChart />
        </Card>
      </div>

      {/* ─── Topic Strength & Weakness Diagnosis ─── */}
      <Card className="p-6">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-sm font-semibold text-ink">Algorithmic Topic Mastery</h2>
            <p className="text-xs text-ink-secondary mt-0.5">
              Rule-based weakness diagnostic flagging sub-50% accuracy areas
            </p>
          </div>
          <Link to="/problems?tab=recommended" className="text-xs font-semibold text-accent hover:underline flex items-center gap-1">
            <span>Recommended Sets</span>
            <ArrowRight size={12} />
          </Link>
        </div>

        <TopicBars topics={data.topics} />
      </Card>

      {/* ─── Bottom Row: Recent Submissions & Connected Platforms ─── */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Recent Submissions Table */}
        <Card className="p-6 lg:col-span-2">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-semibold text-ink">Recent Submissions</h2>
            <Link to="/problems" className="text-xs font-mono text-accent hover:underline">
              View All ({data.stats.totalSolved}) →
            </Link>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs font-mono">
              <thead>
                <tr className="border-b border-app-border text-ink-muted text-[10px] uppercase">
                  <th className="pb-2 font-medium">Problem</th>
                  <th className="pb-2 font-medium">Platform</th>
                  <th className="pb-2 font-medium">Verdict</th>
                  <th className="pb-2 font-medium">Rating</th>
                  <th className="pb-2 font-medium">Lang</th>
                  <th className="pb-2 font-medium text-right">Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-app-border">
                {data.recentSubmissions.map((sub) => (
                  <tr key={sub.id} className="hover:bg-app-bg transition-colors">
                    <td className="py-2.5 font-medium text-ink max-w-[200px] truncate">
                      {sub.problemTitle}
                    </td>
                    <td className="py-2.5">
                      <span className="capitalize text-ink-secondary">{sub.platform}</span>
                    </td>
                    <td className="py-2.5">
                      <span className={`px-1.5 py-0.5 rounded border text-[10px] font-bold ${getVerdictBadgeClass(sub.verdict)}`}>
                        {sub.verdict}
                      </span>
                    </td>
                    <td className="py-2.5 text-ink-secondary">{sub.rating}</td>
                    <td className="py-2.5 text-ink-muted">{sub.language}</td>
                    <td className="py-2.5 text-right text-ink-muted">
                      {formatTimeAgo(sub.timestamp)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>

        {/* Connected Platforms Sync Cards */}
        <Card className="p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-ink">Connected Platforms</h2>
            <Link to="/onboarding" className="text-xs text-accent hover:underline">
              Manage
=======
      {/* KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="p-5 bg-white">
          <div className="flex items-center justify-between">
            <span className="text-xs font-mono uppercase tracking-wider text-ink-muted">Total Solved</span>
            <Code2 size={16} className="text-accent" />
          </div>
          <div className="mt-2 font-mono text-3xl font-bold text-ink">{solvedCount}</div>
          <div className="mt-1 text-xs text-ink-secondary">
            {data?.totalSubmissions || 0} total submissions
          </div>
        </Card>

        <Card className="p-5 bg-white">
          <div className="flex items-center justify-between">
            <span className="text-xs font-mono uppercase tracking-wider text-ink-muted">Current Streak</span>
            <Flame size={16} className="text-amber-500" />
          </div>
          <div className="mt-2 font-mono text-3xl font-bold text-ink">{streakDays}d</div>
          <div className="mt-1 text-xs text-ink-secondary">
            Longest: {data?.longestStreak || 0} days
          </div>
        </Card>

        <Card className="p-5 bg-white">
          <div className="flex items-center justify-between">
            <span className="text-xs font-mono uppercase tracking-wider text-ink-muted">Codeforces Rating</span>
            <Trophy size={16} className="text-accent" />
          </div>
          <div className="mt-2 font-mono text-3xl font-bold text-ink">
            {cfAccount?.rating ? cfRating : '—'}
          </div>
          <div className="mt-1 text-xs text-ink-secondary">
            {cfAccount ? `@${cfAccount.username} (${cfAccount.rank || 'unrated'})` : 'No handle linked'}
          </div>
        </Card>

        <Card className="p-5 bg-white">
          <div className="flex items-center justify-between">
            <span className="text-xs font-mono uppercase tracking-wider text-ink-muted">Next Contest</span>
            <Zap size={16} className="text-verdict-ac" />
          </div>
          <div className="mt-2 font-mono text-lg font-bold text-ink truncate">
            {data?.upcomingContests?.[0]?.name || 'No upcoming contest'}
          </div>
          <div className="mt-1 text-xs text-ink-secondary">
            {nextContestTime && countdown ? `${countdown.days}d ${countdown.hours}h ${countdown.minutes}m` : 'Check Contests tab'}
          </div>
        </Card>
      </div>

      {/* Heatmap & Rating Chart */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="p-5 bg-white lg:col-span-2 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-ink">Yearly Activity Heatmap</h2>
            <span className="text-xs font-mono text-ink-muted">
              {data?.acceptedSubmissions || 0} accepted
            </span>
          </div>
          <Heatmap data={data?.heatmap || []} />
        </Card>

        <Card className="p-5 bg-white space-y-4">
          <h2 className="text-sm font-semibold text-ink">Difficulty Breakdown</h2>
          <DifficultyChart data={data?.difficultyBreakdown || { easy: 0, medium: 0, hard: 0 }} />
        </Card>
      </div>

      {/* Rating & Topics */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className="p-5 bg-white space-y-4">
          <h2 className="text-sm font-semibold text-ink">Rating Trajectory</h2>
          {data?.ratingHistory?.length > 0 ? (
            <RatingChart data={data.ratingHistory} />
          ) : (
            <p className="text-xs text-ink-secondary py-8 text-center">
              Sync a rated Codeforces handle to display your rating history.
            </p>
          )}
        </Card>

        <Card className="p-5 bg-white space-y-4">
          <h2 className="text-sm font-semibold text-ink">Top Problem Topics</h2>
          {data?.topicMastery?.length > 0 ? (
            <TopicBars
              topics={data.topicMastery.map((t) => ({
                topic: t.topic,
                solvedCount: t.solved,
                totalAttempts: t.attempts,
                accuracy: t.accuracy,
                isWeak: t.attempts >= 3 && t.accuracy < 50,
                isStrong: t.attempts >= 3 && t.accuracy >= 75,
              }))}
            />
          ) : (
            <p className="text-xs text-ink-secondary py-8 text-center">
              Topic mastery will appear here once submissions are synced.
            </p>
          )}
        </Card>
      </div>

      {/* Recent Submissions & Connected Platforms */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="p-5 bg-white lg:col-span-2 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-ink">Recent Submissions</h2>
            <Link to="/problems" className="text-xs text-accent hover:underline inline-flex items-center gap-1">
              <span>View catalogue</span>
              <ArrowRight size={12} />
>>>>>>> Stashed changes
            </Link>
          </div>
          {data?.recentSubmissions?.length > 0 ? (
            <div className="divide-y divide-app-border">
              {data.recentSubmissions.map((sub) => (
                <div key={sub.id} className="py-2.5 flex items-center justify-between gap-4 text-xs">
                  <div className="min-w-0">
                    <div className="font-medium text-ink truncate">{sub.problemTitle}</div>
                    <div className="text-ink-muted font-mono">
                      {sub.platform} • {sub.language || 'Unknown'} • {formatTimeAgo(sub.submittedAt)}
                    </div>
                  </div>
<<<<<<< Updated upstream

                  {p.connected && (
                    <Button
                      size="sm"
                      variant="secondary"
                      aria-label={`Sync ${p.name}`}
                      onClick={() => handleSyncPlatform(p.id)}
                      disabled={isSyncing}
                      className="h-6 px-2 text-[10px]"
                    >
                      <RefreshCw size={10} aria-hidden className={isSyncing ? 'animate-spin text-accent' : ''} />
                    </Button>
                  )}
=======
                  <Badge className={getVerdictBadgeClass(sub.verdict)}>{sub.verdict}</Badge>
>>>>>>> Stashed changes
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-ink-secondary py-6 text-center">
              No submissions synced yet. Connect and sync your Codeforces handle to load live submissions.
            </p>
          )}
        </Card>

        <Card className="p-5 bg-white space-y-4">
          <h2 className="text-sm font-semibold text-ink">Connected Accounts</h2>
          {accounts.length > 0 ? (
            <div className="space-y-3">
              {accounts.map((acc) => (
                <div key={acc.id} className="flex items-center justify-between p-3 rounded-lg border border-app-border">
                  <div>
                    <div className="text-xs font-semibold capitalize text-ink">{acc.platformName}</div>
                    <div className="text-xs font-mono text-ink-secondary">@{acc.username}</div>
                  </div>
                  <Badge variant="success" size="xs">
                    <CheckCircle size={10} />
                    <span>{acc.lastSynced ? 'Synced' : 'Linked'}</span>
                  </Badge>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-ink-secondary py-6 text-center">
              No platform accounts linked yet.
            </p>
          )}
        </Card>
      </div>
    </div>
  );
}
