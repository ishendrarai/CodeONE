import { useMemo, useState } from 'react';
import { ArrowUpDown, Bell, BellRing, CalendarPlus, ExternalLink, Search } from 'lucide-react';
import Badge from '../components/ui/Badge';
import Button from '../components/ui/Button';
import Card from '../components/ui/Card';
import ContestCountdown from '../components/contests/ContestCountdown';
import { useContests, useSetContestReminder } from '../hooks/useContests';

const platforms = ['all', 'codeforces', 'atcoder', 'leetcode', 'codechef', 'codewars'];
const platformColors = {
  codeforces: 'bg-blue-500',
  atcoder: 'bg-cyan-500',
  leetcode: 'bg-amber-500',
  codechef: 'bg-stone-500',
  codewars: 'bg-red-500',
};

function formatStartTime(value) {
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(value));
}

function formatDuration(seconds) {
  const totalMinutes = Math.floor(seconds / 60);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours && minutes) return `${hours}h ${minutes}m`;
  if (hours) return `${hours}h`;
  return `${minutes}m`;
}

export default function ContestHub() {
  const { data: contests = [], isLoading, isError } = useContests();
  const reminderMutation = useSetContestReminder();
  const [platformFilter, setPlatformFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [remindedOnly, setRemindedOnly] = useState(false);
  const [sortOrder, setSortOrder] = useState('asc');
  const [feedback, setFeedback] = useState('');

  const sortedByEarliest = useMemo(
    () => [...contests].sort((a, b) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime()),
    [contests],
  );

  const filteredContests = useMemo(() => {
    const query = search.trim().toLowerCase();
    const list = sortedByEarliest.filter((contest) => {
      const platform = contest.platform.toLowerCase();
      if (platformFilter !== 'all' && platform !== platformFilter) return false;
      if (remindedOnly && !contest.isReminded) return false;
      return !query || `${contest.name} ${contest.platform}`.toLowerCase().includes(query);
    });
    return sortOrder === 'desc' ? [...list].reverse() : list;
  }, [sortedByEarliest, platformFilter, search, remindedOnly, sortOrder]);

  const nextContest = useMemo(() => {
    const now = Date.now();
    return sortedByEarliest.find((contest) => new Date(contest.startTime).getTime() > now);
  }, [sortedByEarliest]);
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Local time';

  function toggleReminder(contest) {
    const enabled = !contest.isReminded;
    setFeedback('');
    reminderMutation.mutate(
      { contestId: contest.id, enabled },
      {
        onSuccess: () => setFeedback(enabled ? 'Reminder enabled.' : 'Reminder removed.'),
        onError: () => setFeedback('Could not update reminder. Please try again.'),
      },
    );
  }

  function getCalendarUrl(contest) {
    if (contest.calendarUrl) return contest.calendarUrl;
    const start = new Date(contest.startTime);
    const end = new Date(start.getTime() + Math.max(0, Number(contest.durationSeconds) || 0) * 1000);
    const fmt = (d) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
    const params = new URLSearchParams({
      action: 'TEMPLATE',
      text: `[${contest.platform}] ${contest.name}`,
      dates: `${fmt(start)}/${fmt(end)}`,
      details: contest.url ? `Contest Link: ${contest.url}\nAdded via CodeONE` : 'Added via CodeONE',
    });
    if (contest.url) params.set('location', contest.url);
    return `https://calendar.google.com/calendar/render?${params.toString()}`;
  }

  function renderCalendarLink(contest) {
    return (
      <a
        href={getCalendarUrl(contest)}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={`Add ${contest.name} to Google Calendar`}
        className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-app-border bg-white px-3 text-xs font-medium text-ink-secondary hover:bg-app-hover hover:text-ink"
      >
        <CalendarPlus size={14} />
        Google Calendar
      </a>
    );
  }

  function renderReminderButton(contest) {
    return (
      <button
        type="button"
        aria-pressed={!!contest.isReminded}
        onClick={() => toggleReminder(contest)}
        disabled={reminderMutation.isPending}
        className={`inline-flex h-9 items-center gap-2 rounded-lg border px-3 text-xs font-medium transition-colors disabled:opacity-60 ${
          contest.isReminded
            ? 'border-accent-border bg-accent-subtle text-accent'
            : 'border-app-border bg-white text-ink-secondary hover:bg-app-hover'
        }`}
      >
        {contest.isReminded ? <BellRing size={14} /> : <Bell size={14} />}
        {contest.isReminded ? 'Reminded' : 'Remind Me'}
      </button>
    );
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-1">
        <h1 className="text-xl font-bold tracking-tight text-ink">Contest Hub</h1>
        <p className="text-sm text-ink-secondary">
          Upcoming contests, live countdowns, and reminders across competitive programming platforms.
        </p>
      </header>

      {nextContest && (
        <Card className="border-accent-border bg-gradient-to-r from-blue-50/60 via-white to-white p-5">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div className="min-w-0">
              <Badge variant="accent" size="xs">Up next</Badge>
              <h2 className="mt-2 truncate text-base font-bold text-ink">{nextContest.name}</h2>
              <p className="mt-1 text-xs text-ink-secondary">
                {formatStartTime(nextContest.startTime)} · {timeZone}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <div className="text-sm">
                <span className="mr-2 text-ink-muted">Starts in</span>
                <ContestCountdown
                  targetTime={nextContest.startTime}
                  durationSeconds={nextContest.durationSeconds}
                />
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {renderReminderButton(nextContest)}
                {renderCalendarLink(nextContest)}
                {nextContest.url && (
                  <a href={nextContest.url} target="_blank" rel="noopener noreferrer">
                    <Button size="sm" rightIcon={<ExternalLink size={12} />}>Open contest</Button>
                  </a>
                )}
              </div>
            </div>
          </div>
        </Card>
      )}

      <section aria-label="Contest filters" className="space-y-3">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex gap-2 overflow-x-auto pb-1">
            {platforms.map((platform) => (
              <button
                key={platform}
                type="button"
                aria-pressed={platformFilter === platform}
                onClick={() => setPlatformFilter(platform)}
                className={`shrink-0 rounded-full px-3 py-1.5 text-xs capitalize transition-colors ${
                  platformFilter === platform
                    ? 'bg-ink font-semibold text-white'
                    : 'border border-app-border bg-white text-ink-secondary hover:text-ink'
                }`}
              >
                {platform === 'all' ? 'All platforms' : platform}
              </button>
            ))}
          </div>
          <label htmlFor="contests-search" className="relative block sm:w-64">
            <Search aria-hidden="true" size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted" />
            <input
              id="contests-search"
              name="contestSearch"
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search contests"
              aria-label="Search contests"
              className="h-9 w-full rounded-lg border border-app-border bg-white pl-9 pr-3 text-sm outline-none focus:border-accent"
            />
          </label>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <label htmlFor="contests-reminded-only" className="inline-flex items-center gap-2 text-xs text-ink-secondary">
            <input
              id="contests-reminded-only"
              name="remindedOnly"
              type="checkbox"
              checked={remindedOnly}
              onChange={(event) => setRemindedOnly(event.target.checked)}
              className="rounded border-app-border text-accent focus:ring-accent"
            />
            Reminded only
          </label>
          <label htmlFor="contests-sort-order" className="inline-flex items-center gap-2 text-xs text-ink-secondary">
            <ArrowUpDown size={13} aria-hidden="true" className="text-ink-muted" />
            <span>Sort by:</span>
            <select
              id="contests-sort-order"
              value={sortOrder}
              onChange={(event) => setSortOrder(event.target.value)}
              className="h-8 rounded-lg border border-app-border bg-white px-2.5 text-xs font-medium text-ink outline-none focus:border-accent"
            >
              <option value="asc">Earliest to Latest</option>
              <option value="desc">Latest to Earliest</option>
            </select>
          </label>
        </div>
      </section>

      {feedback && (
        <p role="status" className={`text-sm ${feedback.startsWith('Could not') ? 'text-verdict-wa' : 'text-verdict-ac'}`}>
          {feedback}
        </p>
      )}
      {isLoading && <p className="py-8 text-center text-sm text-ink-secondary">Loading upcoming contests…</p>}
      {isError && (
        <p role="alert" className="py-8 text-center text-sm text-verdict-wa">
          Contests could not be loaded. Please try again.
        </p>
      )}
      {!isLoading && !isError && filteredContests.length === 0 && (
        <Card className="p-8 text-center text-sm text-ink-secondary">
          {contests.length ? 'No contests match these filters.' : 'No upcoming contests are available right now.'}
        </Card>
      )}
      {!isLoading && !isError && filteredContests.length > 0 && (
        <ul className="space-y-3">
          {filteredContests.map((contest) => (
            <li key={contest.id}>
              <Card className="p-4">
                <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                  <div className="min-w-0 space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`h-2.5 w-2.5 rounded-full ${platformColors[contest.platform.toLowerCase()] || 'bg-slate-400'}`} />
                      <h2 className="text-sm font-bold text-ink">{contest.name}</h2>
                      <Badge variant={contest.platform.toLowerCase()} size="xs">{contest.platform}</Badge>
                    </div>
                    <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-ink-secondary">
                      <time dateTime={contest.startTime}>{formatStartTime(contest.startTime)} · {timeZone}</time>
                      <span>Duration: {formatDuration(contest.durationSeconds)}</span>
                      <span aria-live="polite">
                        <ContestCountdown
                          targetTime={contest.startTime}
                          durationSeconds={contest.durationSeconds}
                        />
                      </span>
                    </div>
                  </div>
                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    {renderReminderButton(contest)}
                    {renderCalendarLink(contest)}
                    {contest.url && (
                      <a
                        href={contest.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`Open ${contest.name}`}
                        className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-app-border px-3 text-xs font-medium text-ink hover:bg-app-hover"
                      >
                        Contest link <ExternalLink size={12} />
                      </a>
                    )}
                  </div>
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
