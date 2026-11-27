// Proves two things about POST /orders when many requests arrive at the SAME moment:
//   mode "limit":  6 DIFFERENT checkouts of one customer  -> exactly OPEN_LIMIT created (201),
//                  the rest refused with TOO_MANY_OPEN_ORDERS (409).
//   mode "replay": 5 requests with the SAME Idempotency-Key -> exactly one created (201),
//                  the others are replays (200), and every answer has the same reference.
//
// How to run (from mindshelf-api, the API must be running):
//   1. Clear the customer's open orders (see the checkpoint), and make sure the book has stock.
//   2. Log in as a verified customer (requests/orders.http, request 0A) and copy the accessToken.
//   3. On Windows PowerShell:  $env:CUSTOMER_TOKEN="paste-token-here"
//      On Mac/Linux:           export CUSTOMER_TOKEN="paste-token-here"
//   4. Run it the same way you ran race-test.ts, with the mode at the end:
//        npx tsx scripts/orders-race-test.ts limit
//        npx tsx scripts/orders-race-test.ts replay   (after clearing the open orders again)
import { randomUUID } from "node:crypto";

const baseUrl = process.env.API_URL ?? "http://localhost:3001/api/v1";
const token = process.env.CUSTOMER_TOKEN ?? "";
const branchId = Number(process.env.BRANCH_ID ?? 1);
const productId = Number(process.env.PRODUCT_ID ?? 9);
const openLimit = Number(process.env.OPEN_LIMIT ?? 3);

interface Result {
  status: number;
  code: string;
  reference: string;
}

// The body is `unknown`, so we check each step before reading it.
function readField(body: unknown, key: string): string {
  if (typeof body !== "object" || body === null || !(key in body)) {
    return "-";
  }
  const value: unknown = Reflect.get(body, key);
  return typeof value === "string" ? value : "-";
}

function readErrorCode(body: unknown): string {
  if (typeof body !== "object" || body === null || !("error" in body)) {
    return "-";
  }
  return readField(body.error, "code");
}

async function placeOrder(idempotencyKey: string): Promise<Result> {
  const response = await fetch(`${baseUrl}/orders`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
      "Idempotency-Key": idempotencyKey,
    },
    body: JSON.stringify({
      branchId,
      items: [{ productId, quantity: 1 }],
    }),
  });

  const body: unknown = await response.json();
  return {
    status: response.status,
    code: readErrorCode(body),
    reference: readField(body, "reference"),
  };
}

function printResults(results: Result[]): void {
  results.forEach((result, index) => {
    console.log(
      `Attempt ${index + 1}: status ${result.status}, code ${result.code}, reference ${result.reference}`,
    );
  });
}

async function runLimitMode(): Promise<void> {
  const attempts = 6;
  console.log(
    `Sending ${attempts} different checkouts at the same time (limit is ${openLimit})...`,
  );

  // Every request has its own key, so none of them is a replay of another.
  const results = await Promise.all(
    Array.from({ length: attempts }, () => placeOrder(randomUUID())),
  );
  printResults(results);

  const created = results.filter((result) => result.status === 201).length;
  const refused = results.filter(
    (result) => result.status === 409 && result.code === "TOO_MANY_OPEN_ORDERS",
  ).length;

  console.log(
    `\nSummary: ${created} created, ${refused} refused for the limit.`,
  );
  console.log(
    created === openLimit && refused === attempts - openLimit
      ? "PASS: the limit held under pressure."
      : `FAIL: expected ${openLimit} created and ${attempts - openLimit} refused.`,
  );
}

async function runReplayMode(): Promise<void> {
  const attempts = 5;
  const sharedKey = randomUUID();
  console.log(
    `Sending ${attempts} requests with ONE shared key at the same time...`,
  );

  const results = await Promise.all(
    Array.from({ length: attempts }, () => placeOrder(sharedKey)),
  );
  printResults(results);

  const created = results.filter((result) => result.status === 201).length;
  const replays = results.filter((result) => result.status === 200).length;
  const references = new Set(results.map((result) => result.reference));

  console.log(
    `\nSummary: ${created} created, ${replays} replays, ${references.size} different reference(s).`,
  );
  console.log(
    created === 1 && replays === attempts - 1 && references.size === 1
      ? "PASS: one order, the rest were replays."
      : "FAIL: expected 1 created, the rest replays, and ONE reference.",
  );
}

async function main(): Promise<void> {
  if (token === "") {
    console.error(
      "Set CUSTOMER_TOKEN first (see the notes at the top of this file).",
    );
    process.exitCode = 1;
    return;
  }

  const mode = process.argv[2];
  if (mode === "limit") {
    await runLimitMode();
  } else if (mode === "replay") {
    await runReplayMode();
  } else {
    console.error('Add a mode at the end: "limit" or "replay".');
    process.exitCode = 1;
  }
}

main().catch((error: unknown) => {
  console.error("The race test could not run. Is the API started?", error);
  process.exitCode = 1;
});
