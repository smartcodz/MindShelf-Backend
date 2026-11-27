import express from "express";
import type { ErrorRequestHandler } from "express";
import type { Server } from "node:http";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { AppError } from "../src/lib/errors.js";
import { loginEmailLimiter } from "../src/middleware/rateLimiters.js";

let server: Server;
let baseUrl = "";

// The same job as our real errorHandler, in a few lines.
const testErrorHandler: ErrorRequestHandler = (
  err: unknown,
  _req,
  res,
  _next,
) => {
  if (err instanceof AppError) {
    res.status(err.status).json({ code: err.code });
    return;
  }
  res.status(500).json({ code: "INTERNAL_ERROR" });
};

beforeAll(async () => {
  const app = express();
  // One proxy in front: the test sends X-Forwarded-For to pretend to be different visitors.
  app.set("trust proxy", 1);
  app.use(express.json());

  // A login that always fails, and one that always works.
  app.post("/fail", loginEmailLimiter, (_req, res) => {
    res.status(401).json({ code: "INVALID_CREDENTIALS" });
  });
  app.post("/ok", loginEmailLimiter, (_req, res) => {
    res.status(200).json({ ok: true });
  });
  app.use(testErrorHandler);

  await new Promise<void>((resolve) => {
    server = app.listen(0, () => resolve());
  });

  const address = server.address();
  if (address === null || typeof address === "string") {
    throw new Error("The test server has no port.");
  }
  baseUrl = `http://127.0.0.1:${address.port}`;
});

afterAll(async () => {
  await new Promise<void>((resolve) => {
    server.close(() => {
      resolve();
    });
  });
});

async function post(path: string, email: string, ip: string): Promise<number> {
  const response = await fetch(`${baseUrl}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Forwarded-For": ip },
    body: JSON.stringify({ email, password: "whatever" }),
  });
  return response.status;
}

describe("loginEmailLimiter", () => {
  it("counts failed tries against one email across DIFFERENT IP addresses", async () => {
    for (let i = 1; i <= 10; i += 1) {
      expect(await post("/fail", "victim@example.com", `198.51.100.${i}`)).toBe(
        401,
      );
    }

    // An 11th try from a brand new address is refused: the email is what is counted.
    expect(await post("/fail", "victim@example.com", "198.51.100.200")).toBe(
      429,
    );
  });

  it("does not block a different email", async () => {
    expect(
      await post("/fail", "someone-else@example.com", "198.51.100.1"),
    ).toBe(401);
  });

  it("does not count successful logins", async () => {
    for (let i = 0; i < 15; i += 1) {
      expect(await post("/ok", "happy@example.com", "198.51.100.50")).toBe(200);
    }
  });

  it("treats the email in any letter case as the same email", async () => {
    for (let i = 1; i <= 10; i += 1) {
      await post("/fail", "Mixed.Case@Example.com", `203.0.113.${i}`);
    }

    expect(await post("/fail", "mixed.case@example.com", "203.0.113.99")).toBe(
      429,
    );
  });
});
