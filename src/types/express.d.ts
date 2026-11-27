import type { RequestUser } from "./auth.js";

// Tells TypeScript what our middleware adds to every request:
// - requestId: added by the requestId middleware
// - user: added by requireAuth, only on requests that carry a valid access token
declare global {
  namespace Express {
    interface Request {
      requestId: string;
      user?: RequestUser;
    }
  }
}

export {};
