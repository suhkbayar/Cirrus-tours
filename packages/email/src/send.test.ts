import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { sendMock, ResendMock } = vi.hoisted(() => {
  const sendMock = vi.fn();
  const ResendMock = vi.fn(function (this: unknown) {
    (this as { emails: { send: typeof sendMock } }).emails = { send: sendMock };
  });
  return { sendMock, ResendMock };
});

vi.mock("resend", () => ({ Resend: ResendMock }));

import { EmailError } from "./errors.js";
import { sendEmail } from "./send.js";

const mail = {
  to: ["a@example.com", "b@example.com"],
  subject: "Hello there",
  html: "<p>hi</p>",
  text: "hi",
};

describe("sendEmail", () => {
  beforeEach(() => {
    sendMock.mockReset();
    ResendMock.mockClear();
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  describe("without RESEND_API_KEY", () => {
    it("returns the dev id and never touches the provider", async () => {
      vi.stubEnv("RESEND_API_KEY", "");
      const log = vi.spyOn(console, "log").mockImplementation(() => {});

      await expect(sendEmail(mail)).resolves.toEqual({ id: "dev" });

      expect(ResendMock).not.toHaveBeenCalled();
      expect(sendMock).not.toHaveBeenCalled();
      expect(log).toHaveBeenCalledTimes(1);
      const line = String(log.mock.calls[0]![0]);
      expect(line).toBe('[email:dev] subject="Hello there" to=2 recipients');
      expect(line).not.toContain("@");
    });

    it("counts a single string recipient as one", async () => {
      vi.stubEnv("RESEND_API_KEY", "");
      const log = vi.spyOn(console, "log").mockImplementation(() => {});
      await sendEmail({ ...mail, to: "solo@example.com" });
      expect(String(log.mock.calls[0]![0])).toContain("to=1 recipients");
    });
  });

  describe("with RESEND_API_KEY", () => {
    beforeEach(() => {
      vi.stubEnv("RESEND_API_KEY", "re_test");
      vi.stubEnv("EMAIL_FROM", "Cirrus Tours <noreply@example.com>");
    });

    it("sends and returns the provider id", async () => {
      sendMock.mockResolvedValue({ data: { id: "msg_1" }, error: null });

      await expect(
        sendEmail({ ...mail, replyTo: "help@example.com" }),
      ).resolves.toEqual({ id: "msg_1" });

      expect(ResendMock).toHaveBeenCalledWith("re_test");
      expect(sendMock).toHaveBeenCalledWith({
        from: "Cirrus Tours <noreply@example.com>",
        to: mail.to,
        subject: mail.subject,
        html: mail.html,
        text: mail.text,
        replyTo: "help@example.com",
      });
    });

    it("wraps a provider error without leaking addresses", async () => {
      sendMock.mockResolvedValue({
        data: null,
        error: { name: "validation_error", message: "bad a@example.com" },
      });
      const err = await sendEmail(mail).catch((e: unknown) => e);
      expect(err).toBeInstanceOf(EmailError);
      expect((err as EmailError).message).not.toContain("@");
      expect((err as EmailError).message).toContain("validation_error");
    });

    it("wraps a thrown error without leaking addresses", async () => {
      sendMock.mockRejectedValue(new Error("network down for a@example.com"));
      const err = await sendEmail(mail).catch((e: unknown) => e);
      expect(err).toBeInstanceOf(EmailError);
      expect((err as EmailError).message).not.toContain("@");
      expect((err as EmailError).cause).toBeUndefined();
    });

    it("throws EmailError when the response has no id", async () => {
      sendMock.mockResolvedValue({ data: null, error: null });
      await expect(sendEmail(mail)).rejects.toBeInstanceOf(EmailError);
    });

    it("throws EmailError when EMAIL_FROM is missing", async () => {
      vi.stubEnv("EMAIL_FROM", "");
      await expect(sendEmail(mail)).rejects.toBeInstanceOf(EmailError);
      expect(sendMock).not.toHaveBeenCalled();
    });
  });
});
