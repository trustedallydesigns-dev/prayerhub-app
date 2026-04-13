import type { Express } from "express";
import type { Server } from "http";
import { storage } from "./storage";
import { randomUUID } from "crypto";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { sendPinnedNotification } from "./email";

/**
 * Wraps updatePinnedPrayer() and fires the email notification
 * if a new prayer just claimed the daily pin for the first time.
 */
async function refreshPinAndNotify() {
  const newlyPinned = storage.updatePinnedPrayer();
  if (!newlyPinned) return;

  // Only registered users with an email get notified
  if (!newlyPinned.userId) return;
  const poster = storage.getUserById(newlyPinned.userId);
  if (!poster || !poster.email) return;

  // Pull today's pray count for this prayer from daily stats
  const stats = storage.getDailyStats();
  const prayCount = stats.pinnedPrayerId === newlyPinned.id ? stats.pinnedTodayCount : newlyPinned.prayCount;

  await sendPinnedNotification(newlyPinned, poster.email, prayCount);
}

export function registerRoutes(httpServer: Server, app: Express) {
  // Initialize pinned prayer on startup (fire-and-forget — no notification on cold start)
  storage.updatePinnedPrayer();

  // Schedule pinned prayer refresh: every minute check if we've crossed midnight EST
  // Also recalculate every time a pray action is toggled (live competition)
  let lastResetDay = -1;

  function checkMidnightReset() {
    const now = new Date();
    // Get current day in EST/EDT
    const estOffset = isDaylightSaving(now) ? 4 : 5;
    const estNow = new Date(now.getTime() - estOffset * 3600000);
    const estDay = estNow.getUTCDate();
    if (lastResetDay === -1) { lastResetDay = estDay; return; }
    if (estDay !== lastResetDay) {
      // Crossed midnight — full reset + notify new winner
      lastResetDay = estDay;
      refreshPinAndNotify();
    }
  }

  function isDaylightSaving(date: Date): boolean {
    // US DST: 2nd Sunday March -> 1st Sunday November
    const year = date.getUTCFullYear();
    // 2nd Sunday in March
    const march = new Date(Date.UTC(year, 2, 1));
    march.setUTCDate(8 + (7 - march.getUTCDay()) % 7 + 1);
    // 1st Sunday in November
    const nov = new Date(Date.UTC(year, 10, 1));
    nov.setUTCDate(1 + (7 - nov.getUTCDay()) % 7);
    // DST starts 2am local = 7am UTC, ends 2am local = 6am UTC
    const dstStart = new Date(march.getTime() + 7 * 3600000);
    const dstEnd = new Date(nov.getTime() + 6 * 3600000);
    return date >= dstStart && date < dstEnd;
  }

  // Check every minute for midnight crossover
  setInterval(checkMidnightReset, 60 * 1000);
  // Also recalculate pinned every 5 minutes during the day (live standings + notify on new leader)
  setInterval(() => refreshPinAndNotify(), 5 * 60 * 1000);

  // --- AUTH ---

  app.post("/api/auth/signup", async (req, res) => {
    try {
      const schema = z.object({
        username: z.string().min(3).max(30),
        displayName: z.string().min(1).max(60),
        email: z.string().email(),
        password: z.string().min(6),
      });
      const data = schema.parse(req.body);

      if (storage.getUserByEmail(data.email)) {
        return res.status(409).json({ error: "Email already in use" });
      }
      if (storage.getUserByUsername(data.username)) {
        return res.status(409).json({ error: "Username already taken" });
      }

      const passwordHash = await bcrypt.hash(data.password, 10);
      const id = randomUUID();
      const user = storage.createUser({
        id,
        username: data.username,
        displayName: data.displayName,
        email: data.email,
        passwordHash,
        isAnonymous: false,
      });

      const { passwordHash: _, ...safeUser } = user;
      res.json({ user: safeUser });
    } catch (e: any) {
      res.status(400).json({ error: e.message });
    }
  });

  app.post("/api/auth/login", async (req, res) => {
    try {
      const schema = z.object({
        email: z.string().email(),
        password: z.string(),
      });
      const data = schema.parse(req.body);

      const user = storage.getUserByEmail(data.email);
      if (!user || !user.passwordHash) {
        return res.status(401).json({ error: "Invalid email or password" });
      }

      const valid = await bcrypt.compare(data.password, user.passwordHash);
      if (!valid) {
        return res.status(401).json({ error: "Invalid email or password" });
      }

      const { passwordHash: _, ...safeUser } = user;
      res.json({ user: safeUser });
    } catch (e: any) {
      res.status(400).json({ error: e.message });
    }
  });

  // --- PRAYERS ---

  app.get("/api/prayers", (req, res) => {
    try {
      const limit = Math.min(parseInt(req.query.limit as string) || 20, 50);
      const offset = parseInt(req.query.offset as string) || 0;
      const sessionId = req.query.sessionId as string | undefined;
      const userId = req.query.userId as string | undefined;

      const pinned = storage.getPinnedPrayer(sessionId, userId);
      const feed = storage.getPrayers(limit, offset, sessionId, userId);

      res.json({ pinned: pinned ?? null, feed });
    } catch (e: any) {
      res.status(500).json({ error: e.message });
    }
  });

  app.post("/api/prayers", (req, res) => {
    try {
      const schema = z.object({
        userId: z.string().optional(),
        displayName: z.string().min(1).max(60),
        recipientFirstName: z.string().min(1).max(60),
        recipientCity: z.string().max(80).optional(),
        recipientState: z.string().max(80).optional(),
        prayerText: z.string().min(10).max(1000),
      });
      const data = schema.parse(req.body);
      const prayer = storage.createPrayer(data);
      // Fire-and-forget: update pin + notify if a new leader emerges
      refreshPinAndNotify();
      res.status(201).json(prayer);
    } catch (e: any) {
      res.status(400).json({ error: e.message });
    }
  });

  app.get("/api/prayers/:id", (req, res) => {
    const sessionId = req.query.sessionId as string | undefined;
    const userId = req.query.userId as string | undefined;
    const prayer = storage.getPrayerById(req.params.id, sessionId, userId);
    if (!prayer) return res.status(404).json({ error: "Not found" });
    res.json(prayer);
  });

  // --- PRAY ACTION ---

  app.post("/api/prayers/:id/pray", (req, res) => {
    try {
      const schema = z.object({
        userId: z.string().optional(),
        sessionId: z.string().optional(),
      });
      const data = schema.parse(req.body);
      const result = storage.togglePray(req.params.id, data.userId, data.sessionId);
      // Update pin standings + notify if a new leader just emerged
      refreshPinAndNotify();
      res.json(result);
    } catch (e: any) {
      res.status(400).json({ error: e.message });
    }
  });

  // --- COMMENTS ---

  app.get("/api/prayers/:id/comments", (req, res) => {
    const comments = storage.getCommentsByPrayerId(req.params.id);
    res.json(comments);
  });

  app.post("/api/prayers/:id/comments", (req, res) => {
    try {
      const schema = z.object({
        userId: z.string().optional(),
        displayName: z.string().min(1).max(60),
        commentText: z.string().min(1).max(500),
      });
      const data = schema.parse(req.body);
      const comment = storage.createComment({
        prayerId: req.params.id,
        ...data,
      });
      res.status(201).json(comment);
    } catch (e: any) {
      res.status(400).json({ error: e.message });
    }
  });

  // --- DAILY STATS ---

  app.get("/api/daily-stats", (_req, res) => {
    try {
      const stats = storage.getDailyStats();
      res.json(stats);
    } catch (e: any) {
      res.status(500).json({ error: e.message });
    }
  });
}
