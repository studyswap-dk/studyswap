# Live updates

When one student acts, the other student sees it without reloading the page. NF5 names the actions: sending, accepting or declining a proposal, and marking the help done or confirming it. NF5.1 sets the limit at 10 seconds. New messages in a conversation (F10) arrive the same way. The app does this by asking the server again every 5 seconds on the pages where the other student can change what is shown.

## How it works

`useLiveUpdates()` in `components/live-updates/use-live-updates.ts` calls `router.refresh()` every 5 seconds while the tab is visible, and once more when the student comes back to the tab. `router.refresh()` renders the page on the server again, so the changes arrive as props from the same functions in `lib/` as on the first load, through the same checks. There is no API route and no `fetch` in the browser. What the student is typing, and where they have scrolled, is kept.

A tab in the background does not ask the server. 5 seconds leaves room inside the 10 seconds of NF5.1 for a slow call, such as the first one after the database has slept.

`<LiveUpdates />` in `components/live-updates/live-updates.tsx` puts the hook on a page. It renders nothing. Server Components cannot call a hook, so a page uses the component.

## Where it is used

Once per page, and only where the other student can change what the page shows. A page with two would ask the server twice.

| Page | Who | What can change |
|---|---|---|
| `/conversations` | Any student | New messages in any of their conversations (F10) |
| `/posts/[postId]`, in the layout | The author | The list of conversations and the open conversation (F10) |
| `/posts/[postId]` | Anyone but the author, once their conversation has started, with their first message or a proposal | New messages from the author (F10), also the first message in a conversation a proposal started. Before that nothing can arrive, because only they can start the conversation, so a student who only reads a post does not ask the server |
| `/posts/[postId]/conversations/[participantId]` | The participant, once the conversation has started | New messages from the author. For the author, the layout does it |
| `/proposals` | Any student | A proposal arrives, or is accepted, declined or withdrawn (F8, F9) |
| `/agreements` | Any student | The other party marks the help done, confirms, cancels or disputes (F11 to F15). An agreement that expires or is released automatically also changes, because the rules are evaluated when the data is read |
| `/posts` | A student with an open post of their own, see `hasListedPost()` | A proposal arrives or is withdrawn, so the number at Proposals and the badge on the post change (F9). New posts from others appear too, because the whole page is drawn again. A student without an open post cannot get a proposal, so the page does not ask the server |

A new page where the other student can change what is shown gets `<LiveUpdates />`, and a row in this table.

The number of proposals waiting for an answer, at Proposals in the navigation, is in the dashboard layout (F9). A refresh renders the layout too, so on these pages the number follows when a proposal arrives. A link to another page does not render the layout again, so on a page without `<LiveUpdates />`, such as `/points`, the number is from the last page load, action or refresh.

## What it costs

Every refresh renders the whole route on the server again, including the navigation, so each open tab makes a few queries to Neon every 5 seconds. That is the price of not having Realtime yet.

A refresh also clears the client cache, so Next.js prefetches every link on the page again. On a page with the navigation that is about eight requests every 5 seconds: one with the page, about 6 KB on `/proposals`, and one of about 1 KB for each link. The small ones hold no page data, because the app has no `loading.js` and Next.js then prefetches only the shared part of a dynamic route, see `prefetch` in the documentation of `<Link>`. They are still a function call each at Vercel. Measured on the preview of PR #80, 1 December 2026.

On `/posts` the title of every card and the page numbers are links, so a refresh would prefetch up to eight posts and the pages again. Those links have `prefetch={false}`, which in the App Router turns off prefetching both when a link comes into view and on hover. Without `loading.js` the prefetch holds no page data anyway, so following a link should not be noticeably slower. A refresh on `/posts` then makes about eight requests, as on `/proposals`: one with the page and one for each link in the navigation, and none for the cards. Measured on the preview of PR #83, 2 December 2026: 24 requests in three refreshes.

`/agreements` calls `settleOverdueAgreements()` before it reads the list, because agreements expire and release their points when the data is read, not in a background job. A refresh calls it too. When nothing is overdue, it is one `SELECT` and writes nothing. When something is, it reads each agreement again under lock in `runAgreementAction()`, so the two parties' tabs can refresh at the same moment without settling it twice, see the test in `lib/agreements.integration.test.ts` where the helper and the receiver settle at once.

A page that could not load its data shows that it is unavailable. The next refresh tries again, so the page comes back by itself when the database answers, for example after it has slept.

## Neon Realtime

`useLiveUpdates()` is the only place that decides how changes arrive. Neon Realtime, which is in beta, is not used yet: nothing reads `NEON_REALTIME_URL` or `NEON_REALTIME_SECRET`, so setting them changes nothing today. The plan is that the server sends a signal without any content when something is saved, and the hook calls `router.refresh()` on it instead of every 5 seconds, so the data are still read through the same checks. The Neon integration in Vercel does not set the variables, so they must then be set by hand, for Production and for Preview on the Git branch `dev` only, never for all previews, because each preview has its own Neon branch. Previews without them go on asking every 5 seconds.

## Testing locally

Start the development server with `pnpm run dev` and sign in as two students in separate browser profiles. As the first, create a post and open `/proposals`. As the second, send a proposal on that post. The proposal appears for the first within 5 seconds without reloading. The same goes for `/agreements` when the helper marks the help done.
