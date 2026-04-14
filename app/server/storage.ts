import { drizzle } from "drizzle-orm/better-sqlite3";
import Database from "better-sqlite3";
import { eq, desc, sql, and } from "drizzle-orm";
import { users, prayers, prayActions, comments } from "@shared/schema";
import type { User, Prayer, PrayAction, Comment, PrayerWithMeta } from "@shared/schema";
import { randomUUID } from "crypto";

// DB_PATH env var lets Railway volume mount persist the database.
// Defaults to local file for development.
const DB_PATH = process.env.DB_PATH || "prayerhub.db";
const sqlite = new Database(DB_PATH);
export const db = drizzle(sqlite);

// Create tables
sqlite.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    username TEXT UNIQUE,
    display_name TEXT,
    email TEXT UNIQUE,
    password_hash TEXT,
    is_anonymous INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS prayers (
    id TEXT PRIMARY KEY,
    user_id TEXT,
    display_name TEXT NOT NULL,
    recipient_first_name TEXT NOT NULL,
    recipient_city TEXT,
    recipient_state TEXT,
    prayer_text TEXT NOT NULL,
    pray_count INTEGER NOT NULL DEFAULT 0,
    is_pinned_today INTEGER NOT NULL DEFAULT 0,
    notified_pinned_at INTEGER,
    created_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS pray_actions (
    id TEXT PRIMARY KEY,
    prayer_id TEXT NOT NULL,
    user_id TEXT,
    session_id TEXT,
    created_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS comments (
    id TEXT PRIMARY KEY,
    prayer_id TEXT NOT NULL,
    user_id TEXT,
    display_name TEXT NOT NULL,
    comment_text TEXT NOT NULL,
    created_at INTEGER NOT NULL
  );
`);

// Migration: add notified_pinned_at column to existing databases
try {
  sqlite.exec(`ALTER TABLE prayers ADD COLUMN notified_pinned_at INTEGER`);
} catch {
  // Column already exists — no-op
}

export interface IStorage {
  // Users
  createUser(data: { id: string; username?: string; displayName?: string; email?: string; passwordHash?: string; isAnonymous: boolean }): User;
  getUserById(id: string): User | undefined;
  getUserByEmail(email: string): User | undefined;
  getUserByUsername(username: string): User | undefined;

  // Prayers
  createPrayer(data: { userId?: string; displayName: string; recipientFirstName: string; recipientCity?: string; recipientState?: string; prayerText: string }): Prayer;
  getPrayers(limit: number, offset: number, sessionId?: string, userId?: string): PrayerWithMeta[];
  getPinnedPrayer(sessionId?: string, userId?: string): PrayerWithMeta | undefined;
  getPrayerById(id: string, sessionId?: string, userId?: string): PrayerWithMeta | undefined;
  updatePinnedPrayer(): Prayer | null; // returns newly-pinned prayer if it changed and has not been notified yet

  // Daily stats
  getMidnightESTTimestamp(): number;
  getNextMidnightESTTimestamp(): number;
  getDailyStats(): { nextResetAt: number; todayTotalPrays: number; pinnedTodayCount: number; pinnedPrayerId: string | null };

  // Pray actions
  togglePray(prayerId: string, userId?: string, sessionId?: string): { prayed: boolean; prayCount: number };
  hasPrayed(prayerId: string, userId?: string, sessionId?: string): boolean;

  // Comments
  createComment(data: { prayerId: string; userId?: string; displayName: string; commentText: string }): Comment;
  getCommentsByPrayerId(prayerId: string): Comment[];
}

export const storage: IStorage = {
  createUser({ id, username, displayName, email, passwordHash, isAnonymous }) {
    const now = new Date();
    db.insert(users).values({ id, username: username ?? null, displayName: displayName ?? null, email: email ?? null, passwordHash: passwordHash ?? null, isAnonymous, createdAt: now }).run();
    return db.select().from(users).where(eq(users.id, id)).get()!;
  },

  getUserById(id) {
    return db.select().from(users).where(eq(users.id, id)).get();
  },

  getUserByEmail(email) {
    return db.select().from(users).where(eq(users.email, email)).get();
  },

  getUserByUsername(username) {
    return db.select().from(users).where(eq(users.username, username)).get();
  },

  createPrayer({ userId, displayName, recipientFirstName, recipientCity, recipientState, prayerText }) {
    const id = randomUUID();
    const now = new Date();
    db.insert(prayers).values({
      id,
      userId: userId ?? null,
      displayName,
      recipientFirstName,
      recipientCity: recipientCity ?? null,
      recipientState: recipientState ?? null,
      prayerText,
      prayCount: 0,
      isPinnedToday: false,
      createdAt: now,
    }).run();
    return db.select().from(prayers).where(eq(prayers.id, id)).get()!;
  },

  getPrayers(limit, offset, sessionId, userId) {
    // Get all non-pinned prayers ordered by most recent
    const rows = db.select().from(prayers)
      .where(eq(prayers.isPinnedToday, false))
      .orderBy(desc(prayers.createdAt))
      .limit(limit)
      .offset(offset)
      .all();

    return rows.map(p => this._enrichPrayer(p, sessionId, userId));
  },

  getPinnedPrayer(sessionId, userId) {
    const pinned = db.select().from(prayers)
      .where(eq(prayers.isPinnedToday, true))
      .orderBy(desc(prayers.prayCount))
      .get();
    if (!pinned) return undefined;
    return this._enrichPrayer(pinned, sessionId, userId);
  },

  getPrayerById(id, sessionId, userId) {
    const prayer = db.select().from(prayers).where(eq(prayers.id, id)).get();
    if (!prayer) return undefined;
    return this._enrichPrayer(prayer, sessionId, userId);
  },

  _enrichPrayer(prayer: Prayer, sessionId?: string, userId?: string): PrayerWithMeta {
    const commentCount = (db.select({ count: sql<number>`count(*)` }).from(comments).where(eq(comments.prayerId, prayer.id)).get()?.count ?? 0);
    const hasPrayed = this.hasPrayed(prayer.id, userId, sessionId);
    return { ...prayer, commentCount, hasPrayed };
  },

  // Returns milliseconds since midnight EST/EDT today (handles daylight saving)  
  getMidnightESTTimestamp(): number {
    const now = new Date();
    // EST is UTC-5, EDT is UTC-4. Determine which is active.
    // We approximate by checking Jan (EST) vs Jul (EDT) — or use offset trick:
    // getTimezoneOffset returns minutes behind UTC. For US Eastern: 300 (EST) or 240 (EDT)
    // Since we're always running UTC on server, we derive Eastern midnight directly.
    const nowUTC = now.getTime();
    // Try both offsets and pick the one whose local midnight is in the past
    for (const offsetHours of [4, 5]) { // EDT=4, EST=5
      const localNow = new Date(nowUTC - offsetHours * 3600000);
      const midnight = new Date(localNow);
      midnight.setUTCHours(0, 0, 0, 0);
      const midnightUTC = midnight.getTime() + offsetHours * 3600000;
      if (midnightUTC <= nowUTC) {
        return midnightUTC;
      }
    }
    // Fallback: EST midnight
    const localNow = new Date(nowUTC - 5 * 3600000);
    const midnight = new Date(localNow);
    midnight.setUTCHours(0, 0, 0, 0);
    return midnight.getTime() + 5 * 3600000;
  },

  // Returns the next midnight EST/EDT as a UTC timestamp
  getNextMidnightESTTimestamp(): number {
    return this.getMidnightESTTimestamp() + 24 * 3600000;
  },

  updatePinnedPrayer(): Prayer | null {
    // Capture who is currently pinned before we recalculate
    const previouslyPinned = db.select().from(prayers).where(eq(prayers.isPinnedToday, true)).get();

    // Reset all pinned flags
    db.update(prayers).set({ isPinnedToday: false }).run();

    const midnightTimestamp = this.getMidnightESTTimestamp();

    // Get prayer with most pray_actions since EST midnight today
    const topPrayer = db.select({
      prayerId: prayActions.prayerId,
      count: sql<number>`count(*) as count`,
    })
      .from(prayActions)
      .where(sql`(strftime('%s', created_at) * 1000) >= ${midnightTimestamp}`)
      .groupBy(prayActions.prayerId)
      .orderBy(sql`count desc`)
      .get();

    let newPinnedId: string | null = null;

    if (topPrayer) {
      db.update(prayers).set({ isPinnedToday: true }).where(eq(prayers.id, topPrayer.prayerId)).run();
      newPinnedId = topPrayer.prayerId;
    } else {
      // No pray actions today — pin the most recent prayer
      const recent = db.select().from(prayers).orderBy(desc(prayers.createdAt)).get();
      if (recent) {
        db.update(prayers).set({ isPinnedToday: true }).where(eq(prayers.id, recent.id)).run();
        newPinnedId = recent.id;
      }
    }

    if (!newPinnedId) return null;

    // Only return the prayer if it is NEWLY pinned (different from before) AND not yet notified today
    const wasAlreadyPinned = previouslyPinned?.id === newPinnedId;
    if (wasAlreadyPinned) return null;

    const newPinned = db.select().from(prayers).where(eq(prayers.id, newPinnedId)).get();
    if (!newPinned) return null;

    // Check if we already sent a notification for this prayer today
    if (newPinned.notifiedPinnedAt) {
      const notifiedTs = new Date(newPinned.notifiedPinnedAt).getTime();
      if (notifiedTs >= midnightTimestamp) {
        // Already notified today for this prayer
        return null;
      }
    }

    // Mark as notified so we don\'t fire again today
    db.update(prayers)
      .set({ notifiedPinnedAt: new Date() })
      .where(eq(prayers.id, newPinnedId))
      .run();

    return newPinned;
  },

  getDailyStats() {
    const midnightTimestamp = this.getMidnightESTTimestamp();
    const nextMidnight = this.getNextMidnightESTTimestamp();

    // Total prayers today
    const todayPrayCount = db.select({ count: sql<number>`count(*)` })
      .from(prayActions)
      .where(sql`(strftime('%s', created_at) * 1000) >= ${midnightTimestamp}`)
      .get()?.count ?? 0;

    // Pinned prayer's today-count specifically
    const pinned = db.select().from(prayers).where(eq(prayers.isPinnedToday, true)).get();
    let pinnedTodayCount = 0;
    if (pinned) {
      pinnedTodayCount = db.select({ count: sql<number>`count(*)` })
        .from(prayActions)
        .where(sql`prayer_id = ${pinned.id} AND (strftime('%s', created_at) * 1000) >= ${midnightTimestamp}`)
        .get()?.count ?? 0;
    }

    return {
      nextResetAt: nextMidnight, // UTC ms timestamp
      todayTotalPrays: todayPrayCount,
      pinnedTodayCount,
      pinnedPrayerId: pinned?.id ?? null,
    };
  },

  togglePray(prayerId, userId, sessionId) {
    const existing = this.hasPrayed(prayerId, userId, sessionId);

    if (existing) {
      // Remove pray
      if (userId) {
        db.delete(prayActions).where(and(eq(prayActions.prayerId, prayerId), eq(prayActions.userId, userId))).run();
      } else if (sessionId) {
        db.delete(prayActions).where(and(eq(prayActions.prayerId, prayerId), eq(prayActions.sessionId, sessionId))).run();
      }
      db.update(prayers).set({ prayCount: sql`pray_count - 1` }).where(eq(prayers.id, prayerId)).run();
    } else {
      // Add pray
      db.insert(prayActions).values({
        id: randomUUID(),
        prayerId,
        userId: userId ?? null,
        sessionId: sessionId ?? null,
        createdAt: new Date(),
      }).run();
      db.update(prayers).set({ prayCount: sql`pray_count + 1` }).where(eq(prayers.id, prayerId)).run();
    }

    const updated = db.select().from(prayers).where(eq(prayers.id, prayerId)).get();
    return { prayed: !existing, prayCount: updated?.prayCount ?? 0 };
  },

  hasPrayed(prayerId, userId, sessionId) {
    if (userId) {
      return !!db.select().from(prayActions)
        .where(and(eq(prayActions.prayerId, prayerId), eq(prayActions.userId, userId)))
        .get();
    }
    if (sessionId) {
      return !!db.select().from(prayActions)
        .where(and(eq(prayActions.prayerId, prayerId), eq(prayActions.sessionId, sessionId)))
        .get();
    }
    return false;
  },

  createComment({ prayerId, userId, displayName, commentText }) {
    const id = randomUUID();
    db.insert(comments).values({
      id,
      prayerId,
      userId: userId ?? null,
      displayName,
      commentText,
      createdAt: new Date(),
    }).run();
    return db.select().from(comments).where(eq(comments.id, id)).get()!;
  },

  getCommentsByPrayerId(prayerId) {
    return db.select().from(comments)
      .where(eq(comments.prayerId, prayerId))
      .orderBy(desc(comments.createdAt))
      .all();
  },
} as IStorage;
