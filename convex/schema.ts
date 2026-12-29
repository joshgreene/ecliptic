import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";
import { chartFields, settingsFields } from "./model";

export default defineSchema({
  charts: defineTable({ owner: v.string(), deletedAt: v.optional(v.number()), ...chartFields })
    .index("by_owner", ["owner", "deletedAt"]).index("by_owner_client", ["owner", "clientId"]).index("by_deleted", ["deletedAt"]),
  settings: defineTable({ owner: v.string(), ...settingsFields }).index("by_owner", ["owner"]),
});
