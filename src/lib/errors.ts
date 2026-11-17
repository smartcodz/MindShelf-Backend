import type { ErrorDetail } from "../types/errors.js";

// Every expected problem in the API is an AppError.
// status = the HTTP number, code = the stable machine word the React app can rely on,
// message = a short sentence that is safe to show a customer.
export class AppError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details: ErrorDetail[] | undefined;

  constructor(
    status: number,
    code: string,
    message: string,
    details?: ErrorDetail[],
  ) {
    super(message);
    this.name = "AppError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}
