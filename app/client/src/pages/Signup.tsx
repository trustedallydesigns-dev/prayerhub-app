import { useState } from "react";
import { useLocation, useSearch } from "wouter";
import { useAuth } from "@/lib/authContext";
import { signUp, login as dbLogin } from "@/lib/db";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ArrowRight, UserCheck, Ghost, Eye, EyeOff, Check, HandHeart, Users, Bell, Sparkles } from "lucide-react";
import PostPrayerModal from "@/components/features/PostPrayerModal";

type Step = "choose" | "account" | "login" | "welcome";

export default function Signup() {
  const [, navigate] = useLocation();
  const search = useSearch();
  const params = new URLSearchParams(search);
  const nextPath = params.get("next") || "/";

  const { login } = useAuth();
  const { toast } = useToast();

  const [step, setStep] = useState<Step>("choose");
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showPostModal, setShowPostModal] = useState(false);
  const [newUserName, setNewUserName] = useState("");

  const [form, setForm] = useState({
    displayName: "",
    username: "",
    email: "",
    password: "",
    confirmPassword: "",
  });

  const [errors, setErrors] = useState<Record<string, string>>({});

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setForm(f => ({ ...f, [name]: value }));
    if (errors[name]) setErrors(prev => { const n = { ...prev }; delete n[name]; return n; });
  };

  const validateAccount = () => {
    const errs: Record<string, string> = {};
    if (!form.displayName.trim()) errs.displayName = "Your name is required";
    if (!form.username.trim() || form.username.length < 3) errs.username = "Must be at least 3 characters";
    if (!/^[a-zA-Z0-9_]+$/.test(form.username)) errs.username = "Letters, numbers, and underscores only";
    if (!form.email.trim() || !/\S+@\S+\.\S+/.test(form.email)) errs.email = "Enter a valid email address";
    if (form.password.length < 6) errs.password = "At least 6 characters required";
    if (form.password !== form.confirmPassword) errs.confirmPassword = "Passwords don't match";
    return errs;
  };

  const handleAnonymous = () => {
    navigate(nextPath);
    toast({
      title: "Welcome to PrayerHub",
      description: "You're browsing as a guest. You can post prayers anonymously anytime.",
    });
  };

  const handleCreateAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs = validateAccount();
    if (Object.keys(errs).length > 0) { setErrors(errs); return; }

    setLoading(true);
    try {
      const user = await signUp({
        displayName: form.displayName.trim(),
        username: form.username.trim().toLowerCase(),
        email: form.email.trim().toLowerCase(),
        password: form.password,
      });
      login(user);
      setNewUserName(form.displayName.trim().split(" ")[0]);
      setStep("welcome");
      toast({ title: "Welcome to PrayerHub", description: "Your account is ready. Let's pray together." });
    } catch (err: any) {
      toast({ title: "Couldn't create account", description: err.message, variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (!form.email.trim()) errs.email = "Email is required";
    if (!form.password.trim()) errs.password = "Password is required";
    if (Object.keys(errs).length > 0) { setErrors(errs); return; }

    setLoading(true);
    try {
      const user = await dbLogin(form.email.trim().toLowerCase(), form.password);
      login(user);
      toast({ title: "Welcome back", description: `Signed in as ${user.displayName || user.username}` });
      navigate(nextPath);
    } catch (err: any) {
      toast({ title: "Sign in failed", description: err.message, variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  // Password strength indicator
  const passwordStrength = (() => {
    const p = form.password;
    if (!p) return 0;
    let score = 0;
    if (p.length >= 6) score++;
    if (p.length >= 10) score++;
    if (/[A-Z]/.test(p)) score++;
    if (/[0-9]/.test(p)) score++;
    if (/[^a-zA-Z0-9]/.test(p)) score++;
    return score;
  })();

  const strengthLabel = ["", "Weak", "Fair", "Good", "Strong", "Very strong"][passwordStrength];
  const strengthColor = ["", "bg-red-500", "bg-orange-400", "bg-yellow-400", "bg-green-400", "bg-green-500"][passwordStrength];

  return (
    <div className="min-h-screen bg-background flex flex-col">

      {/* Minimal header */}
      <header className="border-b border-border px-6 h-14 flex items-center justify-between shrink-0">
        <button
          onClick={() => navigate("/")}
          className="flex items-center gap-2.5 text-foreground hover:opacity-80 transition-opacity"
        >
          <svg viewBox="0 0 36 36" fill="none" className="w-7 h-7" aria-label="PrayerHub logo">
            <rect width="36" height="36" rx="9" fill="hsl(220 35% 14%)" />
            <path d="M18 7C14.2 7 11 10.2 11 14.5C11 20.5 18 29 18 29C18 29 25 20.5 25 14.5C25 10.2 21.8 7 18 7Z" fill="hsl(210 65% 58%)" opacity="0.9" />
            <path d="M14.5 14.5C14.5 12.6 16.1 11 18 11C19.9 11 21.5 12.6 21.5 14.5" stroke="hsl(220 35% 9%)" strokeWidth="1.6" strokeLinecap="round" />
          </svg>
          <span className="font-bold text-[15px]" style={{ fontFamily: "'Clash Display', sans-serif" }}>
            Prayer<span className="text-blue-400">Hub</span>
          </span>
        </button>
        {step !== "choose" && step !== "welcome" && (
          <button
            onClick={() => { setStep("choose"); setErrors({}); }}
            className="text-sm text-muted-foreground hover:text-foreground transition-colors"
          >
            Back
          </button>
        )}
      </header>

      <main className="flex-1 flex items-center justify-center px-4 py-12">
        <div className="w-full max-w-md">

          {/* WELCOME SCREEN */}
          {step === "welcome" && (
            <div className="flex flex-col items-center gap-6 text-center fade-in-up">
              {/* Icon */}
              <div className="w-20 h-20 rounded-full bg-blue-500/15 border border-blue-500/30 flex items-center justify-center">
                <HandHeart className="w-10 h-10 text-blue-400" />
              </div>

              {/* Heading */}
              <div className="flex flex-col gap-2">
                <h1 className="text-3xl font-bold" style={{ fontFamily: "'Clash Display', sans-serif" }}>
                  Welcome{newUserName ? `, ${newUserName}` : ""}
                </h1>
                <p className="text-muted-foreground text-sm leading-relaxed max-w-xs mx-auto">
                  Your account is set up. Now let the community stand with you — share your first prayer request and let faith move.
                </p>
              </div>

              {/* What to expect cards */}
              <div className="w-full flex flex-col gap-2.5 text-left mt-1">
                <div className="flex items-start gap-3 rounded-xl border border-border bg-card p-4">
                  <div className="w-8 h-8 rounded-lg bg-blue-500/15 flex items-center justify-center shrink-0 mt-0.5">
                    <Users className="w-4 h-4 text-blue-400" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold mb-0.5" style={{ fontFamily: "'Clash Display', sans-serif" }}>Real people, real prayer</p>
                    <p className="text-xs text-muted-foreground leading-relaxed">Every request you share reaches the full PrayerHub community. They pray. You see the count go up in real time.</p>
                  </div>
                </div>

                <div className="flex items-start gap-3 rounded-xl border border-border bg-card p-4">
                  <div className="w-8 h-8 rounded-lg bg-blue-500/15 flex items-center justify-center shrink-0 mt-0.5">
                    <Bell className="w-4 h-4 text-blue-400" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold mb-0.5" style={{ fontFamily: "'Clash Display', sans-serif" }}>Daily pinned prayer</p>
                    <p className="text-xs text-muted-foreground leading-relaxed">The most prayed-for request gets pinned at the top of the feed each day. Yours could be next.</p>
                  </div>
                </div>

                <div className="flex items-start gap-3 rounded-xl border border-border bg-card p-4">
                  <div className="w-8 h-8 rounded-lg bg-blue-500/15 flex items-center justify-center shrink-0 mt-0.5">
                    <Sparkles className="w-4 h-4 text-blue-400" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold mb-0.5" style={{ fontFamily: "'Clash Display', sans-serif" }}>Your history, always here</p>
                    <p className="text-xs text-muted-foreground leading-relaxed">Every prayer you post is saved to your profile. Come back to see prayers answered over time.</p>
                  </div>
                </div>
              </div>

              {/* CTA buttons */}
              <div className="w-full flex flex-col gap-3 mt-1">
                <Button
                  onClick={() => setShowPostModal(true)}
                  className="bg-blue-600 hover:bg-blue-500 text-white font-semibold w-full py-5 text-base"
                >
                  <HandHeart className="w-4 h-4 mr-2" />
                  Post My First Prayer
                </Button>
                <button
                  onClick={() => navigate(nextPath)}
                  className="text-sm text-muted-foreground hover:text-foreground transition-colors py-1"
                >
                  I'll explore first
                </button>
              </div>
            </div>
          )}

          {/* STEP 1: CHOOSE */}
          {step === "choose" && (
            <div className="flex flex-col gap-5 fade-in-up">
              <div className="text-center mb-1">
                <h1 className="text-2xl font-bold mb-2" style={{ fontFamily: "'Clash Display', sans-serif" }}>
                  How do you want to join?
                </h1>
                <p className="text-sm text-muted-foreground leading-relaxed">
                  Both paths let you post prayers and stand with the community. The difference is identity and continuity.
                </p>
              </div>

              {/* Account card */}
              <button
                onClick={() => setStep("account")}
                className="group w-full text-left rounded-xl border border-border bg-card hover:border-blue-500/50 hover:bg-blue-500/5 p-5 transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                data-testid="button-choose-account"
              >
                <div className="flex items-start gap-4">
                  <div className="w-10 h-10 rounded-lg bg-blue-500/15 flex items-center justify-center shrink-0 group-hover:bg-blue-500/25 transition-colors mt-0.5">
                    <UserCheck className="w-5 h-5 text-blue-400" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <h2 className="font-semibold text-[15px]" style={{ fontFamily: "'Clash Display', sans-serif" }}>
                        Create an Account
                      </h2>
                      <ArrowRight className="w-4 h-4 text-muted-foreground group-hover:text-blue-400 group-hover:translate-x-0.5 transition-all shrink-0" />
                    </div>
                    <p className="text-sm text-muted-foreground leading-relaxed">
                      Post under your name, build a prayer history, and become a known voice in the community.
                    </p>
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {["Named posts", "Prayer history", "Community identity"].map(tag => (
                        <span key={tag} className="text-xs bg-blue-500/10 text-blue-400 border border-blue-500/20 px-2 py-0.5 rounded-md font-medium">
                          {tag}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              </button>

              {/* Anonymous card */}
              <button
                onClick={handleAnonymous}
                className="group w-full text-left rounded-xl border border-border bg-card hover:border-border/80 hover:bg-card/80 p-5 transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border"
                data-testid="button-choose-anonymous"
              >
                <div className="flex items-start gap-4">
                  <div className="w-10 h-10 rounded-lg bg-secondary flex items-center justify-center shrink-0 group-hover:bg-secondary/80 transition-colors mt-0.5">
                    <Ghost className="w-5 h-5 text-muted-foreground" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <h2 className="font-semibold text-[15px]" style={{ fontFamily: "'Clash Display', sans-serif" }}>
                        Continue Anonymously
                      </h2>
                      <ArrowRight className="w-4 h-4 text-muted-foreground shrink-0 group-hover:translate-x-0.5 transition-transform" />
                    </div>
                    <p className="text-sm text-muted-foreground leading-relaxed">
                      Post prayer requests without an account. Your name won't appear — just the prayer.
                    </p>
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {["No account needed", "Posts as Anonymous", "Pray freely"].map(tag => (
                        <span key={tag} className="text-xs bg-secondary text-muted-foreground border border-border px-2 py-0.5 rounded-md font-medium">
                          {tag}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              </button>

              <p className="text-center text-sm text-muted-foreground pt-1">
                Already have an account?{" "}
                <button
                  className="text-blue-400 hover:underline font-medium"
                  onClick={() => setStep("login")}
                  data-testid="button-go-to-login"
                >
                  Sign in
                </button>
              </p>
            </div>
          )}

          {/* STEP 2: CREATE ACCOUNT */}
          {step === "account" && (
            <div className="fade-in-up">
              <div className="text-center mb-7">
                <h1 className="text-2xl font-bold mb-1.5" style={{ fontFamily: "'Clash Display', sans-serif" }}>
                  Create your account
                </h1>
                <p className="text-sm text-muted-foreground">
                  Free forever. No spam. Just prayer.
                </p>
              </div>

              <form onSubmit={handleCreateAccount} className="flex flex-col gap-4" noValidate>
                <div className="grid gap-1.5">
                  <Label htmlFor="displayName">Your name</Label>
                  <Input
                    id="displayName"
                    name="displayName"
                    placeholder="How others will see you"
                    value={form.displayName}
                    onChange={handleChange}
                    autoFocus
                    autoComplete="name"
                    data-testid="input-display-name"
                    className={errors.displayName ? "border-destructive focus-visible:ring-destructive" : ""}
                  />
                  {errors.displayName && <p className="text-xs text-destructive">{errors.displayName}</p>}
                </div>

                <div className="grid gap-1.5">
                  <Label htmlFor="username">Username</Label>
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground text-sm select-none">@</span>
                    <Input
                      id="username"
                      name="username"
                      placeholder="yourname"
                      value={form.username}
                      onChange={e => handleChange({ ...e, target: { ...e.target, name: "username", value: e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, "") } })}
                      className={`pl-7 ${errors.username ? "border-destructive focus-visible:ring-destructive" : ""}`}
                      autoComplete="username"
                      data-testid="input-username"
                    />
                  </div>
                  {errors.username && <p className="text-xs text-destructive">{errors.username}</p>}
                </div>

                <div className="grid gap-1.5">
                  <Label htmlFor="email">Email address</Label>
                  <Input
                    id="email"
                    name="email"
                    type="email"
                    placeholder="you@example.com"
                    value={form.email}
                    onChange={handleChange}
                    className={errors.email ? "border-destructive focus-visible:ring-destructive" : ""}
                    autoComplete="email"
                    data-testid="input-email"
                  />
                  {errors.email && <p className="text-xs text-destructive">{errors.email}</p>}
                </div>

                <div className="grid gap-1.5">
                  <Label htmlFor="password">Password</Label>
                  <div className="relative">
                    <Input
                      id="password"
                      name="password"
                      type={showPassword ? "text" : "password"}
                      placeholder="At least 6 characters"
                      value={form.password}
                      onChange={handleChange}
                      className={`pr-10 ${errors.password ? "border-destructive focus-visible:ring-destructive" : ""}`}
                      autoComplete="new-password"
                      data-testid="input-password"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(v => !v)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
                      tabIndex={-1}
                      aria-label={showPassword ? "Hide password" : "Show password"}
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                  {/* Password strength bar */}
                  {form.password && (
                    <div className="flex items-center gap-2 mt-0.5">
                      <div className="flex gap-1 flex-1">
                        {[1, 2, 3, 4, 5].map(i => (
                          <div
                            key={i}
                            className={`h-1 flex-1 rounded-full transition-all duration-300 ${i <= passwordStrength ? strengthColor : "bg-border"}`}
                          />
                        ))}
                      </div>
                      <span className={`text-xs font-medium ${passwordStrength >= 4 ? "text-green-400" : passwordStrength >= 3 ? "text-yellow-400" : "text-muted-foreground"}`}>
                        {strengthLabel}
                      </span>
                    </div>
                  )}
                  {errors.password && <p className="text-xs text-destructive">{errors.password}</p>}
                </div>

                <div className="grid gap-1.5">
                  <Label htmlFor="confirmPassword">Confirm password</Label>
                  <Input
                    id="confirmPassword"
                    name="confirmPassword"
                    type={showPassword ? "text" : "password"}
                    placeholder="Repeat your password"
                    value={form.confirmPassword}
                    onChange={handleChange}
                    className={errors.confirmPassword ? "border-destructive focus-visible:ring-destructive" : ""}
                    autoComplete="new-password"
                    data-testid="input-confirm-password"
                  />
                  {form.confirmPassword && !errors.confirmPassword && form.password === form.confirmPassword && (
                    <p className="text-xs text-green-400 flex items-center gap-1">
                      <Check className="w-3 h-3" /> Passwords match
                    </p>
                  )}
                  {errors.confirmPassword && <p className="text-xs text-destructive">{errors.confirmPassword}</p>}
                </div>

                <Button
                  type="submit"
                  disabled={loading}
                  className="bg-blue-600 hover:bg-blue-500 text-white font-semibold w-full mt-1"
                  data-testid="button-create-account"
                >
                  {loading ? "Creating your account..." : "Create Account"}
                </Button>

                <p className="text-center text-xs text-muted-foreground leading-relaxed">
                  By creating an account you agree to our terms. We don't sell your data. Ever.
                </p>
              </form>

              <p className="text-center text-sm text-muted-foreground mt-5">
                Already have an account?{" "}
                <button
                  className="text-blue-400 hover:underline font-medium"
                  onClick={() => { setStep("login"); setErrors({}); }}
                >
                  Sign in
                </button>
              </p>
            </div>
          )}

          {/* STEP 3: LOGIN */}
          {step === "login" && (
            <div className="fade-in-up">
              <div className="text-center mb-7">
                <h1 className="text-2xl font-bold mb-1.5" style={{ fontFamily: "'Clash Display', sans-serif" }}>
                  Welcome back
                </h1>
                <p className="text-sm text-muted-foreground">
                  Sign in to your PrayerHub account.
                </p>
              </div>

              <form onSubmit={handleLogin} className="flex flex-col gap-4" noValidate>
                <div className="grid gap-1.5">
                  <Label htmlFor="login-email">Email address</Label>
                  <Input
                    id="login-email"
                    name="email"
                    type="email"
                    placeholder="you@example.com"
                    value={form.email}
                    onChange={handleChange}
                    autoFocus
                    autoComplete="email"
                    className={errors.email ? "border-destructive focus-visible:ring-destructive" : ""}
                    data-testid="input-login-email"
                  />
                  {errors.email && <p className="text-xs text-destructive">{errors.email}</p>}
                </div>

                <div className="grid gap-1.5">
                  <Label htmlFor="login-password">Password</Label>
                  <div className="relative">
                    <Input
                      id="login-password"
                      name="password"
                      type={showPassword ? "text" : "password"}
                      placeholder="Your password"
                      value={form.password}
                      onChange={handleChange}
                      className={`pr-10 ${errors.password ? "border-destructive focus-visible:ring-destructive" : ""}`}
                      autoComplete="current-password"
                      data-testid="input-login-password"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(v => !v)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
                      tabIndex={-1}
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                  {errors.password && <p className="text-xs text-destructive">{errors.password}</p>}
                </div>

                <Button
                  type="submit"
                  disabled={loading}
                  className="bg-blue-600 hover:bg-blue-500 text-white font-semibold w-full mt-1"
                  data-testid="button-sign-in"
                >
                  {loading ? "Signing in..." : "Sign In"}
                </Button>
              </form>

              <p className="text-center text-sm text-muted-foreground mt-5">
                New to PrayerHub?{" "}
                <button
                  className="text-blue-400 hover:underline font-medium"
                  onClick={() => { setStep("choose"); setErrors({}); }}
                >
                  Create an account
                </button>
              </p>
            </div>
          )}

        </div>
      </main>

      {/* Post Prayer Modal — triggered from welcome screen */}
      <PostPrayerModal
        open={showPostModal}
        onClose={() => {
          setShowPostModal(false);
          navigate(nextPath);
        }}
      />
    </div>
  );
}
