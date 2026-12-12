/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as agentKeys from "../agentKeys.js";
import type * as embeddings from "../embeddings.js";
import type * as evals from "../evals.js";
import type * as lib_auth from "../lib/auth.js";
import type * as lib_counts from "../lib/counts.js";
import type * as lib_evalStats from "../lib/evalStats.js";
import type * as lib_keys from "../lib/keys.js";
import type * as lib_limits from "../lib/limits.js";
import type * as lib_validators from "../lib/validators.js";
import type * as mcp from "../mcp.js";
import type * as memories from "../memories.js";
import type * as memoryReplace from "../memoryReplace.js";
import type * as onboarding from "../onboarding.js";
import type * as playground from "../playground.js";
import type * as recallEvents from "../recallEvents.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  agentKeys: typeof agentKeys;
  embeddings: typeof embeddings;
  evals: typeof evals;
  "lib/auth": typeof lib_auth;
  "lib/counts": typeof lib_counts;
  "lib/evalStats": typeof lib_evalStats;
  "lib/keys": typeof lib_keys;
  "lib/limits": typeof lib_limits;
  "lib/validators": typeof lib_validators;
  mcp: typeof mcp;
  memories: typeof memories;
  memoryReplace: typeof memoryReplace;
  onboarding: typeof onboarding;
  playground: typeof playground;
  recallEvents: typeof recallEvents;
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

export declare const components: {
  rateLimiter: import("@convex-dev/rate-limiter/_generated/component.js").ComponentApi<"rateLimiter">;
  aggregate: import("@convex-dev/aggregate/_generated/component.js").ComponentApi<"aggregate">;
};
