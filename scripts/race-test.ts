// Fires 5 registrations for the SAME event at the SAME moment.
// Before running it, set the event to exactly one free spot (see the checkpoint).
// Expected result: 1 success (201) and 4 "sold out" (409).
const baseUrl = process.env.API_URL ?? "http://localhost:3001/api/v1";
const eventId = 6;
const attempts = 5;

interface Result {
  attempt: number;
  status: number;
  code: string;
}

// The body is `unknown`, so we check each step before reading it.
function readErrorCode(body: unknown): string {
  if (typeof body !== "object" || body === null || !("error" in body)) {
    return "-";
  }
  const error: unknown = body.error;
  if (typeof error !== "object" || error === null || !("code" in error)) {
    return "-";
  }
  return typeof error.code === "string" ? error.code : "-";
}

async function register(attempt: number): Promise<Result> {
  const response = await fetch(`${baseUrl}/registrations`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      eventId,
      fullName: `Race Tester ${attempt}`,
      email: `race${attempt}@example.com`,
      whatsappNumber: "08031234567",
    }),
  });

  const body: unknown = await response.json();
  return { attempt, status: response.status, code: readErrorCode(body) };
}

async function main(): Promise<void> {
  console.log(
    `Sending ${attempts} registrations for event ${eventId} at the same time...`,
  );

  // All five requests start together. Promise.all waits until every one has finished.
  const results = await Promise.all(
    Array.from({ length: attempts }, (_, index) => register(index + 1)),
  );

  for (const result of results) {
    console.log(
      `Attempt ${result.attempt}: status ${result.status}, code ${result.code}`,
    );
  }

  const created = results.filter((result) => result.status === 201).length;
  const refused = results.filter((result) => result.status === 409).length;
  const other = results.length - created - refused;

  console.log(
    `\nSummary: ${created} created, ${refused} refused (409), ${other} other.`,
  );
  console.log(
    created === 1
      ? "PASS: exactly one winner."
      : "FAIL: expected exactly one winner.",
  );
}

main().catch((error: unknown) => {
  console.error("The race test could not run. Is the API started?", error);
  process.exitCode = 1;
});
