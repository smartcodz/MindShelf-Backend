import jwt from "jsonwebtoken";
import { z } from "zod";
import { env } from "../config/env.js";
import { USER_ROLES } from "../types/auth.js";
import type { AccessTokenPayload, RequestUser } from "../types/auth.js";

const UNIT_SECONDS: Record<string, number> = {
  s: 1,
  m: 60,
  h: 3600,
  d: 86_400,
};

// "15m" becomes 900. env.ts already guarantees the text looks like 15m, 1h or 7d.
// We convert it ourselves so jsonwebtoken receives a plain number of seconds.
export function ttlToSeconds(ttl: string): number {
  const match = /^(\d+)([smhd])$/.exec(ttl);
  const amount = Number(match?.[1]);
  const unit = UNIT_SECONDS[match?.[2] ?? ""];

  if (match === null || unit === undefined || !Number.isInteger(amount)) {
    throw new Error(`Invalid token lifetime: ${ttl}`);
  }
  return amount * unit;
}

// Signing = putting our secret stamp on the wristband.
export function signAccessToken(user: RequestUser): string {
  return jwt.sign({ role: user.role }, env.JWT_ACCESS_SECRET, {
    algorithm: "HS256",
    subject: String(user.id),
    expiresIn: ttlToSeconds(env.ACCESS_TOKEN_TTL),
  });
}

// A token we read back is `unknown` data. We check its shape before trusting it.
const payloadSchema = z.object({
  sub: z.string().regex(/^[1-9]\d{0,9}$/),
  role: z.enum(USER_ROLES),
});

// Returns the payload, or null if the token is forged, expired or has the wrong shape.
// We pin the algorithm so nobody can trick us with a token that says "no signature".
export function verifyAccessToken(token: string): AccessTokenPayload | null {
  try {
    const decoded: unknown = jwt.verify(token, env.JWT_ACCESS_SECRET, {
      algorithms: ["HS256"],
    });
    const parsed = payloadSchema.safeParse(decoded);
    if (!parsed.success) {
      return null;
    }
    return { userId: Number(parsed.data.sub), role: parsed.data.role };
  } catch {
    return null;
  }
}
