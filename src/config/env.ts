import "dotenv/config";
import { z } from "zod";

// A clean origin looks like http://localhost:5173 (no path, no trailing slash).
// Browsers send the Origin header in exactly this form, so we compare against it later.
function isCleanOrigin(value: string): boolean {
  try {
    return new URL(value).origin === value;
  } catch {
    return false;
  }
}

const envSchema = z
  .object({
    NODE_ENV: z
      .enum(["development", "test", "production"])
      .default("development"),
    PORT: z.coerce.number().int().positive().default(3001),

    // POOLED string for the running API. DIRECT string for migrations and scripts.
    DATABASE_URL: z.string().min(1, "is required"),
    DATABASE_URL_DIRECT: z.string().min(1, "is required"),

    // Comma-separated list of allowed frontend origins.
    CORS_ORIGINS: z
      .string()
      .min(1, "is required")
      .transform((value) =>
        value
          .split(",")
          .map((item) => item.trim())
          .filter((item) => item.length > 0),
      )
      .refine(
        (origins) => origins.length > 0 && origins.every(isCleanOrigin),
        "must be a comma-separated list of origins like http://localhost:5173 (no trailing slash)",
      ),

    JWT_ACCESS_SECRET: z.string().min(32, "must be at least 32 characters"),
    ACCESS_TOKEN_TTL: z
      .string()
      .regex(/^\d+[smhd]$/, "must look like 15m, 1h or 7d")
      .default("15m"),
    REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().positive().default(30),
    COOKIE_SAME_SITE: z.enum(["lax", "strict", "none"]).default("lax"),
    BCRYPT_COST: z.coerce.number().int().min(10).max(15).default(12),

    // ----- Customer accounts and email -----
    // The address of the React website. Emailed links are built from THIS value,
    // never from request headers (an attacker can fake a Host header).
    APP_BASE_URL: z
      .string()
      .default("http://localhost:5173")
      .refine(
        isCleanOrigin,
        "must be an origin like https://mindshelf.ng (no path, no trailing slash)",
      ),
    MAIL_FROM: z
      .string()
      .min(3)
      .default("MindShelf <no-reply@mindshelf.example>"),
    MAIL_DRIVER: z.enum(["console"]).default("console"),
    EMAIL_VERIFICATION_TTL_HOURS: z.coerce
      .number()
      .int()
      .min(1)
      .max(168)
      .default(24),
    // A reset link is more dangerous than a verification link, so it lives much shorter.
    PASSWORD_RESET_TTL_MINUTES: z.coerce
      .number()
      .int()
      .min(5)
      .max(1440)
      .default(60),

    // ----- Orders -----
    // How long an unpaid order is kept before it is cancelled (Step 3 does the cancelling).
    ORDER_EXPIRY_HOURS: z.coerce.number().int().min(1).max(720).default(48),

    // How many orders waiting for payment one customer may have at the same time.
    MAX_OPEN_UNPAID_ORDERS: z.coerce.number().int().min(1).max(20).default(3),

    // ----- Abuse protection -----
    // How many proxies sit between the internet and this API (Express "trust proxy").
    // 0 = none (local development: the API sees the visitor directly).
    // 1 = one proxy, which is what most hosting platforms are. Ask your host. NEVER use "true".
    TRUST_PROXY_HOPS: z.coerce.number().int().min(0).max(5).default(0),

  })
  .refine(
    (config) =>
      !(config.NODE_ENV === "production" && config.MAIL_DRIVER === "console"),
    {
      path: ["MAIL_DRIVER"],
      error:
        "the console mailer prints secret links in the logs, so it is for development only. Set a real mail driver in production",
    },
  );

export type Env = z.infer<typeof envSchema>;

function loadEnv(): Env {
  const result = envSchema.safeParse(process.env);

  if (!result.success) {
    // We print names and rules only. Never the values, because they may be secrets.
    console.error("Invalid environment variables:");
    for (const issue of result.error.issues) {
      console.error(` - ${issue.path.join(".")}: ${issue.message}`);
    }
    process.exit(1);
  }

  return result.data;
}

// Read once, here. Nothing else in the project reads process.env.
export const env: Env = loadEnv();
