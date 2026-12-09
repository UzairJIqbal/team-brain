import { ConvexError } from "convex/values";
import type { ActionCtx, MutationCtx, QueryCtx } from "../_generated/server";

export type OrgCaller = { orgId: string; userId: string };

// The one place a dashboard caller's team is decided. Clerk puts the active
// organization in the session token as `o: { id, rol, slg }`. Never accept an
// orgId argument from the client.
export async function requireOrg(
  ctx: QueryCtx | MutationCtx | ActionCtx,
): Promise<OrgCaller> {
  const identity = await ctx.auth.getUserIdentity();
  if (identity === null) {
    throw new ConvexError("Not signed in");
  }
  const org = identity.o;
  const orgId =
    typeof org === "object" && org !== null && !Array.isArray(org) && typeof org.id === "string"
      ? org.id
      : null;
  if (!orgId) {
    throw new ConvexError("No active organization");
  }
  return { orgId, userId: identity.subject };
}
