# @cirrus/email

One way to send transactional email (Resend), with a dev fallback.

## Environment variables

Set these in Vercel (human task, gate H3). No `.env` file is committed.

| Variable | Required | Notes |
|---|---|---|
| `RESEND_API_KEY` | No locally | When unset or empty, nothing is sent (see dev fallback). |
| `EMAIL_FROM` | Yes when a key is set | Sender, for example `Cirrus Tours <noreply@your-domain>`. |

## Usage

```ts
import { sendEmail, renderLayout, escapeHtml, afterResponse, EmailError } from "@cirrus/email";

const html = renderLayout({
  preheader: "Your booking is confirmed",
  heading: "Booking confirmed",
  bodyHtml: `<p>Hello ${escapeHtml(name)},</p>`, // trusted HTML: escape user input yourself
  footerText: "Cirrus Tours",
  logoUrl: "https://example.com/logo.png", // optional
});

await sendEmail({ to: customer.email, subject: "Booking confirmed", html, text, replyTo: "help@example.com" });
```

`to` accepts a string or an array. `sendEmail` returns `{ id }`.

## Dev fallback

Without `RESEND_API_KEY`, `sendEmail` never constructs the Resend client. It logs one line,
`[email:dev] subject="…" to=<n> recipients`, with no addresses, and returns `{ id: "dev" }`.

## Errors

Provider failures throw `EmailError`. Its message is generic (it can include the provider error
name) and never contains recipient addresses or the provider's message. Callers decide whether to
swallow it.

## Sending after the response

```ts
afterResponse(sendEmail({ ... }).catch((err) => console.error(err)));
```

On Vercel `afterResponse` uses `waitUntil`, so the email goes out after the HTTP response. Elsewhere
it awaits the promise. It never rejects: a rejection is swallowed, so log the error in your own
`.catch` if you care about it.

## Layout and escaping

`renderLayout` escapes `preheader`, `heading`, `footerText` and `logoUrl`. `bodyHtml` is inserted as
is, so build it with `escapeHtml` for any user-supplied value. The layout is table-based and
inline-styled, with system fonts only.
