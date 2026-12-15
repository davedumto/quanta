// Invite tokens are random bearer secrets. Only their SHA-256 hash is
// ever stored; the raw token is returned to the owner exactly once.

import { createHash, randomBytes } from "node:crypto";

export const INVITE_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export function generateInviteToken(): string {
  return randomBytes(32).toString("base64url");
}

export function hashInviteToken(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

export type InviteStatus = "waiting" | "joined" | "expired";

export function inviteStatus(
  invite: { used_at: string | null; expires_at: string },
  now: Date = new Date(),
): InviteStatus {
  if (invite.used_at) return "joined";
  if (new Date(invite.expires_at).getTime() <= now.getTime()) return "expired";
  return "waiting";
}

export function inviteExpiry(from: Date = new Date()): Date {
  return new Date(from.getTime() + INVITE_TTL_MS);
}
