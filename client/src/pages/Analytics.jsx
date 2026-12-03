import React from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import Card from '../components/ui/Card';
import { Flame, CheckCircle, Award } from 'lucide-react';
import { useDashboard } from '../hooks/useAnalytics';

export default function Analytics() {
  const { data, isPending } = useDashboard();

  const weeklyVelocity = data?.weeklyVelocity || [];
  const verdictData = data?.verdictBreakdown || [];
  const problemStatusData = data?.problemStatusBreakdown || [];
  const languageData = data?.languageBreakdown || [];
  const totalTrackedStatuses = problemStatusData.reduce((sum, item) => sum + (item.count || 0), 0);

  const totalSubmissions = data?.totalSubmissions || 0;
  const acceptedSubmissions = data?.acceptedSubmissions || 0;
  const acceptanceRate = totalSubmissions > 0 ? Math.round((acceptedSubmissions / totalSubmissions) * 100) : 0;

  if (isPending) {
    return <div className="p-8 text-center text-xs text-ink-secondary">Loading live analytics...</div>;
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold tracking-tight text-ink">Analytics & Telemetry</h1>
        <p className="text-xs text-ink-secondary mt-0.5">
          Live metrics computed from your synced submissions and rating history.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card className="p-5 bg-white">
          <div className="flex items-center justify-between text-xs text-ink-muted font-mono uppercase">
            <span>Acceptance Rate</span>
            <CheckCircle size={15} className="text-verdict-ac" />
          </div>
          <div className="mt-2 font-mono text-2xl font-bold text-ink">{acceptanceRate}%</div>
          <div className="text-xs text-ink-secondary mt-1">
            {acceptedSubmissions} / {totalSubmissions} submissions
          </div>
        </Card>

        <Card className="p-5 bg-white">
          <div className="flex items-center justify-between text-xs text-ink-muted font-mono uppercase">
            <span>Current Streak</span>
            <Flame size={15} className="text-amber-500" />
          </div>
          <div className="mt-2 font-mono text-2xl font-bold text-ink">{data?.currentStreak || 0} days</div>
          <div className="text-xs text-ink-secondary mt-1">
            Longest: {data?.longestStreak || 0} days
          </div>
        </Card>

        <Card className="p-5 bg-white">
          <div className="flex items-center justify-between text-xs text-ink-muted font-mono uppercase">
            <span>Problems Solved</span>
            <Award size={15} className="text-accent" />
          </div>
          <div className="mt-2 font-mono text-2xl font-bold text-ink">{data?.totalSolved || 0}</div>
          <div className="text-xs text-ink-secondary mt-1">Across connected accounts</div>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className="p-5 bg-white space-y-4">
          <h2 className="text-sm font-semibold text-ink">Weekly Solve Velocity</h2>
          {weeklyVelocity.length > 0 ? (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={weeklyVelocity}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E5E5E0" />
                  <XAxis dataKey="week" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Bar dataKey="solved" fill="#0052FF" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <p className="text-xs text-ink-secondary py-12 text-center">No weekly solve data synced yet.</p>
          )}
        </Card>

        <Card className="p-5 bg-white space-y-4">
          <h2 className="text-sm font-semibold text-ink">Verdict Breakdown</h2>
          {totalSubmissions > 0 ? (
            <>
              <div
                className="h-56 flex items-center justify-center"
                role="img"
                aria-label={`Verdict breakdown: ${verdictData.map((d) => `${d.name} ${d.count}`).join(', ')}`}
              >
                <div aria-hidden="true" className="w-full h-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart accessibilityLayer={false}>
                      <Pie data={verdictData} dataKey="count" nameKey="name" innerRadius={50} outerRadius={80}>
                        {verdictData.map((entry) => (
                          <Cell key={entry.name} fill={entry.color} />
                        ))}
                      </Pie>
                      <Tooltip />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              </div>
              <div className="flex flex-wrap justify-center gap-3 text-xs text-ink-secondary">
                {verdictData.map((entry) => (
                  <span key={entry.name} className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: entry.color }} />
                    {entry.name}: <strong className="text-ink">{entry.count}</strong>
                  </span>
                ))}
              </div>
            </>
          ) : (
            <p className="text-xs text-ink-secondary py-12 text-center">No submissions synced yet.</p>
          )}
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className="p-5 bg-white space-y-4">
          <h2 className="text-sm font-semibold text-ink">Problem Status Breakdown</h2>
          {totalTrackedStatuses > 0 ? (
            <>
              <div
                className="h-56 flex items-center justify-center"
                role="img"
                aria-label={`Problem status breakdown: ${problemStatusData.map((d) => `${d.name} ${d.count}`).join(', ')}`}
              >
                <div aria-hidden="true" className="w-full h-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart accessibilityLayer={false}>
                      <Pie data={problemStatusData} dataKey="count" nameKey="name" innerRadius={50} outerRadius={80}>
                        {problemStatusData.map((entry) => (
                          <Cell key={entry.name} fill={entry.color} />
                        ))}
                      </Pie>
                      <Tooltip />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              </div>
              <div className="flex flex-wrap justify-center gap-4 text-xs text-ink-secondary">
                {problemStatusData.map((entry) => (
                  <span key={entry.name} className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: entry.color }} />
                    {entry.name}: <strong className="text-ink">{entry.count}</strong>
                  </span>
                ))}
              </div>
            </>
          ) : (
            <p className="text-xs text-ink-secondary py-12 text-center">
              Mark problems as Solved, In Progress, or Review Later to see status distribution.
            </p>
          )}
        </Card>

        <Card className="p-5 bg-white space-y-3">
          <h2 className="text-sm font-semibold text-ink">Language Distribution</h2>
          {languageData.length > 0 ? (
            <div className="space-y-2">
              {languageData.map((lang) => (
                <div key={lang.name} className="flex items-center justify-between text-xs">
                  <span className="font-mono text-ink">{lang.name}</span>
                  <span className="font-mono text-ink-secondary">
                    {lang.count} ({lang.percentage}%)
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-ink-secondary py-4">No language telemetry synced yet.</p>
          )}
        </Card>
      </div>
    </div>
  );
}
