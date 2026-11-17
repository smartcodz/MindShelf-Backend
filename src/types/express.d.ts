// Tells TypeScript that our requestId middleware adds `requestId` to every request.
declare global {
  namespace Express {
    interface Request {
      requestId: string;
    }
  }
}

export {};
