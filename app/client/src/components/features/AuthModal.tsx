import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/lib/authContext";
import { apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
}

type Mode = "login" | "signup";

export default function AuthModal({ open, onClose }: AuthModalProps) {
  const [mode, setMode] = useState<Mode>("login");
  const [loading, setLoading] = useState(false);
  const { login } = useAuth();
  const { toast } = useToast();

  const [form, setForm] = useState({
    email: "",
    password: "",
    username: "",
    displayName: "",
  });

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setForm(f => ({ ...f, [e.target.name]: e.target.value }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const endpoint = mode === "login" ? "/api/auth/login" : "/api/auth/signup";
      const res = await apiRequest("POST", endpoint, form);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Something went wrong");
      login(data.user);
      toast({ title: mode === "login" ? "Welcome back" : "Account created", description: `Signed in as ${data.user.displayName || data.user.username}` });
      onClose();
    } catch (err: any) {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={v => !v && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle style={{ fontFamily: "'Clash Display', sans-serif" }}>
            {mode === "login" ? "Welcome back" : "Join PrayerHub"}
          </DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4 pt-2">
          {mode === "signup" && (
            <>
              <div className="grid gap-1.5">
                <Label htmlFor="displayName">Your name</Label>
                <Input id="displayName" name="displayName" placeholder="How you'll appear to others" value={form.displayName} onChange={handleChange} required data-testid="input-display-name" />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="username">Username</Label>
                <Input id="username" name="username" placeholder="@yourname" value={form.username} onChange={handleChange} required data-testid="input-username" />
              </div>
            </>
          )}

          <div className="grid gap-1.5">
            <Label htmlFor="email">Email</Label>
            <Input id="email" name="email" type="email" placeholder="you@example.com" value={form.email} onChange={handleChange} required data-testid="input-email" />
          </div>

          <div className="grid gap-1.5">
            <Label htmlFor="password">Password</Label>
            <Input id="password" name="password" type="password" placeholder="••••••••" value={form.password} onChange={handleChange} required data-testid="input-password" />
          </div>

          <Button type="submit" disabled={loading} className="bg-blue-500 hover:bg-blue-400 text-white font-semibold w-full" data-testid="button-auth-submit">
            {loading ? "Please wait..." : mode === "login" ? "Sign In" : "Create Account"}
          </Button>
        </form>

        <div className="text-center text-sm text-muted-foreground pt-1">
          {mode === "login" ? (
            <span>New here? <button type="button" className="text-blue-400 hover:underline" onClick={() => setMode("signup")}>Create an account</button></span>
          ) : (
            <span>Already have an account? <button type="button" className="text-blue-400 hover:underline" onClick={() => setMode("login")}>Sign in</button></span>
          )}
        </div>

        <div className="relative">
          <div className="absolute inset-0 flex items-center"><span className="w-full border-t border-border" /></div>
          <div className="relative flex justify-center text-xs uppercase"><span className="bg-card px-2 text-muted-foreground">or</span></div>
        </div>

        <p className="text-center text-sm text-muted-foreground pb-1">
          You can also <button type="button" className="text-blue-400 hover:underline" onClick={onClose}>post anonymously</button> without an account.
        </p>
      </DialogContent>
    </Dialog>
  );
}
