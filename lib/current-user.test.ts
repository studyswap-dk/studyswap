import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { requireModerator, requireStudent } from "./current-user";

const getSession = vi.fn<() => Promise<{ data: unknown; error: unknown }>>();

vi.mock("@/lib/auth/server", () => ({ getNeonAuth: () => ({ getSession }) }));
vi.mock("@/db", () => ({ db: {} }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`redirect to ${url}`);
  },
  notFound: () => {
    throw new Error("not found");
  },
}));

function sessionFor(email: string, role?: string) {
  return {
    data: { user: { id: "user-1", name: "Anna", email, image: null, role } },
    error: null,
  };
}

describe("requireStudent", () => {
  beforeEach(() => {
    getSession.mockReset();
    // The tests decide the environment themselves, so the developer's own shell
    // cannot turn EXTRA_ALLOWED_EMAILS on.
    vi.stubEnv("VERCEL_ENV", undefined);
    vi.stubEnv("EXTRA_ALLOWED_EMAILS", undefined);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("F1: returns the student from the session", async () => {
    getSession.mockResolvedValue(sessionFor(" 202412345@Post.AU.dk "));

    await expect(requireStudent()).resolves.toEqual({
      id: "user-1",
      name: "Anna",
      email: "202412345@post.au.dk",
      image: null,
      isModerator: false,
    });
  });

  it("F21: a student with the moderator role in the session is a moderator", async () => {
    getSession.mockResolvedValue(sessionFor("202412345@post.au.dk", "moderator"));

    await expect(requireStudent()).resolves.toMatchObject({ isModerator: true });
  });

  it("F21: a student with Better Auth's admin role is not a moderator", async () => {
    getSession.mockResolvedValue(sessionFor("202412345@post.au.dk", "admin"));

    await expect(requireStudent()).resolves.toMatchObject({ isModerator: false });
  });

  it("F1: sends a visitor without a session to /login", async () => {
    getSession.mockResolvedValue({ data: null, error: null });

    await expect(requireStudent()).rejects.toThrow("redirect to /login");
  });

  it("F1: sends a signed-in user without a student email to /login", async () => {
    getSession.mockResolvedValue(sessionFor("au123456@uni.au.dk"));

    await expect(requireStudent()).rejects.toThrow("redirect to /login");
  });

  it("F1: throws instead of redirecting when Neon Auth cannot check the session", async () => {
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    getSession.mockResolvedValue({ data: null, error: { message: "unavailable" } });

    await expect(requireStudent()).rejects.toThrow("Could not verify");

    // The log is the only trace in production of why the student could not get in.
    expect(logged).toHaveBeenCalledWith("Neon Auth session lookup failed:", {
      message: "unavailable",
    });
  });

  describe("with EXTRA_ALLOWED_EMAILS", () => {
    it("F1: returns a user with an extra address on a preview", async () => {
      vi.stubEnv("VERCEL_ENV", "preview");
      vi.stubEnv("EXTRA_ALLOWED_EMAILS", "student@example.com");
      getSession.mockResolvedValue(sessionFor("student@example.com"));

      await expect(requireStudent()).resolves.toMatchObject({ email: "student@example.com" });
    });

    it("F1: sends a user with an extra address to /login in production", async () => {
      vi.stubEnv("VERCEL_ENV", "production");
      vi.stubEnv("EXTRA_ALLOWED_EMAILS", "student@example.com");
      getSession.mockResolvedValue(sessionFor("student@example.com"));

      await expect(requireStudent()).rejects.toThrow("redirect to /login");
    });
  });
});

describe("requireModerator", () => {
  beforeEach(() => {
    getSession.mockReset();
    vi.stubEnv("VERCEL_ENV", undefined);
    vi.stubEnv("EXTRA_ALLOWED_EMAILS", undefined);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("F21: returns a student with the moderator role", async () => {
    getSession.mockResolvedValue(sessionFor("202412345@post.au.dk", "moderator"));

    await expect(requireModerator()).resolves.toMatchObject({ id: "user-1", isModerator: true });
  });

  it("F21: gives a student who is not a moderator not found, so the page does not reveal itself", async () => {
    getSession.mockResolvedValue(sessionFor("202412345@post.au.dk"));

    await expect(requireModerator()).rejects.toThrow("not found");
  });

  it("F21: sends a visitor without a session to /login before checking the role", async () => {
    getSession.mockResolvedValue({ data: null, error: null });

    await expect(requireModerator()).rejects.toThrow("redirect to /login");
  });
});
