import { beforeEach, describe, expect, it } from "vitest";
import {
  checkRateLimit,
  clearRateLimitBuckets,
  extractClientIp,
} from "../rateLimit";

describe("sliding-window rate limiter", () => {
  beforeEach(() => {
    clearRateLimitBuckets();
  });

  it("allows requests up to the configured limit and blocks excess calls", () => {
    const base = 1_700_000_000_000;
    const first = checkRateLimit("promo:1.2.3.4", 2, 60_000, base);
    const second = checkRateLimit("promo:1.2.3.4", 2, 60_000, base + 100);
    const third = checkRateLimit("promo:1.2.3.4", 2, 60_000, base + 200);

    expect(first.allowed).toBe(true);
    expect(first.remaining).toBe(1);
    expect(second.allowed).toBe(true);
    expect(second.remaining).toBe(0);
    expect(third.allowed).toBe(false);
    expect(third.retryAfterSeconds).toBeGreaterThan(0);

    // After window slides past, requests are allowed again
    const afterWindow = checkRateLimit("promo:1.2.3.4", 2, 60_000, base + 61_000);
    expect(afterWindow.allowed).toBe(true);
  });

  it("extracts the first forwarded IP safely", () => {
    const req = new Request("http://localhost/api/promos/generate", {
      headers: { "x-forwarded-for": "203.0.113.10, 10.0.0.1" },
    });
    expect(extractClientIp(req)).toBe("203.0.113.10");
  });
});
