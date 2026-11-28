/**
 * Thrown when the email provider fails or the email setup is invalid.
 *
 * The message is always generic. Provider messages can echo recipient
 * addresses, so they are never copied into `message` or `cause`.
 */
export class EmailError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "EmailError";
  }
}
