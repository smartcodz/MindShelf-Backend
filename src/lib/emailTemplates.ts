// Pure functions: data in, email text out. Plain text only.

export interface EmailContent {
  subject: string;
  text: string;
}

export function verificationEmail(input: {
  fullName: string;
  link: string;
  ttlHours: number;
}): EmailContent {
  return {
    subject: "Verify your MindShelf account",
    text: [
      `Hello ${input.fullName},`,
      "",
      "Welcome to MindShelf. Please confirm your email address by opening this link:",
      "",
      input.link,
      "",
      `The link works for ${input.ttlHours} hours and can be used once.`,
      "If you did not create a MindShelf account, you can ignore this email.",
      "",
      "MindShelf",
    ].join("\n"),
  };
}

// Sent when someone tries to register with an email that already has a verified account.
// It lets the real owner know, without telling a stranger anything on the website.
export function alreadyRegisteredEmail(input: {
  fullName: string;
  loginUrl: string;
}): EmailContent {
  return {
    subject: "You already have a MindShelf account",
    text: [
      `Hello ${input.fullName},`,
      "",
      "Someone tried to create a MindShelf account with this email address, but you already have one.",
      "",
      `You can log in here: ${input.loginUrl}`,
      'If you forgot your password, use "Forgot password" on the login page.',
      "",
      "If this was not you, you can ignore this email. Your account is safe.",
      "",
      "MindShelf",
    ].join("\n"),
  };
}

export function passwordResetEmail(input: {
  fullName: string;
  link: string;
  ttlMinutes: number;
}): EmailContent {
  return {
    subject: "Reset your MindShelf password",
    text: [
      `Hello ${input.fullName},`,
      "",
      "We received a request to reset your MindShelf password. Open this link to choose a new one:",
      "",
      input.link,
      "",
      `The link works for ${input.ttlMinutes} minutes and can be used once.`,
      "If you did not ask for this, you can ignore this email. Your password has not changed.",
      "",
      "MindShelf",
    ].join("\n"),
  };
}

// Sent after a reset or a change. If it was NOT the owner, this email is the alarm.
export function passwordChangedEmail(input: {
  fullName: string;
  forgotPasswordUrl: string;
}): EmailContent {
  return {
    subject: "Your MindShelf password was changed",
    text: [
      `Hello ${input.fullName},`,
      "",
      "The password of your MindShelf account was just changed, and you were signed out of your other devices.",
      "",
      "If this was you, there is nothing more to do.",
      `If it was NOT you, reset your password now: ${input.forgotPasswordUrl}`,
      "",
      "MindShelf",
    ].join("\n"),
  };
}
