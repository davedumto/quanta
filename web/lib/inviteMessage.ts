// Shared signed-message format for owner-created invites. The owner signs
// this exact string with their Ed25519 key; the server verifies it against
// the pot's owner_public_key and checks the timestamp window.

export function inviteSigningMessage(potId: string, nonce: string, timestamp: number): string {
  return `QuantaVault:invite:${potId}:${nonce}:${timestamp}`;
}

/** Signed message for requesting an over-limit payment (owner signs). */
export function pendingSigningMessage(potId: string, amountUnits: string, nonce: string, timestamp: number): string {
  return `QuantaVault:pending:${potId}:${amountUnits}:${nonce}:${timestamp}`;
}

/** Signed message for approving a pending payment (guardian signs). */
export function approveSigningMessage(pendingId: string, nonce: string, timestamp: number): string {
  return `QuantaVault:approve:${pendingId}:${nonce}:${timestamp}`;
}
