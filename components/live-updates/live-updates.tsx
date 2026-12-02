"use client";

import { useLiveUpdates } from "./use-live-updates";

// F10, NF5.1: put on a page once, where the other student can change what it shows, so
// it stays up to date. It renders nothing. A page has at most one, so the server is not
// asked twice. Where it is used, and why, is in docs/live-updates.md:
// - /conversations always
// - a post, for its author, in the layout, so the list and the open conversation both
//   follow
// - a post, for anyone else, in the page, once their conversation has started, with
//   their first message or a proposal. Before that nothing can arrive, because only
//   they can start it, so a student who only reads a post does not ask the server every
//   few seconds
// - /proposals, where a proposal can arrive, be accepted, declined or withdrawn (F8, F9)
// - /agreements, where the other party can mark the help done, confirm, cancel or
//   dispute (F11 to F15)
// - /posts, for a student with an open post of their own, where a proposal can arrive,
//   so the number at Proposals and the badge on the post follow (F9)
export function LiveUpdates() {
  useLiveUpdates();
  return null;
}
