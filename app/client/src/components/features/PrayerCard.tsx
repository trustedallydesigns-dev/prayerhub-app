import { useState } from "react";
import { Link } from "wouter";
import { apiRequest } from "@/lib/queryClient";
import { useAuth } from "@/lib/authContext";
import { useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";
import { MessageCircle, MapPin, Crown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import type { PrayerWithMeta } from "@shared/schema";

interface PrayerCardProps {
  prayer: PrayerWithMeta;
  isPinned?: boolean;
  animationDelay?: number;
}

function PrayIcon({ prayed }: { prayed: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className="w-4 h-4" fill={prayed ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2">
      <path d="M18 11V7a4 4 0 0 0-8 0v4" strokeLinecap="round" />
      <path d="M6 11h12v8a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2v-8z" />
      <path d="M12 15v2" strokeLinecap="round" />
    </svg>
  );
}

export default function PrayerCard({ prayer, isPinned = false, animationDelay = 0 }: PrayerCardProps) {
  const { user, sessionId } = useAuth();
  const qc = useQueryClient();
  const { toast } = useToast();
  const [pulsing, setPulsing] = useState(false);
  const [localPrayed, setLocalPrayed] = useState(prayer.hasPrayed);
  const [localCount, setLocalCount] = useState(prayer.prayCount);

  const handlePray = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();

    // Optimistic update
    const newPrayed = !localPrayed;
    setLocalPrayed(newPrayed);
    setLocalCount(c => newPrayed ? c + 1 : c - 1);
    setPulsing(true);
    setTimeout(() => setPulsing(false), 400);

    try {
      const res = await apiRequest("POST", `/api/prayers/${prayer.id}/pray`, {
        userId: user?.id,
        sessionId,
      });
      const data = await res.json();
      setLocalCount(data.prayCount);
      setLocalPrayed(data.prayed);
      await qc.invalidateQueries({ queryKey: ["/api/prayers"] });
      await qc.invalidateQueries({ queryKey: ["/api/daily-stats"] });
    } catch {
      // Revert on error
      setLocalPrayed(prayer.hasPrayed);
      setLocalCount(prayer.prayCount);
      toast({ title: "Error", description: "Could not save your prayer.", variant: "destructive" });
    }
  };

  const locationStr = [prayer.recipientCity, prayer.recipientState].filter(Boolean).join(", ");
  const timeAgo = getTimeAgo(prayer.createdAt);

  return (
    <div
      className={`prayer-card fade-in-up rounded-xl border bg-card p-5 flex flex-col gap-3 ${isPinned ? "pinned-glow border-blue-500/25" : "border-border"}`}
      style={{ animationDelay: `${animationDelay}ms` }}
      data-testid={`card-prayer-${prayer.id}`}
    >
      {/* Pinned badge */}
      {isPinned && (
        <div className="flex items-center gap-2">
          <Badge className="bg-blue-500/10 text-blue-400 border-blue-500/25 gap-1.5 text-xs font-medium">
            <Crown className="w-3 h-3" />
            Most Prayed Today
          </Badge>
        </div>
      )}

      {/* Header: recipient info */}
      <div>
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="font-semibold text-base" style={{ fontFamily: "'Clash Display', sans-serif" }}>
              Praying for <span className="text-blue-accent">{prayer.recipientFirstName}</span>
            </h3>
            {locationStr && (
              <div className="flex items-center gap-1 text-xs text-muted-foreground mt-0.5">
                <MapPin className="w-3 h-3" />
                {locationStr}
              </div>
            )}
          </div>
          <span className="text-xs text-muted-foreground shrink-0 mt-0.5">{timeAgo}</span>
        </div>
      </div>

      {/* Prayer text */}
      <Link href={`/prayer/${prayer.id}`}>
        <p className="text-sm text-foreground/90 leading-relaxed line-clamp-4 hover:text-foreground transition-colors cursor-pointer">
          {prayer.prayerText}
        </p>
      </Link>

      {/* Footer */}
      <div className="flex items-center justify-between pt-1 border-t border-border/50">
        <span className="text-xs text-muted-foreground">
          by {prayer.displayName}
        </span>

        <div className="flex items-center gap-3">
          {/* Comment count */}
          <Link href={`/prayer/${prayer.id}`}>
            <button className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors" data-testid={`button-comments-${prayer.id}`}>
              <MessageCircle className="w-3.5 h-3.5" />
              {prayer.commentCount}
            </button>
          </Link>

          {/* Pray button */}
          <button
            onClick={handlePray}
            className={`flex items-center gap-1.5 text-sm font-medium px-3 py-1.5 rounded-lg transition-all duration-150 ${
              localPrayed
                ? "bg-blue-500/15 text-blue-400 border border-blue-500/40"
                : "bg-secondary text-secondary-foreground hover:bg-blue-500/10 hover:text-blue-300 border border-border hover:border-blue-500/25"
            } ${pulsing ? "pray-pulse" : ""}`}
            data-testid={`button-pray-${prayer.id}`}
          >
            <PrayIcon prayed={localPrayed} />
            <span>{localCount}</span>
            <span className="hidden sm:inline">{localPrayed ? "Praying" : "I'm Praying"}</span>
          </button>
        </div>
      </div>
    </div>
  );
}

function getTimeAgo(date: Date | string | number | null): string {
  if (!date) return "";
  const d = new Date(date);
  const now = new Date();
  const diffMs = now.getTime() - d.getTime();
  const diffSec = Math.floor(diffMs / 1000);
  const diffMin = Math.floor(diffSec / 60);
  const diffHour = Math.floor(diffMin / 60);
  const diffDay = Math.floor(diffHour / 24);

  if (diffSec < 60) return "just now";
  if (diffMin < 60) return `${diffMin}m ago`;
  if (diffHour < 24) return `${diffHour}h ago`;
  if (diffDay === 1) return "yesterday";
  return `${diffDay}d ago`;
}
