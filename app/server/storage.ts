import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { eq, desc, sql, and, gte } from "drizzle-orm";
import { users, prayers, prayActions, comments } from "@shared/schema";
import type { User, Prayer, Comment, PrayerWithMeta } from "@shared/schema";
import { randomUUID } from "crypto";

// ---------------------------------------------------------------------------
// Database connection — Supabase PostgreSQL via connection pooler
// ---------------------------------------------------------------------------

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.NODE_ENV === "production" ? { rejectUnauthorized: false } : false,
  max: 10,
});

export const db = drizzle(pool);

// ---------------------------------------------------------------------------
// DST-aware EST/EDT midnight helpers
// ---------------------------------------------------------------------------

function isDaylightSaving(date: Date): boolean {
  const year = date.getUTCFullYear();
  // 2nd Sunday in March
  const march = new Date(Date.UTC(year, 2, 8)); // at least the 8th
  march.setUTCDate(8 + (7 - march.getUTCDay()) % 7);
  // 1st Sunday in November
  const nov = new Date(Date.UTC(year, 10, 1));
  nov.setUTCDate(1 + (7 - nov.getUTCDay()) % 7);
  const dstStart = new Date(march.getTime() + 7 * 3600000); // 2am EST = 7am UTC
  const dstEnd = new Date(nov.getTime() + 6 * 3600000);     // 2am EDT = 6am UTC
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
// Storage implementation
// ---------------------------------------------------------------------------

export const storage: IStorage = {

  async createUser({ id, username, displayName, email, passwordHash, isAnonymous }) {
    const [user] = await db.insert(users).values({
      id,
      username: username ?? null,
      displayName: displayName ?? null,
      email: email ?? null,
      passwordHash: passwordHash ?? null,
      isAnonymous,
    }).returning();
    return user;
  },

  async getUserById(id) {
    return (await db.select().from(users).where(eq(users.id, id)))[0];
  },

  async getUserByEmail(email) {
    return (await db.select().from(users).where(eq(users.email, email)))[0];
  },

  async getUserByUsername(username) {
    return (await db.select().from(users).where(eq(users.username, username)))[0];
  },

  async createPrayer({ userId, displayName, recipientFirstName, recipientCity, recipientState, prayerText }) {
    const [prayer] = await db.insert(prayers).values({
      id: randomUUID(),
      userId: userId ?? null,
      displayName,
      recipientFirstName,
      recipientCity: recipientCity ?? null,
      recipientState: recipientState ?? null,
      prayerText,
      prayCount: 0,
      isPinnedToday: false,
    }).returning();
    return prayer;
  },

  async getPrayers(limit, offset, sessionId, userId) {
    const rows = await db.select().from(prayers)
      .where(eq(prayers.isPinnedToday, false))
      .orderBy(desc(prayers.createdAt))
      .limit(limit)
      .offset(offset);
    return Promise.all(rows.map(p => this._enrichPrayer(p, sessionId, userId)));
  },

  async getPinnedPrayer(sessionId, userId) {
    const [pinned] = await db.select().from(prayers)
      .where(eq(prayers.isPinnedToday, true))
      .orderBy(desc(prayers.prayCount))
      .limit(1);
    if (!pinned) return undefined;
    return this._enrichPrayer(pinned, sessionId, userId);
  },

  async getPrayerById(id, sessionId, userId) {
    const [prayer] = await db.select().from(prayers).where(eq(prayers.id, id));
    if (!prayer) return undefined;
    return this._enrichPrayer(prayer, sessionId, userId);
  },

  async _enrichPrayer(prayer: Prayer, sessionId?: string, userId?: string): Promise<PrayerWithMeta> {
    const [{ count }] = await db.select({ count: sql<number>`count(*)::int` })
      .from(comments).where(eq(comments.prayerId, prayer.id));
    const hasPrayed = await this.hasPrayed(prayer.id, userId, sessionId);
    return { ...prayer, commentCount: count ?? 0, hasPrayed };
  },

  async updatePinnedPrayer(): Promise<Prayer | null> {
    const midnightTs = getMidnightESTTimestamp();
    const midnightDate = new Date(midnightTs);

    // Who is currently pinned?
    const [previouslyPinned] = await db.select().from(prayers)
      .where(eq(prayers.isPinnedToday, true)).limit(1);

    // Reset all pinned flags
    await db.update(prayers).set({ isPinnedToday: false });

    // Find today's leader by pray_actions since midnight EST
    const [topPrayer] = await db.select({
      prayerId: prayActions.prayerId,
      count: sql<number>`count(*)::int as count`,
    })
      .from(prayActions)
      .where(gte(prayActions.createdAt, midnightDate))
      .groupBy(prayActions.prayerId)
      .orderBy(sql`count desc`)
      .limit(1);

    let newPinnedId: string | null = null;

    if (topPrayer) {
      await db.update(prayers).set({ isPinnedToday: true }).where(eq(prayers.id, topPrayer.prayerId));
      newPinnedId = topPrayer.prayerId;
    } else {
      // No pray actions today — pin the most recent prayer
      const [recent] = await db.select().from(prayers).orderBy(desc(prayers.createdAt)).limit(1);
      if (recent) {
        await db.update(prayers).set({ isPinnedToday: true }).where(eq(prayers.id, recent.id));
        newPinnedId = recent.id;
      }
    }

    if (!newPinnedId) return null;

    // Only notify if this is a NEW leader
    if (previouslyPinned?.id === newPinnedId) return null;

    const [newPinned] = await db.select().from(prayers).where(eq(prayers.id, newPinnedId));
    if (!newPinned) return null;

    // Check if already notified today
    if (newPinned.notifiedPinnedAt && new Date(newPinned.notifiedPinnedAt).getTime() >= midnightTs) {
      return null;
    }

    // Stamp notified time
    await db.update(prayers)
      .set({ notifiedPinnedAt: new Date() })
      .where(eq(prayers.id, newPinnedId));

    return newPinned;
  },

  async getDailyStats() {
    const midnightTs = getMidnightESTTimestamp();
    const midnightDate = new Date(midnightTs);

    const [{ count: todayTotal }] = await db.select({ count: sql<number>`count(*)::int` })
      .from(prayActions)
      .where(gte(prayActions.createdAt, midnightDate));

    const [pinned] = await db.select().from(prayers)
      .where(eq(prayers.isPinnedToday, true)).limit(1);

    let pinnedTodayCount = 0;
    if (pinned) {
      const [{ count }] = await db.select({ count: sql<number>`count(*)::int` })
        .from(prayActions)
        .where(and(
          eq(prayActions.prayerId, pinned.id),
          gte(prayActions.createdAt, midnightDate),
        ));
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
      if (userId) {
        await db.delete(prayActions).where(and(eq(prayActions.prayerId, prayerId), eq(prayActions.userId, userId)));
      } else if (sessionId) {
        await db.delete(prayActions).where(and(eq(prayActions.prayerId, prayerId), eq(prayActions.sessionId, sessionId)));
      }
      await db.update(prayers).set({ prayCount: sql`pray_count - 1` }).where(eq(prayers.id, prayerId));
    } else {
      await db.insert(prayActions).values({
        id: randomUUID(),
        prayerId,
        userId: userId ?? null,
        sessionId: sessionId ?? null,
      });
      await db.update(prayers).set({ prayCount: sql`pray_count + 1` }).where(eq(prayers.id, prayerId));
    }

    const [updated] = await db.select().from(prayers).where(eq(prayers.id, prayerId));
    return { prayed: !existing, prayCount: updated?.prayCount ?? 0 };
  },

  async hasPrayed(prayerId, userId, sessionId) {
    if (userId) {
      const [row] = await db.select().from(prayActions)
        .where(and(eq(prayActions.prayerId, prayerId), eq(prayActions.userId, userId)));
      return !!row;
    }
    if (sessionId) {
      const [row] = await db.select().from(prayActions)
        .where(and(eq(prayActions.prayerId, prayerId), eq(prayActions.sessionId, sessionId)));
      return !!row;
    }
    return false;
  },

  async createComment({ prayerId, userId, displayName, commentText }) {
    const [comment] = await db.insert(comments).values({
      id: randomUUID(),
      prayerId,
      userId: userId ?? null,
      displayName,
      commentText,
    }).returning();
    return comment;
  },

  async getCommentsByPrayerId(prayerId) {
    return db.select().from(comments)
      .where(eq(comments.prayerId, prayerId))
      .orderBy(desc(comments.createdAt));
  },
} as IStorage;
