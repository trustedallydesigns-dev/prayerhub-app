import { pgTable, text, integer, boolean, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

// Users table
export const users = pgTable("users", {
  id: text("id").primaryKey(),
  username: text("username").unique(),
  displayName: text("display_name"),
  email: text("email").unique(),
  passwordHash: text("password_hash"),
  isAnonymous: boolean("is_anonymous").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

// Prayers table
export const prayers = pgTable("prayers", {
  id: text("id").primaryKey(),
  userId: text("user_id"),
  displayName: text("display_name").notNull(),
  recipientFirstName: text("recipient_first_name").notNull(),
  recipientCity: text("recipient_city"),
  recipientState: text("recipient_state"),
  prayerText: text("prayer_text").notNull(),
  prayCount: integer("pray_count").notNull().default(0),
  isPinnedToday: boolean("is_pinned_today").notNull().default(false),
  notifiedPinnedAt: timestamp("notified_pinned_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

// Pray actions
export const prayActions = pgTable("pray_actions", {
  id: text("id").primaryKey(),
  prayerId: text("prayer_id").notNull(),
  userId: text("user_id"),
  sessionId: text("session_id"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

// Comments
export const comments = pgTable("comments", {
  id: text("id").primaryKey(),
  prayerId: text("prayer_id").notNull(),
  userId: text("user_id"),
  displayName: text("display_name").notNull(),
  commentText: text("comment_text").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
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

// Extended prayer type with comment count and pray state
export type PrayerWithMeta = Prayer & {
  commentCount: number;
  hasPrayed: boolean;
};
