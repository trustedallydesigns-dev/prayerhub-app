import { useEffect, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";

/**
 * Subscribes to Supabase Realtime changes on the `prayers` and `pray_actions`
 * tables. When any INSERT, UPDATE, or DELETE fires, the relevant React Query
 * cache keys are invalidated so the feed refreshes instantly — no polling.
 *
 * Gracefully no-ops when Supabase is not configured (env vars missing).
 */
export function useRealtimeFeed() {
  const qc = useQueryClient();
  const channelRef = useRef<ReturnType<NonNullable<typeof supabase>["channel"]> | null>(null);

  useEffect(() => {
    if (!supabase) return;

    // Clean up any existing subscription first
    if (channelRef.current) {
      supabase.removeChannel(channelRef.current);
    }

    const channel = supabase
      .channel("prayerhub-feed")
      // New prayer posted or prayer updated (pray count, pinned status)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "prayers" },
        () => {
          qc.invalidateQueries({ queryKey: ["/api/prayers"] });
          qc.invalidateQueries({ queryKey: ["/api/daily-stats"] });
        }
      )
      // Pray action toggled — updates pray count on the card
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "pray_actions" },
        () => {
          qc.invalidateQueries({ queryKey: ["/api/prayers"] });
          qc.invalidateQueries({ queryKey: ["/api/daily-stats"] });
        }
      )
      .subscribe((status) => {
        if (status === "SUBSCRIBED") {
          console.log("[PrayerHub] Real-time feed connected");
        }
      });

    channelRef.current = channel;

    return () => {
      if (channelRef.current) {
        supabase.removeChannel(channelRef.current);
        channelRef.current = null;
      }
    };
  }, [qc]);
}

/**
 * Subscribes to real-time comment changes for a specific prayer.
 * Call this in the PrayerDetail page.
 */
export function useRealtimeComments(prayerId: string | undefined) {
  const qc = useQueryClient();
  const channelRef = useRef<ReturnType<NonNullable<typeof supabase>["channel"]> | null>(null);

  useEffect(() => {
    if (!supabase || !prayerId) return;

    if (channelRef.current) {
      supabase.removeChannel(channelRef.current);
    }

    const channel = supabase
      .channel(`comments-${prayerId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "comments",
          filter: `prayer_id=eq.${prayerId}`,
        },
        () => {
          qc.invalidateQueries({ queryKey: ["/api/prayers", prayerId, "comments"] });
          qc.invalidateQueries({ queryKey: ["/api/prayers", prayerId] });
        }
      )
      .subscribe();

    channelRef.current = channel;

    return () => {
      if (channelRef.current) {
        supabase.removeChannel(channelRef.current);
        channelRef.current = null;
      }
    };
  }, [prayerId, qc]);
}
