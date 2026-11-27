import { createHash, randomBytes } from "node:crypto";

// The same recipe as refresh tokens: 32 random bytes nobody can guess,
// and only the SHA-256 hash goes in the database.
export function generateActionToken(): string {
  return randomBytes(32).toString("base64url");
}

export function hashActionToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}
