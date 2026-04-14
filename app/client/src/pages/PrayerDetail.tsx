import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useParams, Link } from "wouter";
import { useRealtimeComments } from "@/hooks/use-realtime-feed";
import { useAuth } from "@/lib/authContext";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";
import Header from "@/components/layout/Header";
import PrayerCard from "@/components/features/PrayerCard";
import PrayerSkeleton from "@/components/features/PrayerSkeleton";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ChevronLeft, Send } from "lucide-react";
import { useState } from "react";
import type { PrayerWithMeta, Comment } from "@shared/schema";

export default function PrayerDetail() {
  const { id } = useParams<{ id: string }>();
  const { user, sessionId } = useAuth();
  const { toast } = useToast();
  const qc = useQueryClient();

  const [commentText, setCommentText] = useState("");
  const [commentName, setCommentName] = useState(user?.displayName || "");
  const [postAnon, setPostAnon] = useState(false);

  // Real-time comments subscription
  useRealtimeComments(id);

  const params = new URLSearchParams();
  params.set("sessionId", sessionId);
  if (user?.id) params.set("userId", user.id);

  const { data: prayer, isLoading } = useQuery<PrayerWithMeta>({
    queryKey: ["/api/prayers", id, sessionId, user?.id],
    queryFn: async () => {
      const res = await fetch(`/api/prayers/${id}?${params.toString()}`);
      if (!res.ok) throw new Error("Not found");
      return res.json();
    },
  });

  const { data: comments } = useQuery<Comment[]>({
    queryKey: ["/api/prayers", id, "comments"],
    queryFn: async () => {
      const res = await fetch(`/api/prayers/${id}/comments`);
      return res.json();
    },
    enabled: !!id,
  });

  const addComment = useMutation({
    mutationFn: async () => {
      if (!commentText.trim()) return;
      const displayName = postAnon ? "Anonymous" : (commentName || user?.displayName || "Anonymous");
      const res = await apiRequest("POST", `/api/prayers/${id}/comments`, {
        userId: postAnon ? undefined : user?.id,
        displayName,
        commentText: commentText.trim(),
      });
      if (!res.ok) throw new Error("Failed to post comment");
      return res.json();
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["/api/prayers", id, "comments"] });
      qc.invalidateQueries({ queryKey: ["/api/prayers", id] });
      setCommentText("");
      toast({ title: "Comment added", description: "Your prayer response has been shared." });
    },
    onError: () => {
      toast({ title: "Error", description: "Could not post comment.", variant: "destructive" });
    },
  });

  return (
    <div className="min-h-screen bg-background">
      <Header />
      <main className="max-w-2xl mx-auto px-4 py-6 flex flex-col gap-6">
        <Link href="/">
          <button className="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors" data-testid="button-back">
            <ChevronLeft className="w-4 h-4" />
            Back to feed
          </button>
        </Link>

        {isLoading && <PrayerSkeleton />}

        {prayer && <PrayerCard prayer={prayer} />}

        {/* Comments section */}
        <div className="flex flex-col gap-4">
          <h2 className="font-semibold text-base" style={{ fontFamily: "'Clash Display', sans-serif" }}>
            Prayer Responses
            {comments && comments.length > 0 && (
              <span className="ml-2 text-sm text-muted-foreground font-normal">({comments.length})</span>
            )}
          </h2>

          {/* Comment form */}
          <div className="rounded-xl border border-border bg-card p-4 flex flex-col gap-3">
            {!user && (
              <div className="flex items-center gap-2">
                <Input
                  placeholder="Your name"
                  value={postAnon ? "" : commentName}
                  onChange={e => setCommentName(e.target.value)}
                  disabled={postAnon}
                  className="flex-1"
                  data-testid="input-comment-name"
                />
                <Button
                  type="button"
                  variant={postAnon ? "default" : "outline"}
                  size="sm"
                  onClick={() => setPostAnon(v => !v)}
                  className={postAnon ? "bg-blue-500/15 text-blue-400 border-blue-500/25" : ""}
                >
                  Anon
                </Button>
              </div>
            )}
            <Textarea
              placeholder="Share a word of encouragement, a prayer, or your heart..."
              value={commentText}
              onChange={e => setCommentText(e.target.value)}
              rows={3}
              maxLength={500}
              className="resize-none"
              data-testid="textarea-comment"
            />
            <div className="flex justify-end">
              <Button
                onClick={() => addComment.mutate()}
                disabled={addComment.isPending || !commentText.trim()}
                size="sm"
                className="bg-blue-500 hover:bg-blue-400 text-white font-semibold gap-2"
                data-testid="button-submit-comment"
              >
                <Send className="w-3.5 h-3.5" />
                {addComment.isPending ? "Posting..." : "Post Response"}
              </Button>
            </div>
          </div>

          {/* Comment list */}
          {!comments && (
            <div className="flex flex-col gap-2">
              {[...Array(2)].map((_, i) => <div key={i} className="skeleton h-16 rounded-xl" />)}
            </div>
          )}

          {comments?.length === 0 && (
            <div className="text-center py-8 text-muted-foreground text-sm">
              No responses yet. Be the first to offer a prayer.
            </div>
          )}

          <div className="flex flex-col gap-3">
            {comments?.map(comment => (
              <div key={comment.id} className="rounded-xl border border-border bg-card/50 p-4" data-testid={`comment-${comment.id}`}>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-sm font-medium text-foreground">{comment.displayName}</span>
                  <span className="text-xs text-muted-foreground">{getTimeAgo(comment.createdAt)}</span>
                </div>
                <p className="text-sm text-foreground/85 leading-relaxed">{comment.commentText}</p>
              </div>
            ))}
          </div>
        </div>
      </main>
    </div>
  );
}

function getTimeAgo(date: Date | string | number | null): string {
  if (!date) return "";
  const d = new Date(date);
  const now = new Date();
  const diffMs = now.getTime() - d.getTime();
  const diffMin = Math.floor(diffMs / 60000);
  const diffHour = Math.floor(diffMin / 60);
  const diffDay = Math.floor(diffHour / 24);
  if (diffMin < 1) return "just now";
  if (diffMin < 60) return `${diffMin}m ago`;
  if (diffHour < 24) return `${diffHour}h ago`;
  return `${diffDay}d ago`;
}
