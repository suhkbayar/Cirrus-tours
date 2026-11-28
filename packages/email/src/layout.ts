import { escapeHtml } from "./escape.js";

export interface LayoutOptions {
  /** Hidden inbox preview text. Escaped. */
  preheader: string;
  /** Heading shown in the header band. Escaped. */
  heading: string;
  /** Trusted HTML for the body. Callers build it with `escapeHtml`. */
  bodyHtml: string;
  /** Small grey text at the bottom. Escaped. */
  footerText: string;
  /** Optional absolute URL of a logo image. Escaped. */
  logoUrl?: string;
}

const NAVY = "#0f2236";
const BLUE = "#1f6fb2";
const PAPER = "#f4f7fa";
const FONT = "Arial, Helvetica, sans-serif";

/** Table-based, inline-styled HTML that renders in Gmail and Outlook. */
export function renderLayout(options: LayoutOptions): string {
  const preheader = escapeHtml(options.preheader);
  const heading = escapeHtml(options.heading);
  const footerText = escapeHtml(options.footerText);
  const logo = options.logoUrl
    ? `<img src="${escapeHtml(options.logoUrl)}" alt="" height="40" style="display:block;border:0;outline:none;height:40px;margin:0 0 16px 0;">`
    : "";

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Type" content="text/html; charset=UTF-8">
<title>${heading}</title>
</head>
<body style="margin:0;padding:0;background-color:${PAPER};">
<div style="display:none;max-height:0;overflow:hidden;mso-hide:all;font-size:1px;line-height:1px;color:${PAPER};opacity:0;">${preheader}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:${PAPER};">
<tr>
<td align="center" style="padding:24px 12px;">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;">
<tr>
<td style="background-color:${NAVY};padding:28px 32px;border-bottom:4px solid ${BLUE};font-family:${FONT};">
${logo}<h1 style="margin:0;font-family:${FONT};font-size:24px;line-height:30px;font-weight:bold;color:#ffffff;">${heading}</h1>
</td>
</tr>
<tr>
<td style="background-color:#ffffff;padding:32px;font-family:${FONT};font-size:16px;line-height:24px;color:${NAVY};">
${options.bodyHtml}
</td>
</tr>
<tr>
<td style="padding:20px 32px;font-family:${FONT};font-size:12px;line-height:18px;color:#6b7785;">
${footerText}
</td>
</tr>
</table>
</td>
</tr>
</table>
</body>
</html>`;
}

/** Brand colours, exported so templates can match the layout. */
export const LAYOUT_COLORS = { navy: NAVY, blue: BLUE, paper: PAPER } as const;
