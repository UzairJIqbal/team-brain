import { ConvexError } from "convex/values";
import type { ActionCtx, MutationCtx, QueryCtx } from "../_generated/server";

// `role` is the Clerk org role without its "org:" prefix: "admin", "member".
export type OrgCaller = { orgId: string; userId: string; role: string | null };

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
  const claims =
    typeof org === "object" && org !== null && !Array.isArray(org) ? org : null;
  const orgId = typeof claims?.id === "string" ? claims.id : null;
  if (!orgId) {
    throw new ConvexError("No active organization");
  }
  const role = typeof claims?.rol === "string" ? claims.rol.replace(/^org:/, "") : null;
  return { orgId, userId: identity.subject, role };
}

export function isAdmin(caller: OrgCaller): boolean {
  return caller.role === "admin";
}

// Creating, revoking and annotating agent keys is for team admins only.
export async function requireAdmin(
  ctx: QueryCtx | MutationCtx | ActionCtx,
): Promise<OrgCaller> {
  const caller = await requireOrg(ctx);
  if (!isAdmin(caller)) {
    throw new ConvexError("Only team admins can create or revoke agent keys.");
  }
  return caller;
}
