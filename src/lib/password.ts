import bcrypt from "bcryptjs";
import { env } from "../config/env.js";

// bcrypt only reads the first 72 bytes of a password, so we ask for 72 characters at most.
export const MIN_PASSWORD_LENGTH = 10;
export const MAX_PASSWORD_LENGTH = 72;

// The cost (12) makes each hash take a fraction of a second. That is slow for an attacker too.
export function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, env.BCRYPT_COST);
}

export function verifyPassword(plain: string, hash: string): Promise<boolean> {
  return bcrypt.compare(plain, hash);
}

// When the email does not exist there is no hash to compare with. If we returned instantly,
// a stranger could measure the speed and learn which emails are real. So we do the same
// slow work against a fake hash. It is created once, the first time it is needed.
let dummyHash: Promise<string> | undefined;

export async function burnPasswordCheck(plain: string): Promise<void> {
  dummyHash ??= hashPassword("this-is-not-a-real-password");
  await verifyPassword(plain, await dummyHash);
}
