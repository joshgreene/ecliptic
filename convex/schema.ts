import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";
import { chartFields, settingsFields, shareFields, zodiac } from "./model";

export default defineSchema({
  charts: defineTable({ owner: v.string(), deletedAt: v.optional(v.number()), ...chartFields })
    .index("by_owner", ["owner", "deletedAt"]).index("by_owner_client", ["owner", "clientId"]).index("by_deleted", ["deletedAt"]),
  settings: defineTable({ owner: v.string(), ...settingsFields }).index("by_owner", ["owner"]),
  shares: defineTable({ owner: v.string(), ...shareFields }).index("by_owner", ["owner", "clientId"]).index("by_token", ["token"]),
  // Public. See zodiacs.ts.
  zodiacs: defineTable({ owner: v.string(), zodiacId: v.string(), by: v.string(), zodiac, updatedAt: v.number(), hidden: v.boolean() })
    .index("by_owner", ["owner", "zodiacId"]).index("by_hidden", ["hidden", "updatedAt"]),
  reports: defineTable({ entry: v.id("zodiacs"), owner: v.string() }).index("by_entry", ["entry"]).index("by_owner", ["owner"]),
});
