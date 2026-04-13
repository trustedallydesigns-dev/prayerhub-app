import { Crown, Clock } from "lucide-react";
import { useCountdown } from "@/hooks/use-countdown";

interface PinnedPrayerBannerProps {
  /** UTC millisecond timestamp of the next midnight EST reset */
  nextResetAt: number | null | undefined;
  /** How many prayers the pinned prayer has received today */
  pinnedTodayCount: number;
}

export default function PinnedPrayerBanner({ nextResetAt, pinnedTodayCount }: PinnedPrayerBannerProps) {
  const { formatted, totalSecondsLeft } = useCountdown(nextResetAt);

  // Under 1 hour left — add a subtle urgency tint
  const nearReset = totalSecondsLeft > 0 && totalSecondsLeft < 3600;

  return (
    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 px-1">
      {/* Left: label + crown */}
      <div className="flex items-center gap-2">
        <span
          className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-widest"
          style={{ color: "hsl(210 65% 58%)" }}
        >
          <Crown className="w-3.5 h-3.5 shrink-0" style={{ color: "hsl(42 90% 62%)" }} />
          Today&apos;s Most Prayed For
        </span>

        {/* Pray count badge */}
        {pinnedTodayCount > 0 && (
          <span
            className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold"
            style={{
              background: "hsl(210 65% 58% / 0.12)",
              color: "hsl(210 65% 72%)",
              border: "1px solid hsl(210 65% 58% / 0.25)",
            }}
          >
            {pinnedTodayCount} {pinnedTodayCount === 1 ? "prayer" : "prayers"} today
          </span>
        )}
      </div>

      {/* Right: countdown */}
      {nextResetAt && totalSecondsLeft > 0 && (
        <div
          className="flex items-center gap-1.5 text-xs font-mono"
          style={{ color: nearReset ? "hsl(15 90% 62%)" : "hsl(210 20% 50%)" }}
          title="Resets at midnight EST"
        >
          <Clock className="w-3 h-3 shrink-0" />
          <span>Resets in</span>
          <span
            className="font-bold tabular-nums"
            style={{ color: nearReset ? "hsl(15 90% 68%)" : "hsl(210 65% 68%)" }}
          >
            {formatted}
          </span>
        </div>
      )}
    </div>
  );
}
