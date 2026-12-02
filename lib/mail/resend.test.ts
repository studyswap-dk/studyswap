import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { Mail } from "./help-given-mail";
import { sendMail } from "./resend";

const mail: Mail = { subject: "Subject", html: "<p>Body</p>", text: "Body" };
const TO = "202412345@post.au.dk";

function stubFetch(response: Response | Error) {
  const fetch = vi.fn<(url: string, init: RequestInit) => Promise<Response>>(async () => {
    if (response instanceof Error) throw response;
    return response;
  });
  vi.stubGlobal("fetch", fetch);
  return fetch;
}

describe("sendMail", () => {
  beforeEach(() => {
    vi.stubEnv("RESEND_API_KEY", "re_test_key");
    vi.spyOn(console, "info").mockImplementation(() => {});
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("NF5.2: sends nothing when RESEND_API_KEY is not set, as locally and on previews", async () => {
    vi.stubEnv("RESEND_API_KEY", "");
    const fetch = stubFetch(Response.json({ id: "x" }));

    expect(await sendMail(TO, mail, "key")).toEqual({ ok: false, code: "notConfigured" });
    expect(fetch).not.toHaveBeenCalled();
  });

  it("NF5.2: posts the mail to Resend from the sender of the sign-in codes, with no reply address", async () => {
    const fetch = stubFetch(Response.json({ id: "email-id" }));

    expect(await sendMail(TO, mail, "help-given/1")).toEqual({ ok: true, id: "email-id" });

    const [url, init] = fetch.mock.calls[0];
    expect(url).toBe("https://api.resend.com/emails");
    expect(init.method).toBe("POST");
    expect(init.headers).toMatchObject({
      Authorization: "Bearer re_test_key",
      "Content-Type": "application/json",
      "Idempotency-Key": "help-given/1",
    });
    expect(JSON.parse(init.body as string)).toEqual({
      from: "StudySwap <noreply@due.studyswap.dk>",
      to: [TO],
      subject: "Subject",
      html: "<p>Body</p>",
      text: "Body",
    });
  });

  it("NF5.2: reports a refusal from Resend as failed, without the receiver's address in the log", async () => {
    stubFetch(new Response("{}", { status: 422 }));

    expect(await sendMail(TO, mail, "key")).toEqual({ ok: false, code: "failed" });
    expect(console.error).toHaveBeenCalledWith("Resend refused the mail with status 422.");
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain(TO);
  });

  it("NF5.2: reports a network error or a timeout as failed instead of throwing", async () => {
    stubFetch(new Error("network down"));

    expect(await sendMail(TO, mail, "key")).toEqual({ ok: false, code: "failed" });
  });
});
