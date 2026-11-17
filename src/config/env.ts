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

const envSchema = z.object({
  NODE_ENV: z
    .enum(["development", "test", "production"])
    .default("development"),
  PORT: z.coerce.number().int().positive().default(3001),

  // POOLED string for the running API. DIRECT string for migrations and scripts.
  DATABASE_URL: z.string().min(1, "is required"),
  DATABASE_URL_DIRECT: z.string().min(1, "is required"),

  // "http://localhost:5173,https://mindshelf.ng" becomes ["http://localhost:5173", "https://mindshelf.ng"]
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
});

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
