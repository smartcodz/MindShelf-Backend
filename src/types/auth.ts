// The only two roles. Admins are created by a script. Customers register themselves.
export const USER_ROLES = ["admin", "customer"] as const;
export type UserRole = (typeof USER_ROLES)[number];

// What the API is allowed to show about a user. No password hash here.
export interface AuthUser {
  id: number;
  email: string;
  fullName: string;
  role: UserRole;
  emailVerified: boolean; // true once the person opened the link we emailed
  phoneNumber: string | null; // +234XXXXXXXXXX (admins may have none)
}

// Only the repository and the login service ever see this one.
export interface UserWithPassword extends AuthUser {
  passwordHash: string;
}

// Used when an email tries to register again: just enough to decide what email to send.
export interface ExistingUser {
  id: number;
  email: string;
  fullName: string;
  isActive: boolean;
  emailVerified: boolean;
}

// What we save when a customer registers. The password is already hashed.
export interface NewCustomer {
  email: string;
  passwordHash: string;
  fullName: string;
  phoneNumber: string;
}

// What requireAuth puts on the request after it verified the token.
export interface RequestUser {
  id: number;
  role: UserRole;
}

// What we read back from a verified token.
export interface AccessTokenPayload {
  userId: number;
  role: UserRole;
}

// The JSON body of a successful login. The refresh token is NOT here: it travels in a cookie.
export interface LoginResult {
  accessToken: string;
  user: AuthUser;
}

// What the service hands to the controller after a login.
// The controller puts refreshToken in the cookie and the rest in the JSON body.
export interface AuthSession extends LoginResult {
  refreshToken: string;
}

// What the service hands to the controller after a refresh.
export interface RefreshResult {
  accessToken: string;
  refreshToken: string;
}

// One row of refresh_tokens, without the hash (the code that needs the hash already has it).
export interface RefreshTokenRecord {
  id: string;
  userId: number;
  revokedAt: Date | null;
}

// The kinds of secret emailed links. Same table, different purpose.
export type ActionTokenPurpose = "email_verification" | "password_reset";
