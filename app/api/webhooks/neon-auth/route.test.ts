import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { POST } from "./route";

// The signature itself is tested in lib/auth/neon-webhook. Here a request is genuine
// unless a test says otherwise.
const { verifyNeonAuthWebhook } = vi.hoisted(() => ({
  verifyNeonAuthWebhook: vi.fn<(request: Request, rawBody: string) => Promise<boolean>>(),
}));
vi.mock("@/lib/auth/neon-webhook", () => ({ verifyNeonAuthWebhook }));

function webhook(body: string): Request {
  return new Request("https://dev.studyswap.dk/api/webhooks/neon-auth", { method: "POST", body });
}

function beforeCreate(email: string): Request {
  return webhook(JSON.stringify({ event_type: "user.before_create", user: { email } }));
}

describe("POST /api/webhooks/neon-auth", () => {
  // The tests decide the environment themselves, so the developer's own shell cannot
  // turn EXTRA_ALLOWED_EMAILS on.
  beforeEach(() => {
    vi.stubEnv("VERCEL_ENV", undefined);
    vi.stubEnv("EXTRA_ALLOWED_EMAILS", undefined);
    verifyNeonAuthWebhook.mockReset();
    verifyNeonAuthWebhook.mockResolvedValue(true);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("F1: lets Neon Auth create a user with a student address", async () => {
    const response = await POST(beforeCreate("202412345@post.au.dk"));

    expect(await response.json()).toEqual({ allowed: true });
  });

  it("F1: refuses a user with an address outside AU", async () => {
    const response = await POST(beforeCreate("student@example.com"));

    expect(await response.json()).toMatchObject({
      allowed: false,
      error_code: "NOT_STUDENT_EMAIL",
    });
  });

  it("F1: lets Neon Auth create a user with an extra address on a preview", async () => {
    vi.stubEnv("VERCEL_ENV", "preview");
    vi.stubEnv("EXTRA_ALLOWED_EMAILS", "student@example.com");

    const response = await POST(beforeCreate("student@example.com"));

    expect(await response.json()).toEqual({ allowed: true });
  });

  it("F1: refuses the extra address in production", async () => {
    vi.stubEnv("VERCEL_ENV", "production");
    vi.stubEnv("EXTRA_ALLOWED_EMAILS", "student@example.com");

    const response = await POST(beforeCreate("student@example.com"));

    expect(await response.json()).toMatchObject({ allowed: false });
  });

  it("F1: refuses a request whose signature does not hold, and creates nothing", async () => {
    verifyNeonAuthWebhook.mockResolvedValue(false);

    const response = await POST(beforeCreate("202412345@post.au.dk"));

    expect(response.status).toBe(401);
    expect(await response.json()).not.toHaveProperty("allowed");
  });

  it("F1: answers 503 when the signature cannot be checked, for example without Neon's keys", async () => {
    verifyNeonAuthWebhook.mockRejectedValue(new Error("No keys"));
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});

    const response = await POST(beforeCreate("202412345@post.au.dk"));

    expect(response.status).toBe(503);
    // The log is the only trace in production of why sign-ups stopped.
    expect(logged).toHaveBeenCalled();
  });

  it("F1: refuses a body that is not JSON before checking the signature", async () => {
    const response = await POST(webhook("not json"));

    expect(response.status).toBe(400);
    expect(verifyNeonAuthWebhook).not.toHaveBeenCalled();
  });

  it.each([
    ["another event", { event_type: "user.created", user: { email: "202412345@post.au.dk" } }],
    ["no user", { event_type: "user.before_create" }],
    ["a user without an address", { event_type: "user.before_create", user: {} }],
    ["a list", []],
  ])("F1: refuses an event it does not handle: %s", async (_name, body) => {
    const response = await POST(webhook(JSON.stringify(body)));

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: "Unsupported webhook event." });
  });
});
