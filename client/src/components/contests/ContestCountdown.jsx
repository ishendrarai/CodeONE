/**
 * src/components/contests/ContestCountdown.jsx
 * Layer: Frontend / Components / Contests
 * Responsibility: Live real-time 1-second countdown timer computing remaining time until contest start.
 * Cleanup Invariant: Clears setInterval on unmount to prevent React 18 memory leaks.
 */

import React, { useState, useEffect } from 'react';

export default function ContestCountdown({ targetTime, startTime = targetTime, durationSeconds = 0 }) {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const interval = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(interval);
  }, []);

  const start = new Date(startTime).getTime();
  const end = start + Number(durationSeconds) * 1000;
  const remaining = Math.max(start - now, 0);

  if (start <= now && now < end) {
    return <span className="font-mono font-semibold text-verdict-ac">Live Now</span>;
  }
  if (now >= end) {
    return <span className="font-mono font-semibold text-ink-muted">Ended</span>;
  }

  const days = Math.floor(remaining / (1000 * 60 * 60 * 24));
  const hours = Math.floor((remaining / (1000 * 60 * 60)) % 24);
  const minutes = Math.floor((remaining / (1000 * 60)) % 60);
  const seconds = Math.floor((remaining / 1000) % 60);
  const countdown = `${days > 0 ? `${days}d ` : ''}${hours}h ${minutes}m ${seconds}s`;

  return (
    <span className={`font-mono font-semibold ${remaining <= 60 * 60 * 1000 ? 'text-amber-700' : 'text-accent'}`}>
      {remaining <= 60 * 60 * 1000 ? `Starting Soon · ${countdown}` : countdown}
    </span>
  );
}

