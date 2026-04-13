import { useAuth } from "@/lib/authContext";
import Header from "@/components/layout/Header";
import { Button } from "@/components/ui/button";
import { Link } from "wouter";
import { LogOut, User } from "lucide-react";
import AuthModal from "@/components/features/AuthModal";
import { useState } from "react";

export default function Profile() {
  const { user, logout, isAuthenticated } = useAuth();
  const [showAuth, setShowAuth] = useState(false);

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen bg-background">
        <Header />
        <main className="max-w-2xl mx-auto px-4 py-16 flex flex-col items-center gap-6 text-center">
          <div className="w-16 h-16 rounded-full bg-secondary flex items-center justify-center">
            <User className="w-8 h-8 text-muted-foreground" />
          </div>
          <div>
            <h1 className="text-xl font-bold mb-2" style={{ fontFamily: "'Clash Display', sans-serif" }}>
              You're not signed in
            </h1>
            <p className="text-sm text-muted-foreground max-w-sm">
              Create an account to track your prayers and stay connected with the community.
            </p>
          </div>
          <Button
            onClick={() => setShowAuth(true)}
            className="bg-blue-500 hover:bg-blue-400 text-white font-semibold"
            data-testid="button-profile-sign-in"
          >
            Sign In or Create Account
          </Button>
          <Link href="/">
            <button className="text-sm text-muted-foreground hover:text-foreground transition-colors" data-testid="button-back-to-feed">
              Back to feed
            </button>
          </Link>
        </main>
        <AuthModal open={showAuth} onClose={() => setShowAuth(false)} />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <Header />
      <main className="max-w-2xl mx-auto px-4 py-8 flex flex-col gap-6">
        {/* Profile card */}
        <div className="rounded-xl border border-border bg-card p-6 flex items-center gap-4">
          <div className="w-14 h-14 rounded-full bg-blue-500/15 flex items-center justify-center shrink-0">
            <span className="text-blue-400 text-xl font-bold" style={{ fontFamily: "'Clash Display', sans-serif" }}>
              {(user?.displayName || user?.username || "A").charAt(0).toUpperCase()}
            </span>
          </div>
          <div className="flex-1 min-w-0">
            <h1 className="font-bold text-lg truncate" style={{ fontFamily: "'Clash Display', sans-serif" }}>
              {user?.displayName || user?.username}
            </h1>
            {user?.username && (
              <p className="text-sm text-muted-foreground">@{user.username}</p>
            )}
            {user?.email && (
              <p className="text-sm text-muted-foreground truncate">{user.email}</p>
            )}
          </div>
        </div>

        {/* Community message */}
        <div className="rounded-xl border border-blue-500/20 bg-blue-500/10 p-5 text-center">
          <p className="text-sm text-blue-400/90 leading-relaxed">
            Thank you for being part of PrayerHub. Every prayer you post and every time you click "I'm Praying" — it matters. Keep standing with your community.
          </p>
        </div>

        {/* Sign out */}
        <div className="flex justify-center pt-2">
          <Button
            variant="ghost"
            onClick={logout}
            className="text-muted-foreground hover:text-destructive gap-2"
            data-testid="button-sign-out"
          >
            <LogOut className="w-4 h-4" />
            Sign Out
          </Button>
        </div>

        <div className="text-center">
          <Link href="/">
            <button className="text-sm text-muted-foreground hover:text-foreground transition-colors">
              Back to feed
            </button>
          </Link>
        </div>
      </main>
    </div>
  );
}
