import { sql } from "drizzle-orm";
import {
  check, index, integer, jsonb, pgTable, text, timestamp, uniqueIndex, uuid,
} from "drizzle-orm/pg-core";
import type { BookingCard, ChatDraft, ChatMetadata } from "../chat-types";

const timestampUtc = (name: string) => timestamp(name, { withTimezone: true });
export type Availability = { days: number[]; start: number; end: number };

export const doctors = pgTable("doctors", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  specialty: text("specialty").notNull(),
  fee: integer("fee").notNull(),
  availability: jsonb("availability").$type<Availability>().notNull(),
});

export const sessions = pgTable("sessions", {
  id: uuid("id").defaultRandom().primaryKey(),
  tokenHash: text("token_hash").notNull().unique(),
  draft: jsonb("draft").$type<ChatDraft>(),
  createdAt: timestampUtc("created_at").defaultNow().notNull(),
  expiresAt: timestampUtc("expires_at").notNull(),
});

export const appointments = pgTable("appointments", {
  id: uuid("id").defaultRandom().primaryKey(),
  sessionId: uuid("session_id").notNull().references(() => sessions.id),
  doctorId: text("doctor_id").notNull().references(() => doctors.id),
  reference: text("reference").notNull().unique(),
  patientName: text("patient_name").notNull(),
  phone: text("phone").notNull(),
  startsAt: timestampUtc("starts_at").notNull(),
  status: text("status", { enum: ["booked", "cancelled"] }).default("booked").notNull(),
  version: integer("version").default(1).notNull(),
  updatedAt: timestampUtc("updated_at").defaultNow().notNull(),
}, (table) => [
  uniqueIndex("appointments_active_slot").on(table.doctorId, table.startsAt).where(sql`status = 'booked'`),
  index("appointments_session").on(table.sessionId),
  check("appointments_status", sql`status in ('booked', 'cancelled')`),
  check("appointments_synthetic_phone", sql`phone ~ '^[+]1[2-9][0-9]{2}55501[0-9]{2}$'`),
]);

export const proposals = pgTable("proposals", {
  id: uuid("id").defaultRandom().primaryKey(),
  sessionId: uuid("session_id").notNull().references(() => sessions.id),
  action: text("action", { enum: ["book", "cancel", "reschedule"] }).notNull(),
  payload: jsonb("payload").notNull(),
  status: text("status", { enum: ["pending", "confirmed", "dismissed", "failed"] }).default("pending").notNull(),
  result: jsonb("result").$type<BookingCard>(),
  expiresAt: timestampUtc("expires_at").notNull(),
}, (table) => [
  uniqueIndex("proposals_session_pending").on(table.sessionId).where(sql`status = 'pending'`),
]);

export const messages = pgTable("messages", {
  id: integer("id").generatedAlwaysAsIdentity().primaryKey(),
  sessionId: uuid("session_id").notNull().references(() => sessions.id),
  role: text("role", { enum: ["patient", "assistant", "operator"] }).notNull(),
  body: text("body").notNull(),
  metadata: jsonb("metadata").$type<ChatMetadata>(),
  createdAt: timestampUtc("created_at").defaultNow().notNull(),
}, (table) => [index("messages_session_order").on(table.sessionId, table.id)]);

export const supportRequests = pgTable("support_requests", {
  id: uuid("id").defaultRandom().primaryKey(),
  sessionId: uuid("session_id").notNull().references(() => sessions.id),
  reason: text("reason", { enum: ["unsupported", "medical", "emergency", "requested"] }).notNull(),
  status: text("status", { enum: ["open", "responded"] }).default("open").notNull(),
  createdAt: timestampUtc("created_at").defaultNow().notNull(),
  resolvedAt: timestampUtc("resolved_at"),
}, (table) => [
  uniqueIndex("support_session_open").on(table.sessionId).where(sql`status = 'open'`),
]);

export const auditEvents = pgTable("audit_events", {
  id: integer("id").generatedAlwaysAsIdentity().primaryKey(),
  sessionId: uuid("session_id").references(() => sessions.id),
  event: text("event").notNull(),
  outcome: text("outcome").notNull(),
  createdAt: timestampUtc("created_at").defaultNow().notNull(),
});

export const rateLimits = pgTable("rate_limits", {
  key: text("key").primaryKey(),
  window: integer("window").notNull(),
  hits: integer("hits").notNull(),
});
