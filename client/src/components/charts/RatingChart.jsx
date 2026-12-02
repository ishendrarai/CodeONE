import React from 'react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';

export default function RatingChart({ data = [] }) {
  const points = (Array.isArray(data) ? data : []).map((item) => {
    const dt = item.recordedAt ? new Date(item.recordedAt) : null;
    const label = dt && !Number.isNaN(dt.getTime())
      ? dt.toLocaleDateString('en-US', { month: 'short', year: '2-digit' })
      : '';
    return {
      date: label,
      rating: item.newRating,
      platform: item.platform || 'codeforces',
    };
  });

<<<<<<< Updated upstream
const RANGE_MONTHS = {
  '3M': 3,
  '6M': 6,
  '1Y': 12,
  ALL: MOCK_RATING_DATA.length,
};

export default function RatingChart() {
  const [range, setRange] = useState('ALL');
  const visibleData = MOCK_RATING_DATA.slice(-(RANGE_MONTHS[range] || MOCK_RATING_DATA.length));

  return (
    <div className="space-y-4">
      {/* Range Switcher & Legend */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-mono">
          <div className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#1890FF]" />
            <span className="text-ink font-semibold">Codeforces: 1,782</span>
            <span className="text-ink-muted">(Max: 1,845)</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#00C0C0]" />
            <span className="text-ink font-semibold">AtCoder: 1,340</span>
          </div>
        </div>

        {/* Range Switcher */}
        <div className="flex items-center gap-1 bg-app-bg border border-app-border rounded-lg p-0.5 text-[10px] font-mono">
          {['3M', '6M', '1Y', 'ALL'].map((r) => (
            <button
              key={r}
              onClick={() => setRange(r)}
              className={`px-2 py-0.5 rounded transition-colors ${
                range === r ? 'bg-white text-ink font-bold shadow-sm' : 'text-ink-muted hover:text-ink'
              }`}
            >
              {r}
            </button>
          ))}
=======
  if (points.length === 0) {
    return (
      <p className="text-xs text-ink-secondary py-8 text-center">
        No rating history available yet.
      </p>
    );
  }

  const latest = points[points.length - 1]?.rating;
  const peak = Math.max(...points.map((p) => p.rating));

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-4 text-xs font-mono">
        <div className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-[#1890FF]" />
          <span className="text-ink font-semibold">Latest: {latest}</span>
          <span className="text-ink-muted">(Peak: {peak})</span>
>>>>>>> Stashed changes
        </div>
      </div>

      <div className="h-56 w-full">
        <ResponsiveContainer width="100%" height="100%">
<<<<<<< Updated upstream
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
              domain={[1000, 2000]}
              stroke="#8E8E93"
              fontSize={11}
              fontFamily="JetBrains Mono"
              tickLine={false}
              axisLine={false}
            />
            <Tooltip
              content={({ active, payload }) => {
                if (!active || !payload?.length) return null;
                const d = payload[0].payload;
                return (
                  <div className="bg-white border border-app-border rounded-lg p-2.5 shadow-dropdown text-xs font-mono space-y-1">
                    <p className="font-bold text-ink">{d.date} — {d.contest}</p>
                    <p className="text-[#1890FF]">Codeforces: <span className="font-bold">{d.cf}</span></p>
                    <p className="text-[#00C0C0]">AtCoder: <span className="font-bold">{d.atc}</span></p>
                  </div>
                );
              }}
            />
            {/* Candidate Master Target Line */}
            <ReferenceLine
              y={1900}
              stroke="#0B0B0F"
              strokeDasharray="4 4"
              strokeOpacity={0.4}
              label={{ value: '1900 CM', position: 'insideTopRight', fill: '#0B0B0F', fontSize: 10, fontFamily: 'JetBrains Mono' }}
            />
=======
          <LineChart data={points}>
            <CartesianGrid strokeDasharray="3 3" stroke="#E5E5E0" />
            <XAxis dataKey="date" tick={{ fontSize: 11 }} />
            <YAxis domain={['auto', 'auto']} tick={{ fontSize: 11 }} />
            <Tooltip />
>>>>>>> Stashed changes
            <Line
              type="monotone"
              dataKey="rating"
              stroke="#0875DF"
              strokeWidth={2}
<<<<<<< Updated upstream
              dot={{ r: 3, fill: '#1890FF', strokeWidth: 0 }}
              activeDot={{ r: 5, stroke: '#FFFFFF', strokeWidth: 2 }}
              isAnimationActive={false}
            />
            <Line
              type="monotone"
              dataKey="atc"
              stroke="#00C0C0"
              strokeWidth={1.5}
              strokeDasharray="2 2"
              dot={false}
              isAnimationActive={false}
=======
              dot={{ r: 3 }}
>>>>>>> Stashed changes
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
