import { env } from "../config/env.js";

export interface EmailMessage {
  to: string;
  subject: string;
  text: string; // plain text only: nothing a customer typed is ever put into HTML
}

// The "power socket": the rest of the app only knows how to call send().
// Which provider is behind it is decided in getMailer(), in ONE place.
export interface Mailer {
  send(message: EmailMessage): Promise<void>;
}

// Development only: prints the email in the terminal so you can click the link.
const consoleMailer: Mailer = {
  send(message) {
    console.log(
      [
        "",
        "========== DEV EMAIL (not really sent) ==========",
        `From:    ${env.MAIL_FROM}`,
        `To:      ${message.to}`,
        `Subject: ${message.subject}`,
        "",
        message.text,
        "=================================================",
        "",
      ].join("\n"),
    );
    return Promise.resolve();
  },
};

export function getMailer(): Mailer {
  switch (env.MAIL_DRIVER) {
    case "console":
      return consoleMailer;
  }
}
