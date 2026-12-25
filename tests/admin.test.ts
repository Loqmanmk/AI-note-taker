import { describe, expect, it } from "vitest";
import { adminEmails, isAdminAccount } from "../lib/server/admin/adminAuth";
import { estimateAiCost } from "../lib/server/admin/costs";

describe("admin access list", () => {
  it("reads comma-separated emails, case-insensitively, and ignores junk", () => {
    expect([
      ...adminEmails(" Owner@Example.com, second@example.com ,, not-an-email "),
    ]).toEqual(["owner@example.com", "second@example.com"]);
    expect(adminEmails(undefined).size).toBe(0);
  });
});

describe("admin accounts", () => {
  const allowed = adminEmails("owner@example.com");
  it("need an email on the list that was confirmed", () => {
    expect(
      isAdminAccount(
        {
          email: "Owner@Example.com",
          email_confirmed_at: "2026-01-01T00:00:00Z",
        },
        allowed,
      ),
    ).toBe(true);
  });
  it("refuse an unconfirmed email, even when it is on the list", () => {
    expect(
      isAdminAccount(
        { email: "owner@example.com", email_confirmed_at: null },
        allowed,
      ),
    ).toBe(false);
    expect(isAdminAccount({ email: "owner@example.com" }, allowed)).toBe(false);
  });
  it("refuse other or missing accounts", () => {
    expect(
      isAdminAccount(
        {
          email: "student@example.com",
          email_confirmed_at: "2026-01-01T00:00:00Z",
        },
        allowed,
      ),
    ).toBe(false);
    expect(isAdminAccount(null, allowed)).toBe(false);
  });
});

describe("AI cost estimate", () => {
  it("prices transcribed classes far below classes Gemini listened to", () => {
    const hour = 3600;
    const transcript = estimateAiCost([
      { recording_seconds: hour, ai_path: "transcript" },
    ]);
    const audio = estimateAiCost([
      { recording_seconds: hour, ai_path: "audio" },
    ]);
    expect(transcript).toBeLessThan(audio);
    expect(estimateAiCost([{ recording_seconds: hour, ai_path: null }])).toBe(
      audio,
    ); // older rows count as audio
    expect(estimateAiCost([])).toBe(0);
  });
});
