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
      const dateValue = item.recordedAt || item.date;
      const date = dateValue ? new Date(dateValue) : null;
      const rating = Number(item.newRating ?? item.rating);
      if (!Number.isFinite(rating)) return null;

      const platform = String(item.platform || 'codeforces').toLowerCase();
      return {
        date: date && !Number.isNaN(date.getTime())
          ? date.toLocaleDateString('en-US', { month: 'short', year: '2-digit' })
          : '',
        timestamp: date && !Number.isNaN(date.getTime()) ? date.getTime() : 0,
        contest: item.contestName || item.contest || '',
        platform,
        cf: platform === 'atcoder' ? null : rating,
        atc: platform === 'atcoder' ? rating : null,
      };
    })
    .filter(Boolean)
    .sort((a, b) => a.timestamp - b.timestamp);

  const earliestDate = new Date();
  if (RANGE_MONTHS[range]) earliestDate.setMonth(earliestDate.getMonth() - RANGE_MONTHS[range]);
  const visibleData = range === 'ALL'
    ? points
    : points.filter((point) => point.timestamp === 0 || point.timestamp >= earliestDate.getTime());

  if (points.length === 0) {
    return (
      <p className="text-xs text-ink-secondary py-8 text-center">
        No rating history available yet.
      </p>
    );
  }

  const latestByPlatform = points.reduce((latest, point) => {
    latest[point.platform] = point;
    return latest;
  }, {});
  const peak = Math.max(...points.map((point) => point.cf ?? point.atc));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-mono">
          {latestByPlatform.codeforces && (
            <div className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#1890FF]" />
              <span className="text-ink font-semibold">
                Codeforces: {latestByPlatform.codeforces.cf}
              </span>
              <span className="text-ink-muted">(Peak: {peak})</span>
            </div>
          )}
          {latestByPlatform.atcoder && (
            <div className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#00C0C0]" />
              <span className="text-ink font-semibold">
                AtCoder: {latestByPlatform.atcoder.atc}
              </span>
            </div>
          )}
        </div>

        <div className="flex items-center gap-1 bg-app-bg border border-app-border rounded-lg p-0.5 text-[10px] font-mono">
          {['3M', '6M', '1Y', 'ALL'].map((value) => (
            <button
              key={value}
              type="button"
              onClick={() => setRange(value)}
              className={`px-2 py-0.5 rounded transition-colors ${
                range === value ? 'bg-white text-ink font-bold shadow-sm' : 'text-ink-muted hover:text-ink'
              }`}
            >
              {value}
            </button>
          ))}
        </div>
      </div>

      <div className="h-56 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={visibleData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#E5E5E0" vertical={false} />
            <XAxis
              dataKey="date"
              stroke="#8E8E93"
              fontSize={11}
              fontFamily="JetBrains Mono"
              tickLine={false}
              axisLine={{ stroke: '#E5E5E0' }}
            />
            <YAxis
              domain={['auto', 'auto']}
              stroke="#8E8E93"
              fontSize={11}
              fontFamily="JetBrains Mono"
              tickLine={false}
              axisLine={false}
            />
            <Tooltip
              content={({ active, payload }) => {
                if (!active || !payload?.length) return null;
                const point = payload[0].payload;
                return (
                  <div className="bg-white border border-app-border rounded-lg p-2.5 shadow-dropdown text-xs font-mono space-y-1">
                    <p className="font-bold text-ink">{point.date}{point.contest ? ` — ${point.contest}` : ''}</p>
                    <p className={point.platform === 'atcoder' ? 'text-[#00C0C0]' : 'text-[#1890FF]'}>
                      {point.platform === 'atcoder' ? 'AtCoder' : 'Codeforces'}:{' '}
                      <span className="font-bold">{point.atc ?? point.cf}</span>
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
              label={{ value: '1900 CM', position: 'insideTopRight', fill: '#0B0B0F', fontSize: 10, fontFamily: 'JetBrains Mono' }}
            />
            <Line
              type="monotone"
              dataKey="cf"
              stroke="#1890FF"
              strokeWidth={2}
              dot={{ r: 3, fill: '#1890FF', strokeWidth: 0 }}
              activeDot={{ r: 5, stroke: '#FFFFFF', strokeWidth: 2 }}
              isAnimationActive={false}
              connectNulls
            />
            <Line
              type="monotone"
              dataKey="atc"
              stroke="#00C0C0"
              strokeWidth={1.5}
              strokeDasharray="2 2"
              dot={false}
              isAnimationActive={false}
              connectNulls
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
