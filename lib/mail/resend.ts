import type { Mail } from "./help-given-mail";

// The sender of every mail the app sends. The same as the sign-in codes from Neon Auth,
// which Resend has verified for due.studyswap.dk. It is not a secret: it is in every
// mail. There is no reply address: the domain has no mailbox, and an answer belongs in
// StudySwap, not in someone's inbox. See docs/mail.md.
const SENDER = "StudySwap <noreply@due.studyswap.dk>";

const RESEND_URL = "https://api.resend.com/emails";

// A mail is sent after the response, so a slow Resend must not keep the function
// running for long.
const TIMEOUT_MS = 10_000;

// NF1: a code, not a text. "notConfigured" is the normal case locally and on the
// previews of pull requests, where RESEND_API_KEY is not set.
export type SendMailResult =
  | { ok: true; id: string }
  | { ok: false; code: "notConfigured" | "failed" };

// NF5.2: sends one mail through Resend's API. One POST, so no SDK. Resend sends the HTML
// and the text as multipart/alternative. The idempotency key makes Resend send a mail
// only once in 24 hours, even if the call is repeated. The receiver's address is never
// logged.
export async function sendMail(
  to: string,
  mail: Mail,
  idempotencyKey: string,
): Promise<SendMailResult> {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    console.info("RESEND_API_KEY is not set, so the mail was not sent.");
    return { ok: false, code: "notConfigured" };
  }

  let response: Response;
  try {
    response = await fetch(RESEND_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
        "Idempotency-Key": idempotencyKey,
        "User-Agent": "studyswap",
      },
      body: JSON.stringify({
        from: SENDER,
        to: [to],
        subject: mail.subject,
        html: mail.html,
        text: mail.text,
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (error) {
    console.error("Could not reach Resend:", error);
    return { ok: false, code: "failed" };
  }

  if (!response.ok) {
    console.error(`Resend refused the mail with status ${response.status}.`);
    return { ok: false, code: "failed" };
  }
  const body = (await response.json()) as { id?: string };
  return { ok: true, id: body.id ?? "" };
}
