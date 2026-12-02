import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { runAgreementAction } from "@/lib/agreements";
import { resetDatabase } from "@/test/integration/database";
import { createAgreement, NOW } from "@/test/integration/fixtures";
import { student } from "@/test/integration/test-users";

import { sendHelpGivenMail } from "./help-given";
import { sendMail } from "./resend";

// Resend is not called from the tests: only what would be sent, and to whom, is checked.
vi.mock("./resend", () => ({
  sendMail: vi.fn<typeof import("./resend").sendMail>(async () => ({ ok: true, id: "email-id" })),
}));

describe("sendHelpGivenMail against the database", () => {
  beforeEach(async () => {
    await resetDatabase();
    vi.stubEnv("APP_URL", "https://dev.studyswap.dk");
    vi.mocked(sendMail).mockClear();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("NF5.2: mails the receiver once the helper has marked the help as given", async () => {
    const { agreementId, helperId } = await createAgreement();
    await runAgreementAction(agreementId, { kind: "markDone" }, helperId, NOW);

    expect(await sendHelpGivenMail(agreementId)).toEqual({ ok: true, id: "email-id" });

    expect(sendMail).toHaveBeenCalledOnce();
    const [to, mail, key] = vi.mocked(sendMail).mock.calls[0];
    // createAgreement makes the student the receiver and the other student the helper.
    expect(to).toBe(student.email);
    expect(mail.text).toContain(`Hello ${student.name},`);
    expect(mail.text).toContain("Test Student Two has marked the help on");
    expect(mail.text).toContain("https://dev.studyswap.dk/agreements");
    expect(key).toBe(`help-given/${agreementId}`);
  });

  it("NF5.2: sends nothing when the help has not been marked as given", async () => {
    const { agreementId } = await createAgreement();

    expect(await sendHelpGivenMail(agreementId)).toEqual({ ok: false, code: "notMarkedDone" });
    expect(sendMail).not.toHaveBeenCalled();
  });

  it("NF5.2: sends nothing when the receiver confirmed before the mail went out", async () => {
    const { agreementId, helperId, receiverId } = await createAgreement();
    await runAgreementAction(agreementId, { kind: "markDone" }, helperId, NOW);
    await runAgreementAction(agreementId, { kind: "confirm" }, receiverId, NOW);

    expect(await sendHelpGivenMail(agreementId)).toEqual({ ok: false, code: "notMarkedDone" });
    expect(sendMail).not.toHaveBeenCalled();
  });

  it("NF5.2: sends nothing for an agreement that does not exist", async () => {
    expect(await sendHelpGivenMail("00000000-0000-4000-8000-0000000000ff")).toEqual({
      ok: false,
      code: "notFound",
    });
    expect(sendMail).not.toHaveBeenCalled();
  });

  it("NF5.2: sends nothing when APP_URL is not set, as locally and on previews", async () => {
    vi.spyOn(console, "info").mockImplementation(() => {});
    vi.stubEnv("APP_URL", "");
    const { agreementId, helperId } = await createAgreement();
    await runAgreementAction(agreementId, { kind: "markDone" }, helperId, NOW);

    expect(await sendHelpGivenMail(agreementId)).toEqual({ ok: false, code: "notConfigured" });
    expect(sendMail).not.toHaveBeenCalled();
  });
});
