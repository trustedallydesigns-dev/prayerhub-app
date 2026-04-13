import { Link, useLocation } from "wouter";
import { useAuth } from "@/lib/authContext";
import { Button } from "@/components/ui/button";
import { useState } from "react";
import PostPrayerModal from "@/components/features/PostPrayerModal";
import { User, Plus } from "lucide-react";

export default function Header() {
  const { user, logout, isAuthenticated } = useAuth();
  const [, navigate] = useLocation();
  const [showPost, setShowPost] = useState(false);

  return (
    <>
      <header className="sticky top-0 z-50 border-b border-border bg-background/95 backdrop-blur-sm">
        <div className="max-w-2xl mx-auto px-4 h-14 flex items-center justify-between gap-4">
          {/* Logo */}
          <Link href="/" className="flex items-center gap-2.5 shrink-0 group">
            <svg
              aria-label="PrayerHub logo"
              viewBox="0 0 36 36"
              fill="none"
              className="w-8 h-8"
              xmlns="http://www.w3.org/2000/svg"
            >
              {/* Rounded square background — slate blue */}
              <rect width="36" height="36" rx="9" fill="hsl(220 35% 14%)" />
              {/* Praying hands mark — steel blue */}
              <path
                d="M18 7C14.2 7 11 10.2 11 14.5C11 20.5 18 29 18 29C18 29 25 20.5 25 14.5C25 10.2 21.8 7 18 7Z"
                fill="hsl(210 65% 58%)"
                opacity="0.9"
              />
              {/* Crossbar — subtle divider in hands */}
              <path
                d="M14.5 14.5C14.5 12.6 16.1 11 18 11C19.9 11 21.5 12.6 21.5 14.5"
                stroke="hsl(220 35% 14%)"
                strokeWidth="1.6"
                strokeLinecap="round"
                fill="none"
              />
            </svg>
            <span
              className="font-bold text-[15px] tracking-tight text-foreground"
              style={{ fontFamily: "'Clash Display', sans-serif" }}
            >
              Prayer<span className="text-blue-400">Hub</span>
            </span>
          </Link>

          {/* Actions */}
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              onClick={() => setShowPost(true)}
              className="bg-blue-600 hover:bg-blue-500 text-white font-semibold gap-1.5"
              data-testid="button-post-prayer"
            >
              <Plus className="w-4 h-4" />
              <span className="hidden sm:inline">Post Prayer</span>
              <span className="sm:hidden">Post</span>
            </Button>

            {isAuthenticated ? (
              <Link href="/profile">
                <Button variant="ghost" size="sm" className="gap-2 text-muted-foreground hover:text-foreground" data-testid="button-profile">
                  <User className="w-4 h-4" />
                  <span className="hidden sm:inline">{user?.displayName ?? user?.username}</span>
                </Button>
              </Link>
            ) : (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => navigate("/signup")}
                className="text-muted-foreground hover:text-foreground"
                data-testid="button-sign-in"
              >
                Sign In
              </Button>
            )}
          </div>
        </div>
      </header>

      <PostPrayerModal open={showPost} onClose={() => setShowPost(false)} />
    </>
  );
}
