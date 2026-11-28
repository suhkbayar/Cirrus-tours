import { Resend } from "resend";
import { EmailError } from "./errors.js";

export interface SendEmailOptions {
  to: string | string[];
  subject: string;
  html: string;
  text: string;
  replyTo?: string;
}

/**
 * Sends one transactional email through Resend, from `EMAIL_FROM`.
 *
 * Without `RESEND_API_KEY` nothing is sent: one `[email:dev]` line is logged
 * (subject and recipient count, never addresses) and `{ id: "dev" }` returned.
 * Provider failures throw `EmailError` with a generic message.
 */
export async function sendEmail(
  options: SendEmailOptions,
): Promise<{ id: string }> {
  const recipients = Array.isArray(options.to) ? options.to : [options.to];
  const apiKey = process.env.RESEND_API_KEY;

  if (!apiKey) {
    console.log(
      `[email:dev] subject=${JSON.stringify(options.subject)} to=${recipients.length} recipients`,
    );
    return { id: "dev" };
  }

  const from = process.env.EMAIL_FROM;
  if (!from) {
    throw new EmailError("EMAIL_FROM is not set");
  }

  let result;
  try {
    const resend = new Resend(apiKey);
    result = await resend.emails.send({
      from,
      to: recipients,
      subject: options.subject,
      html: options.html,
      text: options.text,
      ...(options.replyTo ? { replyTo: options.replyTo } : {}),
    });
  } catch {
    throw new EmailError("Email provider request failed");
  }

  if (result.error) {
    const detail = result.error.name ?? "unknown";
    throw new EmailError(`Email provider rejected the message (${detail})`);
  }
  if (!result.data?.id) {
    throw new EmailError("Email provider returned no message id");
  }
  return { id: result.data.id };
}
