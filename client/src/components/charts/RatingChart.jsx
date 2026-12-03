import React, { useState } from 'react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  ReferenceLine,
} from 'recharts';

const RANGE_MONTHS = { '3M': 3, '6M': 6, '1Y': 12 };

export default function RatingChart({ data = [] }) {
  const [range, setRange] = useState('ALL');
  const points = (Array.isArray(data) ? data : [])
    .map((item) => {
      const recordedAt = new Date(item.recordedAt);
      if (Number.isNaN(recordedAt.getTime()) || !Number.isFinite(Number(item.newRating))) return null;
      return {
        timestamp: recordedAt.getTime(),
        date: recordedAt.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: '2-digit' }),
        rating: Number(item.newRating),
        platform: item.platform || 'codeforces',
      };
    })
    .filter(Boolean)
    .sort((a, b) => a.timestamp - b.timestamp);

  if (points.length === 0) {
    return (
      <p className="py-8 text-center text-xs text-ink-secondary">
        No rating history available yet.
      </p>
    );
  }

  const latest = points[points.length - 1].rating;
  const peak = Math.max(...points.map((point) => point.rating));
  const rangeStart = RANGE_MONTHS[range]
    ? new Date(points[points.length - 1].timestamp)
    : null;
  if (rangeStart) rangeStart.setMonth(rangeStart.getMonth() - RANGE_MONTHS[range]);
  const visiblePoints = rangeStart
    ? points.filter((point) => point.timestamp >= rangeStart.getTime())
    : points;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 text-xs font-mono">
          <span className="h-2.5 w-2.5 rounded-full bg-[#1890FF]" />
          <span className="font-semibold text-ink">Latest: {latest}</span>
          <span className="text-ink-muted">(Peak: {peak})</span>
        </div>
        <div className="flex items-center gap-1 rounded-lg border border-app-border bg-app-bg p-0.5 text-[10px] font-mono">
          {['3M', '6M', '1Y', 'ALL'].map((value) => (
            <button
              key={value}
              type="button"
              onClick={() => setRange(value)}
              aria-pressed={range === value}
              className={`rounded px-2 py-0.5 transition-colors ${
                range === value
                  ? 'bg-white font-bold text-ink shadow-sm'
                  : 'text-ink-muted hover:text-ink'
              }`}
            >
              {value}
            </button>
          ))}
        </div>
      </div>

      <div className="h-56 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={visiblePoints} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#E5E5E0" vertical={false} />
            <XAxis
              dataKey="date"
              stroke="#8E8E93"
              fontSize={11}
              tickLine={false}
              axisLine={{ stroke: '#E5E5E0' }}
            />
            <YAxis
              domain={['auto', 'auto']}
              stroke="#8E8E93"
              fontSize={11}
              tickLine={false}
              axisLine={false}
            />
            <Tooltip
              content={({ active, payload }) => {
                if (!active || !payload?.length) return null;
                const point = payload[0].payload;
                return (
                  <div className="space-y-1 rounded-lg border border-app-border bg-white p-2.5 text-xs font-mono shadow-dropdown">
                    <p className="font-bold text-ink">{point.date}</p>
                    <p className="text-[#1890FF]">
                      {point.platform}: <span className="font-bold">{point.rating}</span>
                    </p>
                  </div>
                );
              }}
            />
            <ReferenceLine
              y={1900}
              stroke="#0B0B0F"
              strokeDasharray="4 4"
              strokeOpacity={0.4}
              label={{ value: '1900', position: 'insideTopRight', fill: '#0B0B0F', fontSize: 10 }}
            />
            <Line
              type="monotone"
              dataKey="rating"
              stroke="#1890FF"
              strokeWidth={2}
              dot={{ r: 3, fill: '#1890FF', strokeWidth: 0 }}
              activeDot={{ r: 5, stroke: '#FFFFFF', strokeWidth: 2 }}
              isAnimationActive={false}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
