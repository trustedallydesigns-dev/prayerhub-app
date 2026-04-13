import { sqliteTable, text, integer } from "drizzle-orm/sqlite-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

// Users table
export const users = sqliteTable("users", {
  id: text("id").primaryKey(),
  username: text("username").unique(),
  displayName: text("display_name"),
  email: text("email").unique(),
  passwordHash: text("password_hash"),
  isAnonymous: integer("is_anonymous", { mode: "boolean" }).notNull().default(false),
  createdAt: integer("created_at", { mode: "timestamp" }).notNull(),
});

// Prayers table
export const prayers = sqliteTable("prayers", {
  id: text("id").primaryKey(),
  userId: text("user_id"),
  displayName: text("display_name").notNull(), // poster name or "Anonymous"
  recipientFirstName: text("recipient_first_name").notNull(),
  recipientCity: text("recipient_city"),
  recipientState: text("recipient_state"),
  prayerText: text("prayer_text").notNull(),
  prayCount: integer("pray_count").notNull().default(0),
  isPinnedToday: integer("is_pinned_today", { mode: "boolean" }).notNull().default(false),
  notifiedPinnedAt: integer("notified_pinned_at", { mode: "timestamp" }),
  createdAt: integer("created_at", { mode: "timestamp" }).notNull(),
});

// Pray actions (who prayed for what)
export const prayActions = sqliteTable("pray_actions", {
  id: text("id").primaryKey(),
  prayerId: text("prayer_id").notNull(),
  userId: text("user_id"), // null for anonymous
  sessionId: text("session_id"), // for anonymous dedup
  createdAt: integer("created_at", { mode: "timestamp" }).notNull(),
});

// Comments
export const comments = sqliteTable("comments", {
  id: text("id").primaryKey(),
  prayerId: text("prayer_id").notNull(),
  userId: text("user_id"),
  displayName: text("display_name").notNull(),
  commentText: text("comment_text").notNull(),
  createdAt: integer("created_at", { mode: "timestamp" }).notNull(),
});

// Insert schemas
export const insertUserSchema = createInsertSchema(users).omit({ createdAt: true });
export const insertPrayerSchema = createInsertSchema(prayers).omit({ id: true, prayCount: true, isPinnedToday: true, createdAt: true });
export const insertPrayActionSchema = createInsertSchema(prayActions).omit({ id: true, createdAt: true });
export const insertCommentSchema = createInsertSchema(comments).omit({ id: true, createdAt: true });

// Insert types
export type InsertUser = z.infer<typeof insertUserSchema>;
export type InsertPrayer = z.infer<typeof insertPrayerSchema>;
export type InsertPrayAction = z.infer<typeof insertPrayActionSchema>;
export type InsertComment = z.infer<typeof insertCommentSchema>;

// Select types
export type User = typeof users.$inferSelect;
export type Prayer = typeof prayers.$inferSelect;
export type PrayAction = typeof prayActions.$inferSelect;
export type Comment = typeof comments.$inferSelect;

// Extended prayer type with comment count
export type PrayerWithMeta = Prayer & {
  commentCount: number;
  hasPrayed: boolean;
};
