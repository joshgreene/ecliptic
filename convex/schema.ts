import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";
import { accessFields, appFields, chartFields, chatFields, noteFields, settingsFields, shareFields, zodiac } from "./model";

export default defineSchema({
  charts: defineTable({ owner: v.string(), deletedAt: v.optional(v.number()), ...chartFields })
    .index("by_owner", ["owner", "deletedAt"]).index("by_owner_client", ["owner", "clientId"]).index("by_deleted", ["deletedAt"]),
  settings: defineTable({ owner: v.string(), ...settingsFields }).index("by_owner", ["owner"]),
  shares: defineTable({ owner: v.string(), ...shareFields }).index("by_owner", ["owner", "clientId"]).index("by_token", ["token"]),
  // The assistant. See ask.ts, guide.ts and admin.ts.
  access: defineTable({ owner: v.string(), ...accessFields }).index("by_owner", ["owner"]),
  app: defineTable(appFields),
  spend: defineTable({ owner: v.string(), month: v.string(), micros: v.number(), questions: v.number() }).index("by_month", ["month", "owner"]).index("by_owner", ["owner"]),
  chats: defineTable({ owner: v.string(), ...chatFields }).index("by_owner", ["owner", "clientId", "updatedAt"]),
  turns: defineTable({ owner: v.string(), chat: v.id("chats"), n: v.number(), role: v.union(v.literal("user"), v.literal("assistant")), content: v.string(), at: v.number() }).index("by_chat", ["chat", "n"]).index("by_owner", ["owner"]),
  // The part of an answer that has arrived so far. It changes several times a second, so it is kept apart from the chat.
  drafts: defineTable({ owner: v.string(), chat: v.id("chats"), text: v.string() }).index("by_chat", ["chat"]),
  notes: defineTable({ owner: v.string(), ...noteFields }).index("by_owner", ["owner", "number"]),
  // Public. See zodiacs.ts.
  zodiacs: defineTable({ owner: v.string(), zodiacId: v.string(), by: v.string(), zodiac, updatedAt: v.number(), hidden: v.boolean() })
    .index("by_owner", ["owner", "zodiacId"]).index("by_hidden", ["hidden", "updatedAt"]),
  reports: defineTable({ entry: v.id("zodiacs"), owner: v.string() }).index("by_entry", ["entry"]).index("by_owner", ["owner"]),
});
