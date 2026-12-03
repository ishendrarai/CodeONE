import React, { useState, useEffect } from 'react';
import { Calendar as CalendarIcon, Bell, BellRing, ExternalLink, Globe, RefreshCw } from 'lucide-react';
import { format } from 'date-fns';
import Card from '../components/ui/Card';
import Badge from '../components/ui/Badge';
import Button from '../components/ui/Button';
import { useCountdown } from '../hooks/useCountdown';
import { fetchContests } from '../services/contestService';

export default function Contests() {
  const [useUTC, setUseUTC] = useState(false);
  const [platformFilter, setPlatformFilter] = useState('all');
  const [contests, setContests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reminders, setReminders] = useState({});

  const loadContests = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetchContests();
      setContests(Array.isArray(res) ? res : []);
    } catch {
      setContests([]);
      setError('Could not load contests right now. Make sure the backend server is running.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadContests();
  }, []);

  const nextUpcoming = contests.find((c) => c.status === 'upcoming');
  const countdown = useCountdown(nextUpcoming?.startTime);

  const toggleReminder = (id) => {
    setReminders((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const filteredContests = contests.filter((c) => {
    if (platformFilter !== 'all' && c.platform !== platformFilter) return false;
    return true;
  });

  const formatContestTime = (isoString) => {
    const d = new Date(isoString);
    if (useUTC) {
      return format(d, 'MMM d, yyyy • HH:mm') + ' UTC';
    }
    return format(d, 'MMM d, yyyy • hh:mm a');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-ink">Contest Calendar</h1>
          <p className="text-xs text-ink-secondary mt-0.5">
            Live competitive programming rounds synced from Codeforces.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="secondary"
            onClick={loadContests}
            disabled={loading}
            leftIcon={<RefreshCw size={12} />}
          >
            Refresh
          </Button>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => setUseUTC((prev) => !prev)}
            leftIcon={<Globe size={12} />}
          >
            {useUTC ? 'UTC' : 'Local Time'}
          </Button>
          <select
            value={platformFilter}
            onChange={(e) => setPlatformFilter(e.target.value)}
            className="h-8 rounded-lg border border-app-border bg-white px-2.5 text-xs text-ink"
          >
            <option value="all">All Platforms</option>
            <option value="codeforces">Codeforces</option>
          </select>
        </div>
      </div>

      {nextUpcoming && countdown && (
        <Card className="p-5 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <Badge variant="accent" size="xs">Next Upcoming</Badge>
            <h2 className="text-base font-bold text-ink">{nextUpcoming.name}</h2>
            <p className="text-xs text-ink-secondary">{formatContestTime(nextUpcoming.startTime)}</p>
          </div>
          <div className="font-mono text-xl font-bold text-accent">
            {countdown.days}d {countdown.hours}h {countdown.minutes}m {countdown.seconds}s
          </div>
        </Card>
      )}

      <Card className="bg-white overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-xs text-ink-secondary">Loading live contests...</div>
        ) : error ? (
          <div className="p-8 text-center space-y-3">
            <p className="text-xs text-red-600">{error}</p>
            <Button size="sm" variant="secondary" onClick={loadContests}>Retry</Button>
          </div>
        ) : filteredContests.length === 0 ? (
          <div className="p-8 text-center text-xs text-ink-secondary">
            No contests available right now.
          </div>
        ) : (
          <div className="divide-y divide-app-border">
            {filteredContests.map((contest) => (
              <div key={contest.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <CalendarIcon size={14} className="text-accent" />
                    <span className="font-semibold text-sm text-ink">{contest.name}</span>
                    <Badge variant={contest.status === 'upcoming' ? 'accent' : 'default'} size="xs">
                      {contest.status}
                    </Badge>
                  </div>
                  <div className="text-xs text-ink-secondary font-mono">
                    {contest.platform} • {formatContestTime(contest.startTime)} • {contest.durationMinutes} min
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Button size="sm" variant="ghost" onClick={() => toggleReminder(contest.id)}>
                    {reminders[contest.id] ? <BellRing size={14} className="text-accent" /> : <Bell size={14} />}
                  </Button>
                  {contest.url && (
                    <a href={contest.url} target="_blank" rel="noreferrer">
                      <Button size="sm" variant="secondary" rightIcon={<ExternalLink size={12} />}>
                        Open
                      </Button>
                    </a>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
