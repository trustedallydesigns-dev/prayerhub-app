import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/lib/authContext";
import Header from "@/components/layout/Header";
import PrayerCard from "@/components/features/PrayerCard";
import PrayerSkeleton from "@/components/features/PrayerSkeleton";
import PinnedPrayerBanner from "@/components/features/PinnedPrayerBanner";
import { useRealtimeFeed } from "@/hooks/use-realtime-feed";
import type { PrayerWithMeta } from "@shared/schema";

interface FeedData {
  pinned: PrayerWithMeta | null;
  feed: PrayerWithMeta[];
}

interface DailyStats {
  nextResetAt: number;
  todayTotalPrays: number;
  pinnedTodayCount: number;
  pinnedPrayerId: string | null;
}

export default function Feed() {
  const { user, sessionId } = useAuth();

  // Real-time WebSocket subscription — invalidates queries on any DB change
  useRealtimeFeed();

  const params = new URLSearchParams();
  params.set("sessionId", sessionId);
  if (user?.id) params.set("userId", user.id);

  const { data, isLoading, isError } = useQuery<FeedData>({
    queryKey: ["/api/prayers", sessionId, user?.id],
    queryFn: async () => {
      const res = await fetch(`/api/prayers?${params.toString()}`);
      if (!res.ok) throw new Error("Failed to load prayers");
      return res.json();
    },
    // No polling — Supabase real-time handles live updates
    // Fallback: refetch every 60s in case WS is unavailable
    refetchInterval: 60000,
  });

  const { data: dailyStats } = useQuery<DailyStats>({
    queryKey: ["/api/daily-stats"],
    queryFn: async () => {
      const res = await fetch("/api/daily-stats");
      if (!res.ok) throw new Error("Failed to load daily stats");
      return res.json();
    },
    refetchInterval: 60000,
  });

  return (
    <div className="min-h-screen bg-background">
      <Header />

      <main className="max-w-2xl mx-auto px-4 py-6 flex flex-col gap-4">
        {/* Hero tagline */}
        <div className="text-center py-4 pb-2">
          <h1 className="text-xl font-bold mb-1" style={{ fontFamily: "'Clash Display', sans-serif" }}>
            United in <span className="text-blue-accent">Prayer</span>
          </h1>
          <p className="text-sm text-muted-foreground max-w-sm mx-auto">
            Every request posted here is seen by all. Stand with your community. One prayer at a time.
          </p>
        </div>

        {/* Loading state */}
        {isLoading && (
          <div className="flex flex-col gap-4" data-testid="feed-loading">
            {[...Array(5)].map((_, i) => <PrayerSkeleton key={i} />)}
          </div>
        )}

        {/* Error state */}
        {isError && (
          <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-8 text-center">
            <p className="text-destructive font-medium">Could not load prayers</p>
            <p className="text-sm text-muted-foreground mt-1">Check your connection and try again.</p>
          </div>
        )}

        {/* Feed */}
        {!isLoading && !isError && (
          <>
            {/* Pinned today */}
            {data?.pinned && (
              <div className="flex flex-col gap-2">
                <PinnedPrayerBanner
                  nextResetAt={dailyStats?.nextResetAt}
                  pinnedTodayCount={dailyStats?.pinnedTodayCount ?? 0}
                />
                <PrayerCard prayer={data.pinned} isPinned animationDelay={0} />
              </div>
            )}

            {/* Divider */}
            {data?.pinned && data?.feed?.length > 0 && (
              <div className="flex items-center gap-3 py-1">
                <div className="flex-1 h-px bg-border" />
                <span className="text-xs text-muted-foreground">All prayers</span>
                <div className="flex-1 h-px bg-border" />
              </div>
            )}

            {/* Empty state */}
            {data?.feed?.length === 0 && !data?.pinned && (
              <div className="rounded-xl border border-dashed border-border p-12 text-center">
                <div className="text-4xl mb-3">🙏</div>
                <h3 className="font-semibold mb-1" style={{ fontFamily: "'Clash Display', sans-serif" }}>No prayers yet</h3>
                <p className="text-sm text-muted-foreground mb-4">Be the first to share a prayer request with the community.</p>
              </div>
            )}

            <div className="flex flex-col gap-4" data-testid="prayer-feed">
              {data?.feed?.map((prayer, idx) => (
                <PrayerCard
                  key={prayer.id}
                  prayer={prayer}
                  animationDelay={idx * 40}
                />
              ))}
            </div>

            {/* Caught up */}
            {data && (data.feed?.length ?? 0) > 0 && (
              <div className="text-center py-6">
                <p className="text-xs text-muted-foreground">You&apos;ve seen all prayers. Check back soon.</p>
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
}
