export type RegistrationStatus = "confirmed" | "cancelled";
export type PaymentStatus = "not_required" | "pending" | "paid";

// What the API sends back. It contains everything the React EventRegistration type needs,
// plus two new fields (status and paymentStatus). Adding fields never breaks the React app.
export interface EventRegistration {
  id: number;
  eventId: number;
  fullName: string;
  email: string;
  whatsappNumber: string; // +234XXXXXXXXXX
  registeredAt: string; // ISO date and time
  status: RegistrationStatus;
  paymentStatus: PaymentStatus;
}

// The admin list also shows the title of the event, so nobody has to look up an id.
export interface AdminRegistration extends EventRegistration {
  eventTitle: string;
}
