import type { PoolClient } from "pg";
import { logger } from "../lib/logger.js";
import { pool } from "./pool.js";

// Runs several database changes as ONE all-or-nothing unit.
// Services call this. Repositories receive the `client` it gives them.
export async function withTransaction<T>(
  callback: (client: PoolClient) => Promise<T>,
): Promise<T> {
  const client = await pool.connect();
  let discardClient = false;

  try {
    await client.query("BEGIN");
    const result = await callback(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch (rollbackError) {
      // If even ROLLBACK fails, this connection is not trustworthy. Throw it away.
      discardClient = true;
      logger.error({ err: rollbackError }, "ROLLBACK failed");
    }
    throw error;
  } finally {
    client.release(discardClient);
  }
}
