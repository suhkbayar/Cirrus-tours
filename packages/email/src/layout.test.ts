import { describe, expect, it } from "vitest";
import { renderLayout } from "./layout.js";

const base = {
  preheader: "Your booking",
  heading: "Booking confirmed",
  bodyHtml: "<p>Hello <strong>Bat</strong></p>",
  footerText: "Cirrus Tours",
};

describe("renderLayout", () => {
  it("contains the heading", () => {
    expect(renderLayout(base)).toContain("Booking confirmed");
  });

  it("escapes heading, preheader and footerText", () => {
    const html = renderLayout({
      ...base,
      heading: "<script>h</script>",
      preheader: "<script>p</script>",
      footerText: "<script>f</script>",
    });
    expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;script&gt;h&lt;/script&gt;");
    expect(html).toContain("&lt;script&gt;p&lt;/script&gt;");
    expect(html).toContain("&lt;script&gt;f&lt;/script&gt;");
  });

  it("passes bodyHtml through untouched", () => {
    expect(renderLayout(base)).toContain("<p>Hello <strong>Bat</strong></p>");
  });

  it("escapes logoUrl and omits the img without it", () => {
    const withLogo = renderLayout({
      ...base,
      logoUrl: `https://x.test/a.png" onerror="alert(1)`,
    });
    expect(withLogo).toContain("<img ");
    expect(withLogo).not.toContain(`" onerror="`);
    expect(withLogo).toContain("&quot; onerror=&quot;");
    expect(renderLayout(base)).not.toContain("<img");
  });

  it("uses the brand colours and table layout", () => {
    const html = renderLayout(base);
    expect(html).toContain("#0f2236");
    expect(html).toContain("#1f6fb2");
    expect(html).toContain("#f4f7fa");
    expect(html).toContain('role="presentation"');
    expect(html).toContain("mso-hide:all");
  });
});
