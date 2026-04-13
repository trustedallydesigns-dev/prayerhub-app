import { useState } from "react";
import { useLocation } from "wouter";
import { useAuth } from "@/lib/authContext";
import { apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ArrowRight, UserCheck, Ghost, Eye, EyeOff } from "lucide-react";

type Step = "choose" | "account" | "login";

export default function Signup() {
  const [, navigate] = useLocation();
  const { login } = useAuth();
  const { toast } = useToast();

  const [step, setStep] = useState<Step>("choose");
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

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
    if (errors[name]) setErrors(e => { const n = { ...e }; delete n[name]; return n; });
  };

  const validateAccount = () => {
    const errs: Record<string, string> = {};
    if (!form.displayName.trim()) errs.displayName = "Your name is required";
    if (!form.username.trim() || form.username.length < 3) errs.username = "Username must be at least 3 characters";
    if (!/^[a-zA-Z0-9_]+$/.test(form.username)) errs.username = "Letters, numbers, and underscores only";
    if (!form.email.trim() || !/\S+@\S+\.\S+/.test(form.email)) errs.email = "Enter a valid email address";
    if (form.password.length < 6) errs.password = "Password must be at least 6 characters";
    if (form.password !== form.confirmPassword) errs.confirmPassword = "Passwords don't match";
    return errs;
  };

  const handleAnonymous = () => {
    navigate("/");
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
      const res = await apiRequest("POST", "/api/auth/signup", {
        displayName: form.displayName.trim(),
        username: form.username.trim().toLowerCase(),
        email: form.email.trim().toLowerCase(),
        password: form.password,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Something went wrong");
      login(data.user);
      toast({ title: "Welcome to PrayerHub", description: "Your account is ready. Let's pray together." });
      navigate("/");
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
      const res = await apiRequest("POST", "/api/auth/login", {
        email: form.email.trim().toLowerCase(),
        password: form.password,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Invalid credentials");
      login(data.user);
      toast({ title: "Welcome back", description: `Signed in as ${data.user.displayName || data.user.username}` });
      navigate("/");
    } catch (err: any) {
      toast({ title: "Sign in failed", description: err.message, variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-background flex flex-col">
      {/* Minimal header */}
      <header className="border-b border-border px-6 h-14 flex items-center justify-between">
        <button
          onClick={() => navigate("/")}
          className="flex items-center gap-2.5 text-foreground hover:opacity-80 transition-opacity"
        >
          <svg viewBox="0 0 36 36" fill="none" className="w-7 h-7" aria-label="PrayerHub">
            <rect width="36" height="36" rx="9" fill="hsl(220 35% 14%)" />
            <path d="M18 7C14.2 7 11 10.2 11 14.5C11 20.5 18 29 18 29C18 29 25 20.5 25 14.5C25 10.2 21.8 7 18 7Z" fill="hsl(210 65% 58%)" opacity="0.9" />
            <path d="M14.5 14.5C14.5 12.6 16.1 11 18 11C19.9 11 21.5 12.6 21.5 14.5" stroke="hsl(220 35% 9%)" strokeWidth="1.6" strokeLinecap="round" />
          </svg>
          <span className="font-bold text-[15px]" style={{ fontFamily: "'Clash Display', sans-serif" }}>
            Prayer<span className="text-blue-400">Hub</span>
          </span>
        </button>
        {step !== "choose" && (
          <button
            onClick={() => setStep("choose")}
            className="text-sm text-muted-foreground hover:text-foreground transition-colors"
          >
            Back
          </button>
        )}
      </header>

      <main className="flex-1 flex items-center justify-center px-4 py-12">
        <div className="w-full max-w-md">

          {/* STEP 1: CHOOSE */}
          {step === "choose" && (
            <div className="flex flex-col gap-6 fade-in-up">
              <div className="text-center mb-2">
                <h1 className="text-2xl font-bold mb-2" style={{ fontFamily: "'Clash Display', sans-serif" }}>
                  How do you want to join?
                </h1>
                <p className="text-sm text-muted-foreground leading-relaxed">
                  Both paths let you post prayers and stand with others. The difference is accountability and continuity.
                </p>
              </div>

              {/* Account option */}
              <button
                onClick={() => setStep("account")}
                className="group w-full text-left rounded-xl border border-border bg-card hover:border-blue-500/40 hover:bg-card/80 p-6 transition-all duration-200"
                data-testid="button-choose-account"
              >
                <div className="flex items-start gap-4">
                  <div className="w-10 h-10 rounded-lg bg-blue-500/15 flex items-center justify-center shrink-0 group-hover:bg-blue-500/25 transition-colors">
                    <UserCheck className="w-5 h-5 text-blue-400" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <h2 className="font-semibold text-base" style={{ fontFamily: "'Clash Display', sans-serif" }}>
                        Create an Account
                      </h2>
                      <ArrowRight className="w-4 h-4 text-muted-foreground group-hover:text-blue-400 transition-colors shrink-0" />
                    </div>
                    <p className="text-sm text-muted-foreground mt-1 leading-relaxed">
                      Post under your name, build a prayer history, and become a known voice in the community.
                    </p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      {["Named posts", "Prayer history", "Community identity"].map(tag => (
                        <span key={tag} className="text-xs bg-blue-500/10 text-blue-400 border border-blue-500/20 px-2 py-0.5 rounded-md">
                          {tag}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              </button>

              {/* Anonymous option */}
              <button
                onClick={handleAnonymous}
                className="group w-full text-left rounded-xl border border-border bg-card hover:border-border/60 hover:bg-card/80 p-6 transition-all duration-200"
                data-testid="button-choose-anonymous"
              >
                <div className="flex items-start gap-4">
                  <div className="w-10 h-10 rounded-lg bg-secondary flex items-center justify-center shrink-0 group-hover:bg-secondary/80 transition-colors">
                    <Ghost className="w-5 h-5 text-muted-foreground" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <h2 className="font-semibold text-base" style={{ fontFamily: "'Clash Display', sans-serif" }}>
                        Continue Anonymously
                      </h2>
                      <ArrowRight className="w-4 h-4 text-muted-foreground shrink-0" />
                    </div>
                    <p className="text-sm text-muted-foreground mt-1 leading-relaxed">
                      Post prayer requests without creating an account. Your name won't appear publicly.
                    </p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      {["No account needed", "Posts marked Anonymous", "Pray for others freely"].map(tag => (
                        <span key={tag} className="text-xs bg-secondary text-muted-foreground border border-border px-2 py-0.5 rounded-md">
                          {tag}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              </button>

              {/* Already have account */}
              <p className="text-center text-sm text-muted-foreground">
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
              <div className="text-center mb-8">
                <h1 className="text-2xl font-bold mb-2" style={{ fontFamily: "'Clash Display', sans-serif" }}>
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
                    data-testid="input-display-name"
                    className={errors.displayName ? "border-destructive" : ""}
                  />
                  {errors.displayName && <p className="text-xs text-destructive">{errors.displayName}</p>}
                </div>

                <div className="grid gap-1.5">
                  <Label htmlFor="username">Username</Label>
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground text-sm">@</span>
                    <Input
                      id="username"
                      name="username"
                      placeholder="yourname"
                      value={form.username}
                      onChange={handleChange}
                      className={`pl-7 ${errors.username ? "border-destructive" : ""}`}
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
                    className={errors.email ? "border-destructive" : ""}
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
                      className={`pr-10 ${errors.password ? "border-destructive" : ""}`}
                      data-testid="input-password"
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

                <div className="grid gap-1.5">
                  <Label htmlFor="confirmPassword">Confirm password</Label>
                  <Input
                    id="confirmPassword"
                    name="confirmPassword"
                    type={showPassword ? "text" : "password"}
                    placeholder="Repeat your password"
                    value={form.confirmPassword}
                    onChange={handleChange}
                    className={errors.confirmPassword ? "border-destructive" : ""}
                    data-testid="input-confirm-password"
                  />
                  {errors.confirmPassword && <p className="text-xs text-destructive">{errors.confirmPassword}</p>}
                </div>

                <Button
                  type="submit"
                  disabled={loading}
                  className="bg-blue-600 hover:bg-blue-500 text-white font-semibold w-full mt-2"
                  data-testid="button-create-account"
                >
                  {loading ? "Creating your account..." : "Create Account"}
                </Button>

                <p className="text-center text-xs text-muted-foreground leading-relaxed">
                  By creating an account you agree to our terms. We don't sell your data. Ever.
                </p>
              </form>

              <p className="text-center text-sm text-muted-foreground mt-6">
                Already have an account?{" "}
                <button
                  className="text-blue-400 hover:underline font-medium"
                  onClick={() => setStep("login")}
                >
                  Sign in
                </button>
              </p>
            </div>
          )}

          {/* STEP 3: LOGIN */}
          {step === "login" && (
            <div className="fade-in-up">
              <div className="text-center mb-8">
                <h1 className="text-2xl font-bold mb-2" style={{ fontFamily: "'Clash Display', sans-serif" }}>
                  Welcome back
                </h1>
                <p className="text-sm text-muted-foreground">
                  Sign in to your PrayerHub account.
                </p>
              </div>

              <form onSubmit={handleLogin} className="flex flex-col gap-4" noValidate>
                <div className="grid gap-1.5">
                  <Label htmlFor="email">Email address</Label>
                  <Input
                    id="email"
                    name="email"
                    type="email"
                    placeholder="you@example.com"
                    value={form.email}
                    onChange={handleChange}
                    autoFocus
                    className={errors.email ? "border-destructive" : ""}
                    data-testid="input-login-email"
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
                      placeholder="Your password"
                      value={form.password}
                      onChange={handleChange}
                      className={`pr-10 ${errors.password ? "border-destructive" : ""}`}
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
                  className="bg-blue-600 hover:bg-blue-500 text-white font-semibold w-full mt-2"
                  data-testid="button-sign-in"
                >
                  {loading ? "Signing in..." : "Sign In"}
                </Button>
              </form>

              <p className="text-center text-sm text-muted-foreground mt-6">
                New to PrayerHub?{" "}
                <button
                  className="text-blue-400 hover:underline font-medium"
                  onClick={() => setStep("choose")}
                >
                  Create an account
                </button>
              </p>
            </div>
          )}

        </div>
      </main>
    </div>
  );
}
