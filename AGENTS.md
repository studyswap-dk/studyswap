<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# StudySwap

A web app where students exchange help with each other and pay with points instead of money. Semester project at Aarhus University, group 2.

## Where the requirements and design live

The report is written in Danish in Overleaf and copied to the private GitHub repository `studyswap-dk/rapport`. Read it there when a task touches requirements or design; do not guess them, and do not clone the repository.

Read a single file with the GitHub CLI:

```bash
gh api repos/studyswap-dk/rapport/contents/bilag/kravspecifikation.tex -H "Accept: application/vnd.github.raw"
```

In VS Code, the GitHub MCP server can read the same files. If neither `gh` nor the GitHub MCP server is available, ask the user to install `gh` and run `gh auth login`, as described in the README.

| What | Where in `studyswap-dk/rapport` |
|---|---|
| Requirements: user stories F1 and up, non-functional requirements NF1 and up, MoSCoW priorities, domain model | `bilag/kravspecifikation.tex` |
| Architecture, ER diagram, the two database schemas | `content/chapters/architecture.tex` |
| Design, enums, the point ledger, agreement states | `content/chapters/design.tex` |

Refer to requirements by their number, for example "F12", in code comments, tests and pull requests.

## Domain terms

The report uses Danish terms, the code uses English ones. The ER diagram in the report decides the names of tables, columns and enum values: `assets/figures/er-diagram.drawio`, described in `content/chapters/architecture.tex` and `content/chapters/design.tex` in `studyswap-dk/rapport`. Where the domain model and the ER diagram use different names, the ER diagram wins.

Use exactly the words below in code, file names, URLs, UI text, tests and comments. Do not introduce a synonym. If a concept is missing, add it here in the same pull request that introduces it.

**People and roles**

| Danish | Code | Note |
|---|---|---|
| studerende | `user` | A row in `neon_auth.user` |
| moderator | `moderator` | A student with extended rights: the role `moderator` in Neon Auth, read from the session as `user.isModerator`. `requireModerator()` guards the moderation pages. Set with Neon's API, see `docs/login-and-authentication.md` |
| ejer (af et opslag) | `author`, `authorId` | Never `owner` or `seller` |
| forespørger | `proposer`, `proposerId` | The student who sent a proposal |
| hjælper, modtager | `helper`, `receiver` | The two parties of an agreement |
| afsender (af en besked) | `sender`, `senderId` | Only for messages |
| den anden studerende i en samtale | `participant`, `participantId` | The student who writes to the author of a post. Never the author |

**Things**

| Danish | Code | Note |
|---|---|---|
| opslag | `post` | Never `listing` |
| tag | `tag`, `postTag` | |
| profil, uddannelse | `profile`, `programme` | `profile.programme` stores a key from `domain/programmes.ts`, never the name. Show it with `programmeLabel()` |
| forespørgsel | `proposal` | |
| aftale | `agreement` | |
| igangværende aftale | running agreement, `isAgreementRunning`, `hasRunningAgreement` | An agreement that is `accepted` or `disputed`, see `RUNNING_AGREEMENT_STATUSES` in `domain/agreement.ts` |
| samtale | `conversation` | One per post per student who writes to its author. It continues through the proposal and the agreement |
| besked | `message`, `body` | |
| pointkonto | `pointAccount` | |
| saldo, reserveret, til rådighed | `balance`, `reserved`, `available` | Available is balance minus reserved |
| postering | `pointTransaction` | Never `posting`. One that is not saved yet is a `NewPointTransaction` |
| indsigelse | `dispute` | |
| vurdering | `review`, `reviewer`, `reviewee`, `score` | |
| rapportering | `report`, `reporter` | |

**States**

| Enum | Values | Danish |
|---|---|---|
| `postType` | `seeking`, `offering` | søger hjælp, tilbyder hjælp |
| `postStatus` | `open`, `closed`, `removed` | åbent, lukket, fjernet |
| `proposalStatus` | `pending`, `accepted`, `declined`, `withdrawn` | afventer, accepteret, afvist, trukket tilbage |
| `agreementStatus` | `accepted`, `completed`, `cancelled`, `expired`, `disputed` | indgået, udført, annulleret, udløbet, under indsigelse |
| `disputeStatus` | `open`, `upheld`, `rejected` | afventer, medhold, afvist |
| `transactionType` | `initial`, `release` | startsaldo, frigivelse |
| `reportStatus` | `open`, `resolved`, `dismissed` | afventer, behandlet, afvist |

A proposal is `declined`, a dispute is `rejected` and a report is `dismissed`. The words are different on purpose.

**Actions**

| Danish | Code |
|---|---|
| sende, trække tilbage, acceptere, afvise en forespørgsel | `send`, `withdraw`, `accept`, `decline` |
| modtageren bekræfter, at hjælpen er givet | `confirm` |
| hjælperen melder, at hjælpen er givet | `markDone` |
| annullere en aftale | `cancel` |
| aftalen udløber | `expire` |
| pointene frigives automatisk | `autoRelease` |
| gøre indsigelse, afgøre en indsigelse | `dispute`, `resolveDispute`. The moderator gives `upholdDispute` (medhold) or `rejectDispute` (afvist), and the decision is the `outcome`, `upheld` or `rejected` |
| rapportere et opslag | `report` |
| ejeren fjerner sit eget opslag | `close`. The post becomes `closed`, never `removed`, so it is not confused with a moderator's removal. A closed post cannot be opened again |
| moderatoren fjerner et opslag, afviser rapporteringerne | `remove`, `dismiss`. An agreement on a removed post is cancelled with the action `removePost` |

**Naming rules**

- An id of a person is the role plus `Id`: `authorId`, `proposerId`, `helperId`, `receiverId`
- A point in time ends in `At`: `createdAt`, `decidedAt`, `expiresAt`, `helperConfirmedAt`
- The rules in `domain/` speak about users, so they use `userId`. The database code maps a user to a `pointAccount`
- Test names are in English, with the requirement number first, for example "F15: the receiver cannot dispute once the 24 hours have passed"

## Commands

Use pnpm only, never npm or yarn. The pnpm version comes from `packageManager` in `package.json`.

| Command | Use |
|---|---|
| `pnpm run dev` | Development server |
| `pnpm run lint` | Oxlint |
| `pnpm run format` | Oxfmt, also sorts Tailwind classes |
| `pnpm run typecheck` | TypeScript |
| `pnpm run test` | Vitest |
| `pnpm run test:integration` | Integration tests against PostgreSQL in Docker, see `docs/integration-tests.md` |
| `pnpm run test:coverage` | The unit tests with coverage. Fails if `domain/` or `app/actions/` falls below 95 %, see `docs/test-metrics.md` |
| `pnpm run test:mutation` | Mutation testing of `domain/` with Stryker. Takes minutes, run by hand, locally or with the workflow `Mutation test` from the Actions tab, see `docs/test-metrics.md` |
| `pnpm run db:generate --name <name>` | New migration from `db/schema.ts` |
| `pnpm run db:migrate` | Run migrations against the database in `.env.local` |
| `pnpm run skills:sync` | Copy `.agents/skills` to `.claude/skills` |

Before a task is done, run `lint`, `format`, `typecheck` and `test`, and `test:integration` when the task changes `lib/`, `db/` or `drizzle/`. CI runs the same checks, with `test:coverage` in place of `test`, plus `format:check`, `skills:check` and `build`, on every pull request, and the integration tests in a separate job, `integration`. A new rule in `domain/` or a new Server Action needs tests, or the coverage floor fails.

## Project structure

| Path | Contents |
|---|---|
| `app/` | Routes. Pages in `app/(dashboard)/` share the layout with navigation |
| `app/actions/` | Server Actions |
| `components/ui/` | shadcn/ui components on Base UI. Add new ones with `pnpm exec shadcn add <name>`. The shadcn MCP server suggests `pnpm dlx shadcn@latest add`; use `pnpm exec shadcn add` instead, so the version locked in `package.json` is used |
| `components/<feature>/` | Components for one feature |
| `domain/` | Business rules as pure TypeScript, with tests next to the code as `*.test.ts` |
| `lib/` | Server-side helpers and database queries, plus small pure helpers that client components may import too, such as `utils.ts` and `dates.ts` |
| `lib/texts/` | The texts for the codes from `domain/` and `lib/`, one file per language |
| `db/schema.ts` | Our own tables |
| `db/neon-auth.ts`, `db/neon-auth-relations.ts` | Generated by `drizzle-kit pull` from Neon's `neon_auth` schema |
| `drizzle/` | Generated migrations and snapshots |
| `test/integration/` | Setup and helpers for the integration tests. The tests themselves are `*.integration.test.ts` next to the code in `lib/` |

## Rules

**Business rules**
- Put rules about what is allowed in `domain/`, not in components or Server Actions. Code in `domain/` must not import the database, React or Next.js, so it can be tested without setup and imported by both server and client code
- Write Vitest tests for every rule, including the boundaries
- A function in `lib/` that changes points, or that two requests can run at the same time, gets an integration test against the database, see `docs/integration-tests.md`
- Time-based rules take the current time as a parameter, and are evaluated when the data is read. There are no background jobs
- A rule that refuses returns a code, such as `{ ok: false, code: "expired" }`, never a sentence. So do the functions in `lib/` and the Server Actions. The user interface turns the code into the text the student reads (NF1)

**Security**
- Server Actions and route handlers are public endpoints. Validate all input again on the server, and take the user's identity from the session, never from the request
- Call `requireStudent()` from `lib/current-user.ts` first in every Server Action and in every function in `lib/` that reads data for the signed-in student, and take the user from it. The dashboard layout and `proxy.ts` do not protect data: the layout does not run again on navigation, and the proxy does not check the student email. The one exception is `signOut()` in `app/actions/auth.ts`: it reads nothing and only ends the caller's own session, which must work even when the session cannot be checked
- A function in `lib/` either acts for the signed-in student and calls `requireStudent()` itself, like `getMyConversation` and `saveMyProfile`, or takes the user's id as a parameter, like `savePost`, `saveMessage` and `acceptProposal`, so the rules and transactions can be tested with any user. Pass such a function only an id that came from `requireStudent()` in the same request, in a Server Action, a page or a layout, never one from the request's input. Functions that are not for one student say so in a comment: `lookupCurrentUser` is only for the login page, and `checkAllPointAccounts` only for tests and manual checks
- Never put secrets in the repository. `.env.local` is ignored by Git, and the repository is public. Preview deployments are public too

**Database**
- Database queries belong in `lib/`. Server Actions and pages call functions there and never import `db` themselves
- Change the schema only in `db/schema.ts`, then run `pnpm run db:generate --name <name>`. Never edit files in `drizzle/` or `db/neon-auth*.ts` by hand, and never format them
- The `neon_auth` schema belongs to Neon. Read it and reference `neon_auth.user`, but never create, change or migrate anything in it
- Work against your own Neon branch, never against `production`
- The Neon project is `studyswap`, project ID `autumn-heart-54862693`. Pass it to the Neon MCP server instead of searching for it

**Login**
- Login uses Neon Auth, which is managed Better Auth, through `@neondatabase/auth`, with a one-time code sent by email and no passwords
- Neon Auth sends the login emails itself. The app never sends them. The app sends one mail of its own, to the receiver when the helper marks the help as given (NF5.2), through Resend's API with `RESEND_API_KEY`, see `docs/mail.md`
- Only student addresses of the form `<student number>@post.au.dk` may sign up. On `dev.studyswap.dk`, the addresses in `EXTRA_ALLOWED_EMAILS` may too, never in production. Check addresses with `normalizeSignInEmail()` from `lib/auth/allowed-email.ts`, never with `normalizeStudentEmail()` directly. See `docs/login-and-authentication.md`

**Test data**
- Never use a real student number or a real person's email address in code, tests, docs or examples. Use only the addresses below, each for the case it stands for, so a reader knows what a test checks from the address alone

| Address | Stands for |
|---|---|
| `202412345@post.au.dk` | The student. A valid address, used wherever a test or example needs one |
| `202412346@post.au.dk` | Another student, when a test needs two |
| `au123456@uni.au.dk` | The same student by AU ID at uni.au.dk, which every student also has |
| `202412345@au.dk` | A student number at the wrong AU domain |
| `student@post.au.dk` | An address at post.au.dk without a student number |
| `202412abc@post.au.dk` | A student number with letters in it |
| `s202412345@post.au.dk` | A student number with a letter in front of it |
| `student@example.com` | An address outside AU |
| `202412345@post.au.dk.example.com` | A domain that only starts like AU's |
| `student@example.com.example.com` | A domain that only starts like an extra address |
| `202412345@@post.au.dk` | A malformed address |
| `student@example.com student@example.com` | Two addresses without a comma between them, in the list of extra addresses |

**User interface**
- UI text is in English
- Use the components in `components/ui/` before writing new ones, and style with Tailwind classes and the theme tokens in `app/globals.css`. Do not add CSS modules or separate stylesheets, and do not hard-code colours, so light and dark themes keep working
- Show dates and times with the functions in `lib/dates.ts`, never with `toLocaleString()` or `Intl.DateTimeFormat` directly. The server runs in UTC, and students read Danish time
- The texts shown after an action, both refusals and confirmations, live in `lib/texts/en.ts`, with a text for every code. Components read them with `useTexts()` from `components/texts/texts-provider.tsx`, never by importing a language file, so a second language only changes the root layout. Fill numbers into a text with `fill()` from `lib/texts/fill.ts`. Other UI text is still written in the components
- A form control is tied to its error and its description with `fieldIds()` from `components/ui/field.tsx`: the control gets `aria-invalid` and `aria-describedby`, and `FieldError` and `FieldDescription` get the ids, so a screen reader reads them when the control gets focus
- After an action, the page itself shows the result, from the server. A message in the `<output aria-live="polite">` under the buttons is shown only when the page does not show it: always for a refusal, and for a success where the card does not show the new state. Where it does, as on /agreements and /proposals, a success message is `sr-only`, so a screen reader still hears it and no one reads the same thing twice. Any `revalidatePath` in a Server Action draws the current page again, whatever the path, so a page cannot keep a card the server no longer sends by leaving out a path. On /moderation the lists are `StickyList` from `components/moderation/sticky-list.tsx`, which keeps a decided card until the page is loaded again: dimmed with `data-handled`, with the receipt where the moderator clicked, so the list does not jump under the mouse. A card the server no longer sends, but the moderator did not decide there, was decided elsewhere: `StickyList` tells its actions with `useDecidedElsewhere()`, and they dim it and show the refusal a click would give in place of the buttons
- An action that cannot be undone asks first, in place: the first press swaps the buttons for a red "Yes, ..." that says what happens and an outlined safe choice such as "Keep it", with a sentence below that explains the consequence. Use `useConfirmFocus()` from `components/confirm/use-confirm-focus.ts`, so focus moves to the safe choice and back, and point both buttons at the sentence with `aria-describedby`. When the answer comes, `useAnswerFocus()` moves focus to the card's title, which has the id from `cardTitleId()` and `tabIndex={-1}`, not to the `<output>`, so a screen reader does not read the answer twice. See `AgreementActions`, `ModerationActions`, `ClosePostButton` and `DisputeActions`
- A mail to a student is sent after the response with `after()` from `next/server`, only when the action succeeded, and never fails the action. Its words live in `lib/texts/en.ts` under `mail`, and every value a student wrote is escaped with `escapeHtml()` from `lib/mail/help-given-mail.ts` before it goes into the HTML. See `docs/mail.md`
- A page where the other student can change what is shown, such as a new message, proposal or agreement state, gets `<LiveUpdates />` from `components/live-updates/live-updates.tsx` once, so the change appears without reloading (NF5.1). Never write a second timer or call `router.refresh()` on a schedule anywhere else, and add the page to the table in `docs/live-updates.md`

**Git and pull requests**
- Branch from `dev`. Name branches `type/short-description` in lowercase, without æ, ø and å. Types: `feature`, `fix`, `chore`, `docs`, `ci`
- Everything goes through a pull request to `dev`. Open a draft pull request as soon as work starts
- Write commit messages in the imperative mood, saying what the commit changes
- When a pull request changes behaviour that `README.md`, `docs/` or a code comment describes, update them in the same pull request. Search for the names you changed or removed, so nothing still points at them
- Add dependencies with `pnpm add`, and say why in the pull request

## Agent setup

- Skills live in `.agents/skills/`, where Codex and Copilot read them. Claude Code reads a copy in `.claude/skills/`. Edit only `.agents/skills/`, then run `pnpm run skills:sync`. CI fails if the copy is out of date
- MCP servers are configured for Claude Code and Copilot CLI in `.mcp.json`, for VS Code with Copilot in `.vscode/mcp.json`, and for Codex in `.codex/config.toml`. Keep the three in line. The GitHub MCP server is in `.vscode/mcp.json` and built into Copilot CLI, because only there can it sign in without a personal token; the other agents use `gh`
- The Neon MCP server acts with the signed-in person's own Neon access. Never use it to change the `production` branch or the Neon Auth settings
- The next-devtools MCP server reads build errors, runtime errors, logs and routes from the running development server. When `pnpm run dev` is running, use it to find out what is wrong instead of guessing from the code
