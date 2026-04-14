import type { Express } from "express";
import type { Server } from "http";
import { storage } from "./storage";
import { randomUUID } from "crypto";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { sendPinnedNotification } from "./email";

// ---------------------------------------------------------------------------
// Pin + notify helper
// ---------------------------------------------------------------------------

async function refreshPinAndNotify() {
  try {
    const newlyPinned = await storage.updatePinnedPrayer();
    if (!newlyPinned) return;
    if (!newlyPinned.userId) return;

    const poster = await storage.getUserById(newlyPinned.userId);
    if (!poster?.email) return;

    const stats = await storage.getDailyStats();
    const prayCount = stats.pinnedPrayerId === newlyPinned.id ? stats.pinnedTodayCount : newlyPinned.prayCount;
    await sendPinnedNotification(newlyPinned, poster.email, prayCount);
  } catch (err) {
    console.error("[PrayerHub] refreshPinAndNotify error:", err);
  }
}

// ---------------------------------------------------------------------------
// DST helper (duplicate here so routes is self-contained for the scheduler)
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

// ---------------------------------------------------------------------------
// Routes
// ---------------------------------------------------------------------------

export function registerRoutes(httpServer: Server, app: Express) {
  // Cold-start: set initial pinned prayer (no notification)
  storage.updatePinnedPrayer().catch(console.error);

  // Scheduler: check every minute for midnight EST crossover
  let lastResetDay = -1;
  function checkMidnightReset() {
    const now = new Date();
    const estOffset = isDaylightSaving(now) ? 4 : 5;
    const estNow = new Date(now.getTime() - estOffset * 3600000);
    const estDay = estNow.getUTCDate();
    if (lastResetDay === -1) { lastResetDay = estDay; return; }
    if (estDay !== lastResetDay) {
      lastResetDay = estDay;
      refreshPinAndNotify();
    }
  }
  setInterval(checkMidnightReset, 60 * 1000);
  // Recalculate standings every 5 minutes
  setInterval(refreshPinAndNotify, 5 * 60 * 1000);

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

      if (await storage.getUserByEmail(data.email)) {
        return res.status(409).json({ error: "Email already in use" });
      }
      if (await storage.getUserByUsername(data.username)) {
        return res.status(409).json({ error: "Username already taken" });
      }

      const passwordHash = await bcrypt.hash(data.password, 10);
      const user = await storage.createUser({
        id: randomUUID(),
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

      const user = await storage.getUserByEmail(data.email);
      if (!user?.passwordHash) {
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

  app.get("/api/prayers", async (req, res) => {
    try {
      const limit = Math.min(parseInt(req.query.limit as string) || 20, 50);
      const offset = parseInt(req.query.offset as string) || 0;
      const sessionId = req.query.sessionId as string | undefined;
      const userId = req.query.userId as string | undefined;

      const [pinned, feed] = await Promise.all([
        storage.getPinnedPrayer(sessionId, userId),
        storage.getPrayers(limit, offset, sessionId, userId),
      ]);

      res.json({ pinned: pinned ?? null, feed });
    } catch (e: any) {
      res.status(500).json({ error: e.message });
    }
  });

  app.post("/api/prayers", async (req, res) => {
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
      const prayer = await storage.createPrayer(data);
      refreshPinAndNotify();
      res.status(201).json(prayer);
    } catch (e: any) {
      res.status(400).json({ error: e.message });
    }
  });

  app.get("/api/prayers/:id", async (req, res) => {
    try {
      const sessionId = req.query.sessionId as string | undefined;
      const userId = req.query.userId as string | undefined;
      const prayer = await storage.getPrayerById(req.params.id, sessionId, userId);
      if (!prayer) return res.status(404).json({ error: "Not found" });
      res.json(prayer);
    } catch (e: any) {
      res.status(500).json({ error: e.message });
    }
  });

  // --- PRAY ACTION ---

  app.post("/api/prayers/:id/pray", async (req, res) => {
    try {
      const schema = z.object({
        userId: z.string().optional(),
        sessionId: z.string().optional(),
      });
      const data = schema.parse(req.body);
      const result = await storage.togglePray(req.params.id, data.userId, data.sessionId);
      refreshPinAndNotify();
      res.json(result);
    } catch (e: any) {
      res.status(400).json({ error: e.message });
    }
  });

  // --- COMMENTS ---

  app.get("/api/prayers/:id/comments", async (req, res) => {
    try {
      const comments = await storage.getCommentsByPrayerId(req.params.id);
      res.json(comments);
    } catch (e: any) {
      res.status(500).json({ error: e.message });
    }
  });

  app.post("/api/prayers/:id/comments", async (req, res) => {
    try {
      const schema = z.object({
        userId: z.string().optional(),
        displayName: z.string().min(1).max(60),
        commentText: z.string().min(1).max(500),
      });
      const data = schema.parse(req.body);
      const comment = await storage.createComment({ prayerId: req.params.id, ...data });
      res.status(201).json(comment);
    } catch (e: any) {
      res.status(400).json({ error: e.message });
    }
  });

  // --- DAILY STATS ---

  app.get("/api/daily-stats", async (_req, res) => {
    try {
      const stats = await storage.getDailyStats();
      res.json(stats);
    } catch (e: any) {
      res.status(500).json({ error: e.message });
    }
  });
}
