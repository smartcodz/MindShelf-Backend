// The same words are in the database CHECKs (migration 007).
export const PAYMENT_METHODS = ["bank_transfer", "gateway"] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export const PAYMENT_STATUSES = ["pending", "verified", "failed"] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];
