import { useState, useEffect } from "react";

interface CountdownResult {
  hours: string;
  minutes: string;
  seconds: string;
  formatted: string; // HH:MM:SS
  totalSecondsLeft: number;
}

/**
 * Live countdown to a UTC millisecond timestamp.
 * Updates every second. Returns zeroed values when target is in the past.
 */
export function useCountdown(targetMs: number | null | undefined): CountdownResult {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const interval = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(interval);
  }, []);

  if (!targetMs || targetMs <= now) {
    return { hours: "00", minutes: "00", seconds: "00", formatted: "00:00:00", totalSecondsLeft: 0 };
  }

  const diffMs = targetMs - now;
  const totalSecs = Math.max(0, Math.floor(diffMs / 1000));

  const h = Math.floor(totalSecs / 3600);
  const m = Math.floor((totalSecs % 3600) / 60);
  const s = totalSecs % 60;

  const pad = (n: number) => String(n).padStart(2, "0");
  const hours = pad(h);
  const minutes = pad(m);
  const seconds = pad(s);

  return {
    hours,
    minutes,
    seconds,
    formatted: `${hours}:${minutes}:${seconds}`,
    totalSecondsLeft: totalSecs,
  };
}
