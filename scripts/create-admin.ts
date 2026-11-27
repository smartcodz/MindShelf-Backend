import { createInterface } from "node:readline/promises";
import pg from "pg";
import { env } from "../src/config/env.js";
import { isUniqueViolation } from "../src/lib/dbErrors.js";
import { AppError } from "../src/lib/errors.js";
import {
  MAX_PASSWORD_LENGTH,
  MIN_PASSWORD_LENGTH,
  hashPassword,
} from "../src/lib/password.js";
import { emailSchema, fullNameSchema } from "../src/lib/schemas.js";
import { validateInput } from "../src/lib/validate.js";

// Reads a line from the terminal WITHOUT showing what is typed (like a bank PIN pad).
// The password only ever lives in memory. It is never written to a file or a log.
function askHidden(question: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const stdin = process.stdin;

    if (!stdin.isTTY) {
      reject(
        new Error(
          "This script must run in a normal terminal so it can hide the password.",
        ),
      );
      return;
    }

    process.stdout.write(question);
    stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding("utf8");

    let value = "";

    const finish = (): void => {
      stdin.removeListener("data", onData);
      stdin.setRawMode(false);
      stdin.pause();
      process.stdout.write("\n");
    };

    const onData = (chunk: string): void => {
      for (const char of chunk) {
        if (char === "\r" || char === "\n") {
          finish();
          resolve(value);
          return;
        }
        if (char === "\u0003") {
          // Ctrl+C
          finish();
          reject(new Error("Cancelled."));
          return;
        }
        if (char === "\u007f" || char === "\b") {
          value = value.slice(0, -1); // backspace
        } else {
          value += char;
        }
      }
    };

    stdin.on("data", onData);
  });
}

async function createAdmin(): Promise<void> {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  let emailText: string;
  let nameText: string;
  try {
    emailText = await rl.question("Admin email: ");
    nameText = await rl.question("Admin full name: ");
  } finally {
    rl.close();
  }

  const email = validateInput(emailSchema, emailText);
  const fullName = validateInput(fullNameSchema, nameText);

  const password = await askHidden(
    `Password (${MIN_PASSWORD_LENGTH} to ${MAX_PASSWORD_LENGTH} characters): `,
  );
  const again = await askHidden("Type the password again: ");

  if (password !== again) {
    throw new Error("The two passwords are different. Nothing was saved.");
  }
  if (
    password.length < MIN_PASSWORD_LENGTH ||
    password.length > MAX_PASSWORD_LENGTH
  ) {
    throw new Error(
      `The password must be ${MIN_PASSWORD_LENGTH} to ${MAX_PASSWORD_LENGTH} characters. Nothing was saved.`,
    );
  }

  const passwordHash = await hashPassword(password);

  // DIRECT connection, like the other scripts.
  const client = new pg.Client({ connectionString: env.DATABASE_URL_DIRECT });
  await client.connect();

  try {
    // An admin is created by a person with access to the server, so the email counts as verified.
    await client.query(
      `INSERT INTO users (email, password_hash, full_name, role, email_verified_at)
       VALUES ($1, $2, $3, 'admin', now())`,
      [email, passwordHash, fullName],
    );
    console.log(`Admin created: ${email}`);
  } catch (error) {
    if (isUniqueViolation(error, "users_email_uniq")) {
      throw new Error("An account with that email already exists.");
    }
    throw error;
  } finally {
    await client.end();
  }
}

createAdmin().catch((error: unknown) => {
  // Validation problems come as AppError, with a friendly sentence.
  const message =
    error instanceof AppError || error instanceof Error
      ? error.message
      : String(error);
  console.error(`Could not create the admin: ${message}`);
  process.exitCode = 1;
});
