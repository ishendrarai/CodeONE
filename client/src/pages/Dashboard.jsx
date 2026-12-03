import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Code2, Flame, RefreshCw, Trophy } from 'lucide-react';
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
import { MANUAL_IMPORT_PLATFORMS } from '../services/submissionService';

const PLATFORM_NAMES = new Map([
  ['codeforces', 'Codeforces'],
  ['atcoder', 'AtCoder'],
  ['codewars', 'Codewars'],
  ...MANUAL_IMPORT_PLATFORMS.map(({ id, name }) => [id, name]),
]);

function ContestCountdown({ targetTime }) {
  const countdown = useCountdown(targetTime);
  return (
    <div className="text-right font-mono">
      <div className="text-sm font-bold text-accent tabular">
        {countdown.days}d {countdown.hours}h {countdown.minutes}m
      </div>
      <div className="text-[9px] uppercase tracking-wider text-ink-muted">Starts in</div>
    </div>
  );
}

export default function Dashboard() {
  const { user } = useAuth();
  const dashboardQuery = useDashboard();
  const accountsQuery = usePlatformAccounts(user?.id);
  const data = dashboardQuery.data || {};
  const accounts = (accountsQuery.data || []).filter(
    (account) => !MANUAL_IMPORT_PLATFORMS.some(({ id }) => id === account.platformName)
  );
  const platformTotals = Object.entries(data.platformBreakdown || {});
  const codeforces = accounts.find((account) => account.platformName === 'codeforces');
  const sync = usePlatformSync(codeforces?.id);

  const solvedCount = useCountUp(data.totalSolved || 0, 700);
  const streakDays = useCountUp(data.currentStreak || 0, 700);
  const rating = useCountUp(codeforces?.rating || 0, 700);
  const nextContest = data.upcomingContests?.[0];
  const topics = (data.topicMastery || []).map((topic) => ({
    topic: topic.topic,
    solvedCount: topic.solved,
    totalAttempts: topic.attempts,
    accuracy: topic.accuracy,
    isWeak: topic.attempts >= 3 && topic.accuracy < 50,
    isStrong: topic.attempts >= 3 && topic.accuracy >= 75,
  }));

  if (dashboardQuery.isPending) {
    return (
      <div className="space-y-6">
        <div className="h-8 w-48 animate-pulse rounded bg-app-hover" />
        <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
          {[1, 2, 3, 4].map((item) => (
            <div key={item} className="h-28 animate-pulse rounded-card border border-app-border bg-white" />
          ))}
        </div>
      </div>
    );
  }

  if (dashboardQuery.isError) {
    return (
      <Card className="p-6 text-sm text-red-600">
        Could not load dashboard data. Please try again later.
      </Card>
    );
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-ink">
            Welcome back{user?.name ? `, ${user.name}` : ''}
          </h1>
          <p className="mt-0.5 text-xs text-ink-secondary">
            Live practice activity, contests, and synced platform progress.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link to="/onboarding">
            <Button size="sm" variant="secondary">
              {accounts.length ? 'Manage Handles' : 'Connect a Platform'}
            </Button>
          </Link>
          {codeforces && (
            <Button
              size="sm"
              className="group"
              onClick={() => sync.start.mutate()}
              disabled={sync.start.isPending || sync.isSyncing}
              leftIcon={
                <RefreshCw
                  size={12}
                  className={
                    sync.start.isPending || sync.isSyncing
                      ? 'animate-spin'
                      : 'transition-transform duration-300 group-hover:rotate-180'
                  }
                />
              }
            >
              {sync.start.isPending || sync.isSyncing ? 'Syncing…' : 'Sync Codeforces'}
            </Button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-mono uppercase tracking-wider text-ink-muted">Total Solved</span>
            <Code2 size={16} className="text-accent" />
          </div>
          <div className="mt-2 font-mono text-3xl font-bold text-ink">{solvedCount}</div>
          <div className="mt-1 text-xs text-ink-secondary">{data.totalSubmissions || 0} submissions</div>
        </Card>
        <Card className="p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-mono uppercase tracking-wider text-ink-muted">Current Streak</span>
            <Flame size={16} className="text-amber-500" />
          </div>
          <div className="mt-2 font-mono text-3xl font-bold text-ink">{streakDays}d</div>
          <div className="mt-1 text-xs text-ink-secondary">Longest: {data.longestStreak || 0} days</div>
        </Card>
        <Card className="p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-mono uppercase tracking-wider text-ink-muted">Codeforces Rating</span>
            <Trophy size={16} className="text-[#1890FF]" />
          </div>
          <div className="mt-2 font-mono text-3xl font-bold text-[#1890FF]">
            {codeforces?.rating ? rating : '—'}
          </div>
          <div className="mt-1 text-xs text-ink-secondary">
            {codeforces ? `@${codeforces.username} (${codeforces.rank || 'unrated'})` : 'No handle linked'}
          </div>
        </Card>
        <Card className="p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-mono uppercase tracking-wider text-ink-muted">Next Contest</span>
            <span className="h-2 w-2 rounded-full bg-verdict-ac" />
          </div>
          <div className="mt-2 truncate font-mono text-lg font-bold text-ink">
            {nextContest?.name || 'No upcoming contest'}
          </div>
          <div className="mt-1 text-xs text-ink-secondary">
            {nextContest?.startTime
              ? <ContestCountdown targetTime={nextContest.startTime} />
              : 'Check Contests for updates'}
          </div>
        </Card>
      </div>

      <section aria-labelledby="platform-solved-heading" className="space-y-3">
        <h2 id="platform-solved-heading" className="text-sm font-semibold text-ink">Solved by platform</h2>
        {platformTotals.length ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
            {platformTotals.map(([platform, { solvedCount }]) => (
              <Card key={platform} className="p-5">
                <h3 className="text-sm font-semibold text-ink">{PLATFORM_NAMES.get(platform) || platform}</h3>
                <p className="mt-2 font-mono text-2xl font-bold text-ink">{solvedCount}</p>
                <p className="text-xs text-ink-secondary">{solvedCount === 1 ? 'problem solved' : 'problems solved'}</p>
              </Card>
            ))}
          </div>
        ) : (
          <p className="text-sm text-ink-secondary">Connect a platform or import submissions to see your totals.</p>
        )}
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card className="space-y-4 p-5 lg:col-span-2">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-ink">Yearly Activity Heatmap</h2>
            <span className="text-xs font-mono text-ink-muted">
              {data.acceptedSubmissions || 0} accepted
            </span>
          </div>
          <Heatmap data={data.heatmap || []} />
        </Card>
        <Card className="space-y-4 p-5">
          <h2 className="text-sm font-semibold text-ink">Difficulty Breakdown</h2>
          <DifficultyChart data={data.difficultyBreakdown || { easy: 0, medium: 0, hard: 0 }} />
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card className="space-y-4 p-5">
          <h2 className="text-sm font-semibold text-ink">Rating Trajectory</h2>
          <RatingChart data={data.ratingHistory || []} />
        </Card>
        <Card className="space-y-4 p-5">
          <h2 className="text-sm font-semibold text-ink">Top Problem Topics</h2>
          {topics.length ? (
            <TopicBars topics={topics} />
          ) : (
            <p className="py-8 text-center text-xs text-ink-secondary">
              Topic mastery will appear once submissions with topic tags are available.
            </p>
          )}
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card className="space-y-4 p-5 lg:col-span-2">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-ink">Recent Submissions</h2>
            <Link to="/problems" className="inline-flex items-center gap-1 text-xs text-accent hover:underline">
              View catalogue <ArrowRight size={12} />
            </Link>
          </div>
          {data.recentSubmissions?.length ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-app-border text-[10px] uppercase text-ink-muted">
                    <th className="pb-2 font-medium">Problem</th>
                    <th className="pb-2 font-medium">Platform</th>
                    <th className="pb-2 font-medium">Verdict</th>
                    <th className="pb-2 font-medium text-right">Time</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-app-border">
                  {data.recentSubmissions.map((submission) => (
                    <tr key={submission.id}>
                      <td className="max-w-[200px] truncate py-2.5 font-medium text-ink">
                        {submission.problemTitle}
                      </td>
                      <td className="py-2.5 text-ink-secondary">{PLATFORM_NAMES.get(submission.platform) || submission.platform}</td>
                      <td className="py-2.5">
                        <Badge className={getVerdictBadgeClass(submission.verdict)}>
                          {submission.verdict}
                        </Badge>
                      </td>
                      <td className="py-2.5 text-right text-ink-muted">
                        {formatTimeAgo(submission.submittedAt)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="py-6 text-center text-xs text-ink-secondary">No submissions recorded yet.</p>
          )}
        </Card>
        <Card className="space-y-4 p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-ink">Connected Platforms</h2>
            <Link to="/onboarding" className="text-xs text-accent hover:underline">Manage</Link>
          </div>
          {accounts.length ? (
            <div className="space-y-3">
              {accounts.map((account) => (
                <div key={account.id} className="flex items-center justify-between rounded-lg border border-app-border p-3">
                  <div>
                    <div className="text-xs font-semibold capitalize text-ink">{account.platformName}</div>
                    <div className="text-xs font-mono text-ink-secondary">@{account.username}</div>
                  </div>
                  <Badge variant={account.verificationStatus === 'verified' ? 'success' : 'warning'} size="xs">
                    {account.verificationStatus || 'linked'}
                  </Badge>
                </div>
              ))}
            </div>
          ) : (
            <p className="py-6 text-center text-xs text-ink-secondary">No platform accounts linked yet.</p>
          )}
        </Card>
      </div>
    </div>
  );
}
