import React from 'react';
import { ResponsiveContainer, PieChart, Pie, Cell, Tooltip } from 'recharts';

export default function DifficultyChart({ data = { easy: 0, medium: 0, hard: 0 } }) {
  const easy = Number(data?.easy || 0);
  const medium = Number(data?.medium || 0);
  const hard = Number(data?.hard || 0);
  const total = easy + medium + hard;

  const chartData = [
    { name: 'Easy', count: easy, percentage: total > 0 ? Math.round((easy / total) * 100) : 0, color: '#15803D' },
    { name: 'Medium', count: medium, percentage: total > 0 ? Math.round((medium / total) * 100) : 0, color: '#B45309' },
    { name: 'Hard', count: hard, percentage: total > 0 ? Math.round((hard / total) * 100) : 0, color: '#DC2626' },
  ];

  const pieData = total > 0 ? chartData : [{ name: 'No solved problems', count: 1, percentage: 0, color: '#EDEDEA' }];

  return (
    <div className="flex flex-col items-center gap-5 sm:flex-row sm:justify-between sm:gap-6">
      {/* Donut Chart with Centered Total */}
      <div
        className="relative w-44 h-44 shrink-0"
        role="img"
        aria-label={
          total > 0
            ? `Difficulty breakdown: ${easy} Easy, ${medium} Medium, ${hard} Hard`
            : 'No solved problems yet'
        }
      >
        <div aria-hidden="true" className="w-full h-full">
          <ResponsiveContainer width="100%" height="100%">
          <PieChart accessibilityLayer={false}>
            <Pie
              data={pieData}
              innerRadius={52}
              outerRadius={74}
              paddingAngle={total > 0 ? 3 : 0}
              dataKey="count"
              strokeWidth={0}
            >
              {pieData.map((entry, index) => (
                <Cell key={`cell-${index}`} fill={entry.color} />
              ))}
            </Pie>
            {total > 0 && (
              <Tooltip
                content={({ active, payload }) => {
                  if (!active || !payload?.length) return null;
                  const d = payload[0].payload;
                  return (
                    <div className="bg-white border border-app-border rounded p-2 shadow-dropdown text-xs font-mono">
                      <span className="font-bold" style={{ color: d.color }}>{d.name}: </span>
                      <span>{d.count} ({d.percentage}%)</span>
                    </div>
                  );
                }}
              />
            )}
            </PieChart>
          </ResponsiveContainer>
        </div>
        <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
          <span className="font-mono text-2xl font-bold text-ink leading-none">{total}</span>
          <span className="font-mono text-[10px] uppercase text-ink-muted mt-0.5">Solved</span>
        </div>
      </div>

      <div className="flex-1 w-full space-y-3">
        {chartData.map((item) => (
          <div key={item.name} className="space-y-1">
            <div className="flex items-center justify-between text-xs font-mono">
              <span className="flex items-center gap-1.5 font-medium text-ink">
                <span className="w-2 h-2 rounded-full" style={{ backgroundColor: item.color }} />
                <span>{item.name}</span>
              </span>
              <span className="text-ink-secondary">
                <span className="font-bold text-ink">{item.count}</span> / {total} ({item.percentage}%)
              </span>
            </div>
            <div className="w-full h-1.5 bg-app-bg rounded-full overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-500"
                style={{ width: `${item.percentage}%`, backgroundColor: item.color }}
              />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
