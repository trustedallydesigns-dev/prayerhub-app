import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/lib/authContext";
import { apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { useQueryClient } from "@tanstack/react-query";

interface Props {
  open: boolean;
  onClose: () => void;
}

export default function PostPrayerModal({ open, onClose }: Props) {
  const { user } = useAuth();
  const { toast } = useToast();
  const qc = useQueryClient();
  const [loading, setLoading] = useState(false);

  const [form, setForm] = useState({
    postAsName: user?.displayName || user?.username || "",
    recipientFirstName: "",
    recipientCity: "",
    recipientState: "",
    prayerText: "",
    isAnonymous: false,
  });

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    setForm(f => ({ ...f, [e.target.name]: e.target.value }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.recipientFirstName.trim()) {
      toast({ title: "Name required", description: "Please enter the first name of the person you're praying for.", variant: "destructive" });
      return;
    }
    if (form.prayerText.trim().length < 10) {
      toast({ title: "Too short", description: "Please write a few more words for this prayer.", variant: "destructive" });
      return;
    }

    setLoading(true);
    try {
      const displayName = form.isAnonymous ? "Anonymous" : (form.postAsName || user?.displayName || "Anonymous");
      const res = await apiRequest("POST", "/api/prayers", {
        userId: form.isAnonymous ? undefined : user?.id,
        displayName,
        recipientFirstName: form.recipientFirstName.trim(),
        recipientCity: form.recipientCity.trim() || undefined,
        recipientState: form.recipientState.trim() || undefined,
        prayerText: form.prayerText.trim(),
      });
      if (!res.ok) {
        const d = await res.json();
        throw new Error(d.error || "Failed to post");
      }
      await qc.invalidateQueries({ queryKey: ["/api/prayers"] });
      toast({ title: "Prayer posted", description: "Your prayer request has been shared with the community." });
      setForm({ postAsName: user?.displayName || "", recipientFirstName: "", recipientCity: "", recipientState: "", prayerText: "", isAnonymous: false });
      onClose();
    } catch (err: any) {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  const remaining = 1000 - form.prayerText.length;

  return (
    <Dialog open={open} onOpenChange={v => !v && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle style={{ fontFamily: "'Clash Display', sans-serif" }}>
            Post a Prayer Request
          </DialogTitle>
          <p className="text-sm text-muted-foreground mt-1">Share your prayer request with the PrayerHub community.</p>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4 pt-1">
          {/* Recipient section */}
          <div className="rounded-lg border border-blue-500/20 bg-blue-500/10 p-4 flex flex-col gap-3">
            <p className="text-xs font-medium text-blue-400 uppercase tracking-wider">Who are we praying for?</p>
            <div className="grid gap-1.5">
              <Label htmlFor="recipientFirstName">First name <span className="text-blue-400">*</span></Label>
              <Input
                id="recipientFirstName"
                name="recipientFirstName"
                placeholder="e.g. Sarah"
                value={form.recipientFirstName}
                onChange={handleChange}
                required
                data-testid="input-recipient-name"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="grid gap-1.5">
                <Label htmlFor="recipientCity">City <span className="text-muted-foreground text-xs">(optional)</span></Label>
                <Input id="recipientCity" name="recipientCity" placeholder="City" value={form.recipientCity} onChange={handleChange} data-testid="input-recipient-city" />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="recipientState">State <span className="text-muted-foreground text-xs">(optional)</span></Label>
                <Input id="recipientState" name="recipientState" placeholder="State" value={form.recipientState} onChange={handleChange} data-testid="input-recipient-state" />
              </div>
            </div>
          </div>

          {/* Prayer text */}
          <div className="grid gap-1.5">
            <Label htmlFor="prayerText">Your prayer request <span className="text-blue-400">*</span></Label>
            <Textarea
              id="prayerText"
              name="prayerText"
              placeholder="Write your prayer request here. Be as specific or general as you feel comfortable sharing..."
              value={form.prayerText}
              onChange={handleChange}
              rows={5}
              maxLength={1000}
              className="resize-none"
              data-testid="textarea-prayer"
            />
            <p className={`text-xs text-right ${remaining < 50 ? "text-blue-400" : "text-muted-foreground"}`}>
              {remaining} characters remaining
            </p>
          </div>

          {/* Post as */}
          <div className="grid gap-1.5">
            <Label htmlFor="postAsName">Post as</Label>
            <div className="flex gap-2 items-center">
              <Input
                id="postAsName"
                name="postAsName"
                placeholder="Your name"
                value={form.isAnonymous ? "" : form.postAsName}
                onChange={handleChange}
                disabled={form.isAnonymous}
                className="flex-1"
                data-testid="input-post-as"
              />
              <Button
                type="button"
                variant={form.isAnonymous ? "default" : "outline"}
                size="sm"
                onClick={() => setForm(f => ({ ...f, isAnonymous: !f.isAnonymous }))}
                className={form.isAnonymous ? "bg-blue-500/15 text-blue-400 border-blue-500/25 hover:bg-blue-500/20" : ""}
                data-testid="button-anonymous"
              >
                Anonymous
              </Button>
            </div>
          </div>

          <Button
            type="submit"
            disabled={loading}
            className="bg-blue-500 hover:bg-blue-400 text-white font-semibold w-full"
            data-testid="button-submit-prayer"
          >
            {loading ? "Posting..." : "Share Prayer Request"}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
