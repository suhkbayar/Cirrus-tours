import { describe, expect, it } from "vitest";
import { escapeHtml } from "./escape.js";

describe("escapeHtml", () => {
  it("escapes all five special characters", () => {
    expect(escapeHtml(`& < > " '`)).toBe("&amp; &lt; &gt; &quot; &#39;");
  });

  it("does not double-escape in the wrong order", () => {
    expect(escapeHtml("<&>")).toBe("&lt;&amp;&gt;");
    expect(escapeHtml("&lt;")).toBe("&amp;lt;");
  });

  it("neutralises a script tag", () => {
    const out = escapeHtml(`<script>alert("x")</script>`);
    expect(out).not.toContain("<");
    expect(out).not.toContain(">");
  });

  it("coerces non-strings", () => {
    expect(escapeHtml(42)).toBe("42");
    expect(escapeHtml(null)).toBe("null");
  });
});
