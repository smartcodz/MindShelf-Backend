import { z } from "zod";
import { idParamSchema } from "../../lib/schemas.js";

export const branchIdParamsSchema = z.strictObject({
  id: idParamSchema("branch"),
});

// GET /branches takes no query parameters. strictObject rejects any that are sent.
export const listBranchesQuerySchema = z.strictObject({});
