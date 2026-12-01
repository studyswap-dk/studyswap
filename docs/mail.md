# Mail

The app sends one mail itself: to the receiver of an agreement when the helper marks the help as given (NF5.2). The receiver can then confirm, or dispute before the points are released automatically 24 hours later (F13, F15). No other action sends a mail. The sign-in codes are sent by Neon Auth, not by the app, see [Login and authentication](login-and-authentication.md).

## How it works

1. The helper clicks "Mark help as given". `markAgreementDone` in `app/actions/agreements.ts` runs the action as before.
2. Only if the action succeeded, it schedules `sendHelpGivenMail` with `after()` from `next/server`, so it runs once the response has been sent. The helper does not wait for Resend, and a mail that fails changes nothing the helper sees. On Vercel, `after()` keeps the function alive until the mail is sent.
3. `sendHelpGivenMail` in `lib/mail/help-given.ts` reads the agreement again, with the post title, both names and the receiver's address from `neon_auth.user`. If the agreement has ended in the meantime, for example because the receiver confirmed at once, it sends nothing.
4. `helpGivenMail` in `lib/mail/help-given-mail.ts` builds the subject, the HTML and the text. `sendMail` in `lib/mail/resend.ts` posts them to Resend.

`markDone` succeeds only once per agreement, so there is one mail per agreement. The idempotency key `help-given/<agreement id>` also keeps Resend from sending it twice if the call is ever repeated.

## The mail

| | |
|---|---|
| From | `StudySwap <noreply@due.studyswap.dk>`, the same sender as the sign-in codes |
| Reply address | None. The domain has no mailbox, and an answer such as "the help was never given" belongs in a dispute that a moderator sees, not in someone's inbox. The mail says so |
| Subject | "The help on your agreement has been marked as given". Only our own words: a subject is a header, and a name or a title from a student does not belong in one |
| Content | HTML and plain text, sent as `multipart/alternative` like the sign-in codes. The HTML copies the card, colours and font of the sign-in code mail from Neon Auth, with a button to `/agreements` in the blue of the logo |
| Words | `mail.helpGiven` in `lib/texts/en.ts`, so a second language is one file |

The deadline in the mail comes from `autoReleaseAt()` in `domain/agreement.ts`, the same function the page and the automatic release use, shown in Danish time with `formatDateTime()`. Names and titles are escaped in the HTML with `escapeHtml()` and put on one line, so a student cannot add markup, links or lines of their own to a mail from our domain.

## Resend: API, not SMTP

The app uses Resend's HTTP API: one `POST` to `https://api.resend.com/emails` with `fetch`, so there is no SDK and no SMTP library. A serverless function lives only while it answers, which suits one HTTPS request better than an SMTP session, and the API takes an idempotency key and answers with a status code.

Neon Auth sends the sign-in codes over SMTP, because a custom SMTP provider is the only way Neon Auth can send from our own domain. For the receiver the two are the same: both go out through Resend from `due.studyswap.dk`, signed with the same DKIM key.

| | Sign-in codes | The help-given mail |
|---|---|---|
| Sent by | Neon Auth | The app |
| Way into Resend | SMTP, `smtp.resend.com` port 465 | HTTPS, Resend's API |
| API key in Resend | `neon-auth-smtp`, kept in Neon Auth's settings | `studyswap-app`, kept in Vercel as `RESEND_API_KEY` |

The two keys are separate, so either can be revoked without the other. Both have Sending access only, locked to `due.studyswap.dk`. The Resend account is Morten's.

## Environment variables

| Variable | Type in Vercel | Set for | Value |
|---|---|---|---|
| `RESEND_API_KEY` | Secret | Production, and Preview on the Git branch `dev` only | The key `studyswap-app` |
| `APP_URL` | Config | Production, and Preview on the Git branch `dev` only | `https://studyswap.dk` and `https://dev.studyswap.dk` |

`APP_URL` gives the link in the mail. It is not taken from the request's `Host` header, because then the student who clicks would decide what the link in a mail to another student says.

Without either variable the app sends nothing and logs one line, "RESEND_API_KEY is not set" or "APP_URL is not set". That is the normal case locally and on the previews of pull requests: code that has not been reviewed cannot send mail, and the public preview addresses cannot be used to send it. Never set the two for all previews.

## Testing

The unit tests and the integration test never call Resend:

| Test | What it checks |
|---|---|
| `lib/mail/help-given-mail.test.ts` | The content, the deadline in Danish time also across the end of summer time, the link, and that HTML in a name or a title is shown as text |
| `lib/mail/resend.test.ts` | The request to Resend, that nothing is sent without a key, and that a refusal or a network error becomes `failed` without the receiver's address in the log |
| `lib/mail/help-given.integration.test.ts` | That the mail goes to the receiver's address from `neon_auth.user`, and that nothing is sent before the help is marked as given or after the agreement has ended |
| `app/actions/agreements.test.ts` | That the mail is sent after the response and only when `markDone` succeeded |

A real mail can only be tested on `dev.studyswap.dk`, where the variables are set and a student can sign in with two addresses, see `EXTRA_ALLOWED_EMAILS` in [Login and authentication](login-and-authentication.md). Let one be the helper who marks the help as given and the other the receiver who gets the mail, and check that it lands in the inbox and not as junk, and that the button opens `/agreements`.
