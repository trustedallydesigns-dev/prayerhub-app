import { createClient } from "@supabase/supabase-js";
import type { User, Prayer, Comment, PrayerWithMeta } from "@shared/schema";
import { randomUUID } from "crypto";

// ---------------------------------------------------------------------------
// Supabase server-side client (uses same URL + anon key as frontend)
// No DATABASE_URL or Postgres password required.
// ---------------------------------------------------------------------------

const supabaseUrl = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL || "";
const supabaseKey = process.env.VITE_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY || "";

if (!supabaseUrl || !supabaseKey) {
  console.error("[PrayerHub] FATAL: Missing SUPABASE_URL or SUPABASE_ANON_KEY");
}

const supabase = createClient(supabaseUrl, supabaseKey, {
  auth: { persistSession: false },
});

// ---------------------------------------------------------------------------
// DST-aware EST/EDT midnight helpers
// ---------------------------------------------------------------------------

function isDaylightSaving(date: Date): boolean {
  const year = date.getUTCFullYear();
  const march = new Date(Date.UTC(year, 2, 8));
  march.setUTCDate(8 + (7 - march.getUTCDay()) % 7);
  const nov = new Date(Date.UTC(year, 10, 1));
  nov.setUTCDate(1 + (7 - nov.getUTCDay()) % 7);
  const dstStart = new Date(march.getTime() + 7 * 3600000);
  const dstEnd = new Date(nov.getTime() + 6 * 3600000);
  return date >= dstStart && date < dstEnd;
}

function getMidnightESTTimestamp(): number {
  const now = new Date();
  const offsetHours = isDaylightSaving(now) ? 4 : 5;
  const localNow = new Date(now.getTime() - offsetHours * 3600000);
  const midnight = new Date(localNow);
  midnight.setUTCHours(0, 0, 0, 0);
  return midnight.getTime() + offsetHours * 3600000;
}

function getNextMidnightESTTimestamp(): number {
  return getMidnightESTTimestamp() + 24 * 3600000;
}

// ---------------------------------------------------------------------------
// IStorage interface (all async)
// ---------------------------------------------------------------------------

export interface IStorage {
  createUser(data: { id: string; username?: string; displayName?: string; email?: string; passwordHash?: string; isAnonymous: boolean }): Promise<User>;
  getUserById(id: string): Promise<User | undefined>;
  getUserByEmail(email: string): Promise<User | undefined>;
  getUserByUsername(username: string): Promise<User | undefined>;

  createPrayer(data: { userId?: string; displayName: string; recipientFirstName: string; recipientCity?: string; recipientState?: string; prayerText: string }): Promise<Prayer>;
  getPrayers(limit: number, offset: number, sessionId?: string, userId?: string): Promise<PrayerWithMeta[]>;
  getPinnedPrayer(sessionId?: string, userId?: string): Promise<PrayerWithMeta | undefined>;
  getPrayerById(id: string, sessionId?: string, userId?: string): Promise<PrayerWithMeta | undefined>;
  updatePinnedPrayer(): Promise<Prayer | null>;

  getDailyStats(): Promise<{ nextResetAt: number; todayTotalPrays: number; pinnedTodayCount: number; pinnedPrayerId: string | null }>;

  togglePray(prayerId: string, userId?: string, sessionId?: string): Promise<{ prayed: boolean; prayCount: number }>;
  hasPrayed(prayerId: string, userId?: string, sessionId?: string): Promise<boolean>;

  createComment(data: { prayerId: string; userId?: string; displayName: string; commentText: string }): Promise<Comment>;
  getCommentsByPrayerId(prayerId: string): Promise<Comment[]>;
}

// ---------------------------------------------------------------------------
// Helper: map snake_case DB rows to camelCase types
// ---------------------------------------------------------------------------

function mapUser(row: any): User {
  return {
    id: row.id,
    username: row.username,
    displayName: row.display_name,
    email: row.email,
    passwordHash: row.password_hash,
    isAnonymous: row.is_anonymous,
    createdAt: new Date(row.created_at),
  };
}

function mapPrayer(row: any): Prayer {
  return {
    id: row.id,
    userId: row.user_id,
    displayName: row.display_name,
    recipientFirstName: row.recipient_first_name,
    recipientCity: row.recipient_city,
    recipientState: row.recipient_state,
    prayerText: row.prayer_text,
    prayCount: row.pray_count,
    isPinnedToday: row.is_pinned_today,
    notifiedPinnedAt: row.notified_pinned_at ? new Date(row.notified_pinned_at) : null,
    createdAt: new Date(row.created_at),
  };
}

function mapComment(row: any): Comment {
  return {
    id: row.id,
    prayerId: row.prayer_id,
    userId: row.user_id,
    displayName: row.display_name,
    commentText: row.comment_text,
    createdAt: new Date(row.created_at),
  };
}

// ---------------------------------------------------------------------------
// Storage implementation using Supabase JS client
// ---------------------------------------------------------------------------

export const storage: IStorage = {

  async createUser({ id, username, displayName, email, passwordHash, isAnonymous }) {
    const { data, error } = await supabase.from("users").insert({
      id,
      username: username ?? null,
      display_name: displayName ?? null,
      email: email ?? null,
      password_hash: passwordHash ?? null,
      is_anonymous: isAnonymous,
    }).select().single();

    if (error) throw new Error(`createUser: ${error.message}`);
    return mapUser(data);
  },

  async getUserById(id) {
    const { data, error } = await supabase.from("users").select("*").eq("id", id).maybeSingle();
    if (error) throw new Error(`getUserById: ${error.message}`);
    return data ? mapUser(data) : undefined;
  },

  async getUserByEmail(email) {
    const { data, error } = await supabase.from("users").select("*").eq("email", email).maybeSingle();
    if (error) throw new Error(`getUserByEmail: ${error.message}`);
    return data ? mapUser(data) : undefined;
  },

  async getUserByUsername(username) {
    const { data, error } = await supabase.from("users").select("*").eq("username", username).maybeSingle();
    if (error) throw new Error(`getUserByUsername: ${error.message}`);
    return data ? mapUser(data) : undefined;
  },

  async createPrayer({ userId, displayName, recipientFirstName, recipientCity, recipientState, prayerText }) {
    const { data, error } = await supabase.from("prayers").insert({
      id: randomUUID(),
      user_id: userId ?? null,
      display_name: displayName,
      recipient_first_name: recipientFirstName,
      recipient_city: recipientCity ?? null,
      recipient_state: recipientState ?? null,
      prayer_text: prayerText,
      pray_count: 0,
      is_pinned_today: false,
    }).select().single();

    if (error) throw new Error(`createPrayer: ${error.message}`);
    return mapPrayer(data);
  },

  async getPrayers(limit, offset, sessionId, userId) {
    const { data, error } = await supabase
      .from("prayers")
      .select("*")
      .eq("is_pinned_today", false)
      .order("created_at", { ascending: false })
      .range(offset, offset + limit - 1);

    if (error) throw new Error(`getPrayers: ${error.message}`);
    return Promise.all((data || []).map(p => enrichPrayer(mapPrayer(p), sessionId, userId)));
  },

  async getPinnedPrayer(sessionId, userId) {
    const { data, error } = await supabase
      .from("prayers")
      .select("*")
      .eq("is_pinned_today", true)
      .order("pray_count", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (error) throw new Error(`getPinnedPrayer: ${error.message}`);
    if (!data) return undefined;
    return enrichPrayer(mapPrayer(data), sessionId, userId);
  },

  async getPrayerById(id, sessionId, userId) {
    const { data, error } = await supabase.from("prayers").select("*").eq("id", id).maybeSingle();
    if (error) throw new Error(`getPrayerById: ${error.message}`);
    if (!data) return undefined;
    return enrichPrayer(mapPrayer(data), sessionId, userId);
  },

  async updatePinnedPrayer(): Promise<Prayer | null> {
    const midnightTs = getMidnightESTTimestamp();
    const midnightISO = new Date(midnightTs).toISOString();

    // Who is currently pinned?
    const { data: pinnedRows } = await supabase
      .from("prayers")
      .select("*")
      .eq("is_pinned_today", true)
      .limit(1);
    const previouslyPinned = pinnedRows?.[0] ? mapPrayer(pinnedRows[0]) : null;

    // Reset all pinned flags (update every row by filtering on is_pinned_today = true)
    await supabase.from("prayers").update({ is_pinned_today: false }).eq("is_pinned_today", true);

    // Find today's leader by pray_actions since midnight EST
    // Use RPC or raw approach: count pray_actions grouped by prayer_id
    const { data: actionRows, error: actErr } = await supabase
      .from("pray_actions")
      .select("prayer_id")
      .gte("created_at", midnightISO);

    if (actErr) {
      console.error("[PrayerHub] updatePinnedPrayer action query error:", actErr.message);
    }

    let newPinnedId: string | null = null;

    if (actionRows && actionRows.length > 0) {
      // Count by prayer_id in JS
      const counts: Record<string, number> = {};
      for (const row of actionRows) {
        counts[row.prayer_id] = (counts[row.prayer_id] || 0) + 1;
      }
      // Find the top one
      let maxCount = 0;
      for (const [pid, cnt] of Object.entries(counts)) {
        if (cnt > maxCount) {
          maxCount = cnt;
          newPinnedId = pid;
        }
      }
    }

    if (!newPinnedId) {
      // No pray actions today, pin most recent prayer
      const { data: recentRows } = await supabase
        .from("prayers")
        .select("id")
        .order("created_at", { ascending: false })
        .limit(1);
      if (recentRows?.[0]) {
        newPinnedId = recentRows[0].id;
      }
    }

    if (!newPinnedId) return null;

    // Pin the winner
    await supabase.from("prayers").update({ is_pinned_today: true }).eq("id", newPinnedId);

    // Only notify if this is a NEW leader
    if (previouslyPinned?.id === newPinnedId) return null;

    const { data: newPinnedRow } = await supabase.from("prayers").select("*").eq("id", newPinnedId).single();
    if (!newPinnedRow) return null;
    const newPinned = mapPrayer(newPinnedRow);

    // Check if already notified today
    if (newPinned.notifiedPinnedAt && new Date(newPinned.notifiedPinnedAt).getTime() >= midnightTs) {
      return null;
    }

    // Stamp notified time
    await supabase.from("prayers").update({ notified_pinned_at: new Date().toISOString() }).eq("id", newPinnedId);

    return newPinned;
  },

  async getDailyStats() {
    const midnightTs = getMidnightESTTimestamp();
    const midnightISO = new Date(midnightTs).toISOString();

    // Count today's total pray actions
    const { count: todayTotal } = await supabase
      .from("pray_actions")
      .select("*", { count: "exact", head: true })
      .gte("created_at", midnightISO);

    // Get current pinned prayer
    const { data: pinnedRows } = await supabase
      .from("prayers")
      .select("*")
      .eq("is_pinned_today", true)
      .limit(1);
    const pinned = pinnedRows?.[0];

    let pinnedTodayCount = 0;
    if (pinned) {
      const { count } = await supabase
        .from("pray_actions")
        .select("*", { count: "exact", head: true })
        .eq("prayer_id", pinned.id)
        .gte("created_at", midnightISO);
      pinnedTodayCount = count ?? 0;
    }

    return {
      nextResetAt: getNextMidnightESTTimestamp(),
      todayTotalPrays: todayTotal ?? 0,
      pinnedTodayCount,
      pinnedPrayerId: pinned?.id ?? null,
    };
  },

  async togglePray(prayerId, userId, sessionId) {
    const existing = await this.hasPrayed(prayerId, userId, sessionId);

    if (existing) {
      // Remove the pray action
      if (userId) {
        await supabase.from("pray_actions").delete().eq("prayer_id", prayerId).eq("user_id", userId);
      } else if (sessionId) {
        await supabase.from("pray_actions").delete().eq("prayer_id", prayerId).eq("session_id", sessionId);
      }
      // Decrement pray count
      const { data: cur } = await supabase.from("prayers").select("pray_count").eq("id", prayerId).single();
      const newCount = Math.max(0, (cur?.pray_count ?? 1) - 1);
      await supabase.from("prayers").update({ pray_count: newCount }).eq("id", prayerId);
    } else {
      // Insert pray action
      await supabase.from("pray_actions").insert({
        id: randomUUID(),
        prayer_id: prayerId,
        user_id: userId ?? null,
        session_id: sessionId ?? null,
      });
      // Increment pray count
      const { data: cur } = await supabase.from("prayers").select("pray_count").eq("id", prayerId).single();
      const newCount = (cur?.pray_count ?? 0) + 1;
      await supabase.from("prayers").update({ pray_count: newCount }).eq("id", prayerId);
    }

    const { data: updated } = await supabase.from("prayers").select("pray_count").eq("id", prayerId).single();
    return { prayed: !existing, prayCount: updated?.pray_count ?? 0 };
  },

  async hasPrayed(prayerId, userId, sessionId) {
    if (userId) {
      const { data } = await supabase.from("pray_actions").select("id").eq("prayer_id", prayerId).eq("user_id", userId).limit(1);
      return (data?.length ?? 0) > 0;
    }
    if (sessionId) {
      const { data } = await supabase.from("pray_actions").select("id").eq("prayer_id", prayerId).eq("session_id", sessionId).limit(1);
      return (data?.length ?? 0) > 0;
    }
    return false;
  },

  async createComment({ prayerId, userId, displayName, commentText }) {
    const { data, error } = await supabase.from("comments").insert({
      id: randomUUID(),
      prayer_id: prayerId,
      user_id: userId ?? null,
      display_name: displayName,
      comment_text: commentText,
    }).select().single();

    if (error) throw new Error(`createComment: ${error.message}`);
    return mapComment(data);
  },

  async getCommentsByPrayerId(prayerId) {
    const { data, error } = await supabase
      .from("comments")
      .select("*")
      .eq("prayer_id", prayerId)
      .order("created_at", { ascending: false });

    if (error) throw new Error(`getCommentsByPrayerId: ${error.message}`);
    return (data || []).map(mapComment);
  },
} as IStorage;

// ---------------------------------------------------------------------------
// Private enrichment helper (adds commentCount + hasPrayed)
// ---------------------------------------------------------------------------

async function enrichPrayer(prayer: Prayer, sessionId?: string, userId?: string): Promise<PrayerWithMeta> {
  const { count } = await supabase
    .from("comments")
    .select("*", { count: "exact", head: true })
    .eq("prayer_id", prayer.id);

  const hasPrayed = await storage.hasPrayed(prayer.id, userId, sessionId);
  return { ...prayer, commentCount: count ?? 0, hasPrayed };
}
