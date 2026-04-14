/**
 * PrayerHub — direct Supabase client data layer
 * Replaces Express API calls. All reads/writes go straight to Supabase.
 */

import { createClient } from "@supabase/supabase-js";

// These are public anon keys — safe to expose in client-side code.
// Vite bakes VITE_ env vars into the bundle at build time.
// Hardcoded fallback in case env vars aren't passed at build.
const supabaseUrl =
  (import.meta.env.VITE_SUPABASE_URL as string) ||
  "https://baaerzqcokytvmiustxc.supabase.co";
const supabaseKey =
  (import.meta.env.VITE_SUPABASE_ANON_KEY as string) ||
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImJhYWVyenFjb2t5dHZtaXVzdHhjIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzYxNDYxNDgsImV4cCI6MjA5MTcyMjE0OH0.9ehN8lGNO77NiE6j6uQ4RJI7lrHBwuHxcAUpNwv_xPk";

export const supabase = createClient(supabaseUrl, supabaseKey);

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface Prayer {
  id: string;
  userId: string | null;
  displayName: string;
  recipientFirstName: string;
  recipientCity: string | null;
  recipientState: string | null;
  prayerText: string;
  prayCount: number;
  isPinnedToday: boolean;
  notifiedPinnedAt: string | null;
  createdAt: string;
}

export interface PrayerWithMeta extends Prayer {
  commentCount: number;
  hasPrayed: boolean;
}

export interface Comment {
  id: string;
  prayerId: string;
  userId: string | null;
  displayName: string;
  commentText: string;
  createdAt: string;
}

export interface User {
  id: string;
  username: string | null;
  displayName: string | null;
  email: string | null;
  passwordHash: string | null;
  isAnonymous: boolean;
  createdAt: string;
}

export interface DailyStats {
  nextResetAt: number;
  todayTotalPrays: number;
  pinnedTodayCount: number;
  pinnedPrayerId: string | null;
}

// ---------------------------------------------------------------------------
// DST-aware midnight helpers (client-side)
// ---------------------------------------------------------------------------

function isDaylightSaving(date: Date): boolean {
  const year = date.getFullYear();
  const march = new Date(year, 2, 8);
  while (march.getDay() !== 0) march.setDate(march.getDate() + 1);
  const nov = new Date(year, 10, 1);
  while (nov.getDay() !== 0) nov.setDate(nov.getDate() + 1);
  return date >= march && date < nov;
}

function getMidnightEST(): Date {
  const now = new Date();
  const offsetHours = isDaylightSaving(now) ? 4 : 5;
  const estNow = new Date(now.getTime() - offsetHours * 3600000);
  const midnight = new Date(estNow);
  midnight.setUTCHours(0, 0, 0, 0);
  return new Date(midnight.getTime() + offsetHours * 3600000);
}

function getNextMidnightEST(): Date {
  return new Date(getMidnightEST().getTime() + 24 * 3600000);
}

// ---------------------------------------------------------------------------
// Helpers — map Supabase snake_case to camelCase
// ---------------------------------------------------------------------------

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
    notifiedPinnedAt: row.notified_pinned_at,
    createdAt: row.created_at,
  };
}

function mapComment(row: any): Comment {
  return {
    id: row.id,
    prayerId: row.prayer_id,
    userId: row.user_id,
    displayName: row.display_name,
    commentText: row.comment_text,
    createdAt: row.created_at,
  };
}

function mapUser(row: any): User {
  return {
    id: row.id,
    username: row.username,
    displayName: row.display_name,
    email: row.email,
    passwordHash: row.password_hash,
    isAnonymous: row.is_anonymous,
    createdAt: row.created_at,
  };
}

async function enrichPrayer(prayer: Prayer, userId?: string | null, sessionId?: string): Promise<PrayerWithMeta> {
  const [{ count }, hasPrayed] = await Promise.all([
    supabase.from("comments").select("*", { count: "exact", head: true }).eq("prayer_id", prayer.id),
    checkHasPrayed(prayer.id, userId, sessionId),
  ]);
  return { ...prayer, commentCount: count ?? 0, hasPrayed };
}

async function checkHasPrayed(prayerId: string, userId?: string | null, sessionId?: string): Promise<boolean> {
  if (userId) {
    const { data } = await supabase.from("pray_actions").select("id").eq("prayer_id", prayerId).eq("user_id", userId).limit(1);
    return (data?.length ?? 0) > 0;
  }
  if (sessionId) {
    const { data } = await supabase.from("pray_actions").select("id").eq("prayer_id", prayerId).eq("session_id", sessionId).limit(1);
    return (data?.length ?? 0) > 0;
  }
  return false;
}

// ---------------------------------------------------------------------------
// Auth
// ---------------------------------------------------------------------------

export async function signUp(data: { username: string; displayName: string; email: string; password: string }): Promise<User> {
  // Check for duplicates
  const [emailCheck, usernameCheck] = await Promise.all([
    supabase.from("users").select("id").eq("email", data.email).limit(1),
    supabase.from("users").select("id").eq("username", data.username).limit(1),
  ]);
  if (emailCheck.data?.length) throw new Error("Email already in use");
  if (usernameCheck.data?.length) throw new Error("Username already taken");

  // Hash password client-side using Web Crypto (SHA-256 + salt simulation)
  // NOTE: For production, use proper bcrypt on a server. This is a demo-grade hash.
  const encoder = new TextEncoder();
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const saltHex = Array.from(salt).map(b => b.toString(16).padStart(2, "0")).join("");
  const keyMaterial = await crypto.subtle.importKey("raw", encoder.encode(data.password), "PBKDF2", false, ["deriveBits"]);
  const derived = await crypto.subtle.deriveBits({ name: "PBKDF2", salt, iterations: 100000, hash: "SHA-256" }, keyMaterial, 256);
  const hashHex = Array.from(new Uint8Array(derived)).map(b => b.toString(16).padStart(2, "0")).join("");
  const passwordHash = `pbkdf2:${saltHex}:${hashHex}`;

  const newUser = {
    id: crypto.randomUUID(),
    username: data.username,
    display_name: data.displayName,
    email: data.email,
    password_hash: passwordHash,
    is_anonymous: false,
  };

  const { data: inserted, error } = await supabase.from("users").insert(newUser).select().single();
  if (error) throw new Error(error.message);
  return mapUser(inserted);
}

export async function login(email: string, password: string): Promise<User> {
  const { data: row, error } = await supabase.from("users").select("*").eq("email", email).maybeSingle();
  if (error || !row) throw new Error("Invalid email or password");

  const hash = row.password_hash as string;
  if (!hash) throw new Error("Invalid email or password");

  // Verify PBKDF2 hash
  const [, saltHex, storedHash] = hash.split(":");
  if (!saltHex || !storedHash) throw new Error("Invalid email or password");

  const salt = new Uint8Array(saltHex.match(/.{2}/g)!.map((b: string) => parseInt(b, 16)));
  const encoder = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey("raw", encoder.encode(password), "PBKDF2", false, ["deriveBits"]);
  const derived = await crypto.subtle.deriveBits({ name: "PBKDF2", salt, iterations: 100000, hash: "SHA-256" }, keyMaterial, 256);
  const hashHex = Array.from(new Uint8Array(derived)).map(b => b.toString(16).padStart(2, "0")).join("");

  if (hashHex !== storedHash) throw new Error("Invalid email or password");
  return mapUser(row);
}

// ---------------------------------------------------------------------------
// Prayers
// ---------------------------------------------------------------------------

export async function getFeed(userId?: string | null, sessionId?: string): Promise<{ pinned: PrayerWithMeta | null; feed: PrayerWithMeta[] }> {
  const [pinnedRes, feedRes] = await Promise.all([
    supabase.from("prayers").select("*").eq("is_pinned_today", true).order("pray_count", { ascending: false }).limit(1),
    supabase.from("prayers").select("*").eq("is_pinned_today", false).order("created_at", { ascending: false }).limit(20),
  ]);

  const pinnedRow = pinnedRes.data?.[0];
  const feedRows = feedRes.data ?? [];

  const [pinned, feed] = await Promise.all([
    pinnedRow ? enrichPrayer(mapPrayer(pinnedRow), userId, sessionId) : Promise.resolve(null),
    Promise.all(feedRows.map(r => enrichPrayer(mapPrayer(r), userId, sessionId))),
  ]);

  return { pinned, feed };
}

export async function getPrayerById(id: string, userId?: string | null, sessionId?: string): Promise<PrayerWithMeta | null> {
  const { data, error } = await supabase.from("prayers").select("*").eq("id", id).maybeSingle();
  if (error || !data) return null;
  return enrichPrayer(mapPrayer(data), userId, sessionId);
}

export async function createPrayer(data: {
  userId?: string | null;
  displayName: string;
  recipientFirstName: string;
  recipientCity?: string;
  recipientState?: string;
  prayerText: string;
}): Promise<Prayer> {
  const { data: inserted, error } = await supabase.from("prayers").insert({
    id: crypto.randomUUID(),
    user_id: data.userId ?? null,
    display_name: data.displayName,
    recipient_first_name: data.recipientFirstName,
    recipient_city: data.recipientCity ?? null,
    recipient_state: data.recipientState ?? null,
    prayer_text: data.prayerText,
    pray_count: 0,
    is_pinned_today: false,
  }).select().single();

  if (error) throw new Error(error.message);

  // Refresh pinned prayer after new post
  updatePinnedPrayer().catch(() => {});

  return mapPrayer(inserted);
}

// ---------------------------------------------------------------------------
// Pray actions
// ---------------------------------------------------------------------------

export async function togglePray(prayerId: string, userId?: string | null, sessionId?: string): Promise<{ prayed: boolean; prayCount: number }> {
  const hasPrayed = await checkHasPrayed(prayerId, userId, sessionId);

  if (hasPrayed) {
    if (userId) {
      await supabase.from("pray_actions").delete().eq("prayer_id", prayerId).eq("user_id", userId);
    } else if (sessionId) {
      await supabase.from("pray_actions").delete().eq("prayer_id", prayerId).eq("session_id", sessionId);
    }
    const { data } = await supabase.from("prayers").select("pray_count").eq("id", prayerId).single();
    const newCount = Math.max(0, (data?.pray_count ?? 1) - 1);
    await supabase.from("prayers").update({ pray_count: newCount }).eq("id", prayerId);
    return { prayed: false, prayCount: newCount };
  } else {
    await supabase.from("pray_actions").insert({
      id: crypto.randomUUID(),
      prayer_id: prayerId,
      user_id: userId ?? null,
      session_id: sessionId ?? null,
    });
    const { data } = await supabase.from("prayers").select("pray_count").eq("id", prayerId).single();
    const newCount = (data?.pray_count ?? 0) + 1;
    await supabase.from("prayers").update({ pray_count: newCount }).eq("id", prayerId);

    // Refresh pinned prayer standings
    updatePinnedPrayer().catch(() => {});

    return { prayed: true, prayCount: newCount };
  }
}

// ---------------------------------------------------------------------------
// Comments
// ---------------------------------------------------------------------------

export async function getComments(prayerId: string): Promise<Comment[]> {
  const { data, error } = await supabase.from("comments").select("*").eq("prayer_id", prayerId).order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []).map(mapComment);
}

export async function createComment(data: { prayerId: string; userId?: string | null; displayName: string; commentText: string }): Promise<Comment> {
  const { data: inserted, error } = await supabase.from("comments").insert({
    id: crypto.randomUUID(),
    prayer_id: data.prayerId,
    user_id: data.userId ?? null,
    display_name: data.displayName,
    comment_text: data.commentText,
  }).select().single();
  if (error) throw new Error(error.message);
  return mapComment(inserted);
}

// ---------------------------------------------------------------------------
// Daily stats
// ---------------------------------------------------------------------------

export async function getDailyStats(): Promise<DailyStats> {
  const midnightISO = getMidnightEST().toISOString();

  const [{ count: todayTotal }, pinnedRes] = await Promise.all([
    supabase.from("pray_actions").select("*", { count: "exact", head: true }).gte("created_at", midnightISO),
    supabase.from("prayers").select("id").eq("is_pinned_today", true).limit(1),
  ]);

  const pinnedId = pinnedRes.data?.[0]?.id ?? null;
  let pinnedTodayCount = 0;

  if (pinnedId) {
    const { count } = await supabase.from("pray_actions").select("*", { count: "exact", head: true }).eq("prayer_id", pinnedId).gte("created_at", midnightISO);
    pinnedTodayCount = count ?? 0;
  }

  return {
    nextResetAt: getNextMidnightEST().getTime(),
    todayTotalPrays: todayTotal ?? 0,
    pinnedTodayCount,
    pinnedPrayerId: pinnedId,
  };
}

// ---------------------------------------------------------------------------
// Pinned prayer rotation (runs client-side on new pray/post)
// ---------------------------------------------------------------------------

async function updatePinnedPrayer(): Promise<void> {
  const midnightISO = getMidnightEST().toISOString();

  // Get all pray_actions since midnight
  const { data: actions } = await supabase.from("pray_actions").select("prayer_id").gte("created_at", midnightISO);

  // Reset all pinned
  await supabase.from("prayers").update({ is_pinned_today: false }).eq("is_pinned_today", true);

  let newPinnedId: string | null = null;

  if (actions && actions.length > 0) {
    const counts: Record<string, number> = {};
    for (const a of actions) counts[a.prayer_id] = (counts[a.prayer_id] || 0) + 1;
    let max = 0;
    for (const [id, cnt] of Object.entries(counts)) {
      if (cnt > max) { max = cnt; newPinnedId = id; }
    }
  }

  if (!newPinnedId) {
    const { data } = await supabase.from("prayers").select("id").order("created_at", { ascending: false }).limit(1);
    newPinnedId = data?.[0]?.id ?? null;
  }

  if (newPinnedId) {
    await supabase.from("prayers").update({ is_pinned_today: true }).eq("id", newPinnedId);
  }
}
