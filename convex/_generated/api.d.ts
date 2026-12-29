/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as account from "../account.js";
import type * as admin from "../admin.js";
import type * as ask from "../ask.js";
import type * as askCall from "../askCall.js";
import type * as askModel from "../askModel.js";
import type * as askRun from "../askRun.js";
import type * as budget from "../budget.js";
import type * as guide from "../guide.js";
import type * as charts from "../charts.js";
import type * as crons from "../crons.js";
import type * as model from "../model.js";
import type * as owned from "../owned.js";
import type * as settings from "../settings.js";
import type * as shares from "../shares.js";
import type * as zodiacs from "../zodiacs.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  account: typeof account;
  admin: typeof admin;
  ask: typeof ask;
  askCall: typeof askCall;
  askModel: typeof askModel;
  askRun: typeof askRun;
  budget: typeof budget;
  guide: typeof guide;
  charts: typeof charts;
  crons: typeof crons;
  model: typeof model;
  owned: typeof owned;
  settings: typeof settings;
  shares: typeof shares;
  zodiacs: typeof zodiacs;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {};
