import { ConvexError } from "convex/values"

// Must match the message thrown by requireAgentKey in convex/agentKeys.ts.
const AUTH_MESSAGE = "Invalid or revoked agent key"

export type ToolFailure = { message: string; auth: boolean }

/**
 * Turns whatever Convex threw into text for the agent. ConvexError messages are
 * written to be fixable ("limit must be a whole number from 1 to 20."), so they
 * pass through; anything else is hidden behind a generic line.
 */
export function toToolFailure(err: unknown): ToolFailure {
  if (err instanceof ConvexError && typeof err.data === "string") {
    return { message: err.data, auth: err.data === AUTH_MESSAGE }
  }
  return { message: "Team Brain hit an unexpected error. Try again in a moment.", auth: false }
}
