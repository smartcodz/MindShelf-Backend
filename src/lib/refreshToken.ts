import { createHash, randomBytes } from "node:crypto";

// 32 random bytes = 256 bits. Nobody can guess this, so a fast hash is enough to store it safely.
export function generateRefreshToken(): string {
  return randomBytes(32).toString("base64url");
}

// The database only ever sees this hash. If the database leaks, the leaked values do not work as cookies.
export function hashRefreshToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}
