# Login and authentication

StudySwap uses Neon Auth, which is managed Better Auth, through `@neondatabase/auth`. Students sign in with a one-time code sent to their AU student email. There are no passwords, and Neon Auth sends the email itself.

## How it works

1. The student enters their email on `/login`. Only `<student number>@post.au.dk` is accepted (F1). On `dev.studyswap.dk`, the addresses in `EXTRA_ALLOWED_EMAILS` are accepted too, see [Extra addresses on the development site](#extra-addresses-on-the-development-site)
2. The `loginAction` server action checks the address again on the server and asks Neon Auth to send a code
3. The student enters the code, and the same server action signs them in with Neon Auth. If the student is new, Neon Auth calls our `user.before_create` webhook first, which rejects any address that may not sign in on that site
4. Every Server Action and every data function in `lib/` gets the student from `requireStudent()`, which reads the session on the server and sends anyone without a student session to `/login`
5. At first login the dashboard layout sends the student to `/welcome`, where they enter their name and choose their programme before they can use the rest of the app. The name is saved in Neon Auth with `updateUser`, and the programme's key from `domain/programmes.ts` in our `profile` table, so its name can be corrected or translated without changing what is stored. The same form is on `/profile`. This is guidance, not access control (F1)

All of this runs on the server. The app talks to Neon Auth directly at `NEON_AUTH_BASE_URL` and has no browser client, so it has no `/api/auth` route of its own.

A session lasts 7 days: on `dev-morten` on 2 October 2026, `expiresAt` was exactly 7 days after `createdAt`. Within a session, the app trusts the signed session cookie for 5 minutes, Neon Auth's default `sessionDataTtl`, and then asks Neon Auth again. Whether a session is extended when it is used, as in Better Auth's defaults, has not been tested.

| File | Purpose |
|---|---|
| `domain/student-email.ts` | The rule for which addresses may sign up, and where the extra addresses count, with tests |
| `lib/auth/allowed-email.ts` | Reads `EXTRA_ALLOWED_EMAILS` and `VERCEL_ENV`, so `loginAction`, the webhook and `requireStudent()` use the same rule |
| `app/login/` | The login page and its server action |
| `app/api/webhooks/neon-auth/route.ts` | Verifies Neon Auth webhook signatures and rejects account creation for addresses that may not sign in (F1) |
| `lib/auth/neon-webhook.ts` | Checks the webhook signature against the branch's JWKS |
| `lib/auth/server.ts` | Creates the Neon Auth client and checks the environment variables |
| `lib/current-user.ts` | `requireStudent()`, the access check, and `getCurrentUser()` for the navigation |
| `domain/profile.ts`, `domain/programmes.ts` | The rules for the name and the fixed list of programmes, with tests |
| `lib/profile.ts`, `app/actions/profile.ts`, `app/welcome/` | Reads and saves the profile, and the setup page at first login |
| `proxy.ts` | Runs on every page, refreshes the session cookie, and sends users without a session to `/login` |
| `app/actions/auth.ts` | Signs out |

## Setup

Login needs two environment variables. Without them, login does not work, and every page under `/posts` fails.

| Variable | Purpose |
|---|---|
| `NEON_AUTH_BASE_URL` | Where Neon Auth for a given Neon branch lives |
| `NEON_AUTH_COOKIE_SECRET` | A secret only the server knows, used to sign the session cookie in the browser, so it cannot be changed. Neon never sees it |

**Locally, for testing:** put both in your own `.env.local`.

- `NEON_AUTH_BASE_URL`: the Auth URL for your own Neon branch, the same branch as `DATABASE_URL`, from the Neon Console under the branch's Auth settings
- `NEON_AUTH_COOKIE_SECRET`: make your own, for example with `node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"`. It is only used on your machine and is never shared

Localhost access must be switched on in Neon Auth for your branch; see [Neon Auth settings](#neon-auth-settings).

**Previews and production:** both variables are set in Vercel. Do not copy these values to your machine.

- `NEON_AUTH_BASE_URL` is set by the Neon integration, one per Neon branch, like `DATABASE_URL`. It is switched on in the Neon Console under the project's Vercel integration, Settings, where `NEON_AUTH_BASE_URL` is ticked under Neon Auth. Every new preview gets the address for its own branch, so the users are in the same database as the preview's data
- `NEON_AUTH_COOKIE_SECRET` is set by hand in the Vercel project's Environment Variables as type Secret, with one value for Production and another for Preview, so a cookie from a preview cannot be used in production

### Rejecting non-student signups

Neon Auth does not know the student email rule, and its endpoints can be called directly without going through StudySwap. The `user.before_create` webhook makes Neon Auth ask StudySwap before it creates a user, so the rule also holds for those direct calls. The handler verifies Neon's Ed25519 signature against the JWKS of the branch in `NEON_AUTH_BASE_URL` before it trusts the payload.

The webhook is set per Neon branch, and it must point at the deployment that uses the same branch:

| Neon branch | Webhook URL | State |
|---|---|---|
| `preview/dev` | `https://dev.studyswap.dk/api/webhooks/neon-auth` | On since 21 October 2026 |
| `production` | `https://studyswap.dk/api/webhooks/neon-auth` | On since 22 October 2026 |

To set it up on a branch:

1. Check that the deployed route answers. A POST without Neon's headers must return `401 Invalid webhook signature`, and so must a POST with all `x-neon-*` headers and a fake signature. The second one reaches the JWKS lookup, so `503` there means `NEON_AUTH_BASE_URL` is missing or Neon could not be reached. Do not switch the webhook on until both return `401`
2. In the Neon Console, open the branch's **Auth, Configuration, Webhooks**
3. Enable webhooks, set the URL, and subscribe to **`user.before_create` only**, with the default timeout of 5 seconds. Do not subscribe to Send OTP or Send Magic Link: they replace Neon's own email delivery, so no one would get a code
4. Check that an existing user can still sign in, that a non-student address is rejected with `NOT_STUDENT_EMAIL`, and that a new student can sign up

The webhook fails closed: if the route is down or answers wrongly, no new user can be created on that branch. Existing users can still sign in, because `user.before_create` only runs when a user is created. Neon requires a public HTTPS hostname, so `localhost` cannot be used; for local work, use an HTTPS tunnel and set it only on your own branch.

### Extra addresses on the development site

A few people without a student number may sign in on `dev.studyswap.dk`. The supervisor is the reason: decided by the group on 27 October 2026 (F1).

- Their addresses are in the environment variable `EXTRA_ALLOWED_EMAILS`, separated by commas, set in Vercel for Preview and only for the branch `dev`. They are real people's addresses, so they are never written in the repository or in a pull request
- The code only reads the list when `VERCEL_ENV` is `preview` or `development`. In production it is ignored, also if it is set there by mistake, and without `VERCEL_ENV` it is ignored too
- The same rule is checked in all three places: `loginAction`, the webhook and `requireStudent()`. An address that is removed from the list can no longer sign in or use the app, but its user stays in Neon Auth until it is deleted there
- It only works on `dev.studyswap.dk`, because a new user is only created if the branch's webhook answers yes. `preview/dev` has its own webhook to `dev.studyswap.dk`, see the table above. Every other branch, both a pull request's preview and a developer's own branch, is made from `production` and copies its webhook, so its Neon Auth asks `studyswap.dk`, where the list is ignored. On a pull request's preview the code is sent, but signing in fails with "Could not sign in", and the preview's log shows the refusal from `studyswap.dk` as a 403 with the webhook's own message. Checked 8 November 2026

## Neon Auth settings

Neon Auth is configured per Neon branch, in the Neon Console under the branch's Settings, Auth.

| Setting | Value | Why |
|---|---|---|
| Sign-up with Email | On | Sign-in with a code creates the user when the code is verified, so it follows this switch. With it off, a new address gets no code, see below |
| Sign-in with Email | Off | It is password sign-in. With it off, Neon Auth refuses both sign-up and sign-in with a password |
| Allow Localhost | On for development branches | Needed to sign in from `localhost` |
| Email provider | Custom SMTP: `smtp.resend.com`, port `465`, username `resend`, the Resend API key `neon-auth-smtp` as password, sender `noreply@due.studyswap.dk`, name `StudySwap` | Codes come from StudySwap's own domain. The app's own mail has a key of its own, see [Mail](mail.md) |
| Webhooks | `user.before_create` to the branch's own deployment | See [Rejecting non-student signups](#rejecting-non-student-signups) |

Sign-in with a code has no setting of its own in the console, but since November 2026 it follows Sign-up with Email: Neon's [Email OTP](https://neon.com/docs/auth/guides/plugins/email-otp) page says that sign-in with a code creates the account when the code is verified, so it follows the sign-up switch. With Sign-up with Email off, existing users still sign in, but a request for a code for an address without a user gets the same `200` as any other and no email is sent. The login page then asks for a code that never comes, and neither the app's log nor Resend shows anything. That is the first thing to check when a new student cannot sign in. The verification settings under Sign-up with Email apply to password sign-up, which Neon Auth refuses here, so they do not matter.

The Neon API shows the two switches as `email_password.allow_sign_up` (Sign-up with Email) and `email_password.enabled` (Sign-in with Email). Both `production` and `preview/dev` have `allow_sign_up: true` and `enabled: false` since 3 December 2026.

**A new branch copies the settings of its parent when it is created, but is not updated later.** Branches made from `production` on 23 September 2026, before the SMTP setup, still sent from Neon's shared address, `auth@mail.myneon.app`. In the same way, a branch made or reset from `production` before 3 December 2026 still has Sign-up with Email off, so only users who were copied with the data can sign in there. Reset from parent in the Neon Console copies both data and Auth settings from the parent; it replaces the branch's data, including its users. **After a reset of `preview/dev`, set its webhook URL back to `dev.studyswap.dk`**, because the reset copies the webhook settings of `production`.

## Moderators

A moderator is a student with the role `moderator` in Neon Auth (F16, F21, F22). The role comes with the session like the name and the email, so `requireStudent()` returns it as `user.isModerator`, and the moderation pages call `requireModerator()`. No extra database lookup is made. A role that is set or taken away takes effect when `session_data` is renewed, within five minutes, or at once after signing out and in.

**Set the role with Neon's API, one branch at a time.** Find the user's id with a read-only query in the branch's SQL Editor, then:

```
PUT https://console.neon.tech/api/v2/projects/{project_id}/branches/{branch_id}/auth/users/{auth_user_id}/role
{"roles": ["moderator"]}
```

`{"roles": ["user"]}` takes it away again. The request needs a Neon API key; use a project-scoped key from the organization's settings, not a personal one. Tested 16 November 2026 on `preview/dev`: Neon accepted the role, and `user.role` in `session_data` said `moderator` after it was renewed.

- **Do not use Make admin** in the Neon Console. It gives the role `admin`, and a Better Auth admin can call Neon Auth's admin endpoints directly with their own session: list every user, ban users, change roles and sign in as someone else
- **Do not edit the role in the table.** It is the same column, but it skips Neon Auth, does not update `updatedAt` and accepts any text
- On `production`, a person does it, never an agent, see AGENTS.md

## Rules

- Take the user's identity from the session, never from the request. Call `requireStudent()` first in every Server Action and in every function in `lib/` that reads data for the signed-in student. Hiding a button or redirecting is not access control
- The proxy covers every page except static files and the webhook route, so new pages get a session check without changes to `proxy.ts`. It only checks that there is a session, not that the address is a student address, so it does not replace `requireStudent()`
- **A webhook that writes anything must point at the deployment that uses the same Neon branch, and must check that the event belongs to that branch.** The signature does not tell branches apart, see below. Today the webhook only answers yes or no, so this does not apply yet

## Known limitations

- **Neon Auth can still send a code to any address.** The webhook stops account creation, not the email. Anyone can ask a branch's Neon Auth directly to send a code from `noreply@due.studyswap.dk` to an address of their choice. It gives no access, because no user is created, but it can be used to send unwanted mail in StudySwap's name. Closing it would mean subscribing to Send OTP and sending the email ourselves, which would make every sign-in depend on our own code. Not done on purpose (F1)
- **Branches made from `production` share its signing key.** The JWKS key is stored in `neon_auth.jwks` and copied with the data when a branch is created or reset. Checked 21 October 2026: `production` and `preview/dev` serve the same key. A webhook signed by one branch is therefore accepted by the other, and the same would hold for Neon Auth JWTs, which the app does not use. The private key is in every copy of `production`, so it is no more secret than the least protected copy
- **Sign-in with a password is switched off in Neon Auth, and Sign-up with Email is on**, because the app only uses email codes and a new student must be able to get one. Tested 3 December 2026 with direct calls to the Neon Auth of `preview/dev`: `sign-up/email` answers `400 EMAIL_PASSWORD_SIGN_UP_DISABLED`, also for an address that may sign in, and `sign-in/email` answers `400 EMAIL_PASSWORD_DISABLED`. No user was created, and no user has a password
- **Neon Auth can change how the settings work without notice.** Tested 2 October 2026 on `dev-morten`: with both email settings switched off, new users could still sign up with a code, and the last one did so in `production` on 2 November. On 3 December 2026 a new student got no code on `preview/dev` with the same settings. The change is described on Neon's Email OTP page, updated 30 November 2026, and is not in Neon's changelog. Our tests cannot catch this, because they do not run against Neon Auth, so after a problem with sign-in, check the settings against Neon's documentation before the code
- **Changing email is switched off in Neon Auth.** Tested 2 October 2026: Neon Auth's `change-email` endpoint returns `CHANGE_EMAIL_DISABLED`. If it were on, a user could switch to another student's address and get past the student email rule
