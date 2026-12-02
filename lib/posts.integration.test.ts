import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { db } from "@/db";
import { post, proposal } from "@/db/schema";
import { INITIAL_POINTS } from "@/domain/point-account";
import { ensurePointAccount } from "@/lib/point-account";
import { closePost, getPosts, hasListedPost, savePost } from "@/lib/posts";
import type { PostSearch } from "@/lib/post-search";
import { acceptProposal, sendProposal } from "@/lib/proposals";
import { resetDatabase } from "@/test/integration/database";
import {
  createPost,
  expectPointsConsistent,
  hoursAfter,
  NOW,
  readAccount,
  readAgreement,
} from "@/test/integration/fixtures";
import { otherStudent, student } from "@/test/integration/test-users";

// The student is the author of the post in every test, and the other student sends the
// proposals.

async function readPostStatus(postId: string) {
  const [found] = await db.select({ status: post.status }).from(post).where(eq(post.id, postId));
  return found.status;
}

async function readProposals(postId: string) {
  return db
    .select({ status: proposal.status, decidedAt: proposal.decidedAt })
    .from(proposal)
    .where(eq(proposal.postId, postId))
    .orderBy(proposal.createdAt);
}

async function sendOrThrow(postId: string, now: Date) {
  const sent = await sendProposal(postId, otherStudent.id, now);
  if (!sent.ok) throw new Error(`The proposal was refused: ${sent.code}`);
  return sent.proposalId;
}

describe("closing a post against the database", () => {
  beforeEach(async () => {
    await resetDatabase();
    await ensurePointAccount(student.id);
    await ensurePointAccount(otherStudent.id);
  });
  afterEach(expectPointsConsistent);

  it("F7: closing declines the waiting proposals, and a running agreement goes on", async () => {
    // An offering post stays open after an accept, so it can have an agreement and a
    // new proposal waiting at the same time.
    const postId = await createPost(student.id, "offering");
    const accepted = await acceptProposal(await sendOrThrow(postId, NOW), student.id, NOW);
    if (!accepted.ok) throw new Error(accepted.code);
    const later = hoursAfter(NOW, 1);
    await sendOrThrow(postId, later);
    const closedAt = hoursAfter(NOW, 2);

    const result = await closePost(postId, student.id, closedAt);

    expect(result).toEqual({ ok: true });
    expect(await readPostStatus(postId)).toBe("closed");
    expect(await readProposals(postId)).toEqual([
      { status: "accepted", decidedAt: NOW },
      { status: "declined", decidedAt: closedAt },
    ]);
    expect((await readAgreement(accepted.agreementId)).status).toBe("accepted");
    // The other student is the receiver on an offering post, and their point stays
    // reserved for the agreement that goes on.
    expect(await readAccount(otherStudent.id)).toEqual({ balance: INITIAL_POINTS, reserved: 1 });
  });

  it("F7: another student cannot close the post, and nothing changes", async () => {
    const postId = await createPost(student.id, "seeking");
    await sendOrThrow(postId, NOW);

    const result = await closePost(postId, otherStudent.id, NOW);

    expect(result).toEqual({ ok: false, code: "notAuthor" });
    expect(await readPostStatus(postId)).toBe("open");
    expect(await readProposals(postId)).toEqual([{ status: "pending", decidedAt: null }]);
  });

  it("F7: a closed post gets no new proposals, and its declined proposals cannot be accepted", async () => {
    const postId = await createPost(student.id, "seeking");
    const proposalId = await sendOrThrow(postId, NOW);
    expect(await closePost(postId, student.id, NOW)).toEqual({ ok: true });

    expect(await sendProposal(postId, otherStudent.id, NOW)).toEqual({
      ok: false,
      code: "postNotOpen",
    });
    expect(await acceptProposal(proposalId, student.id, NOW)).toEqual({
      ok: false,
      code: "alreadyAnswered",
    });
    expect(await closePost(postId, student.id, NOW)).toEqual({
      ok: false,
      code: "alreadyClosed",
    });
  });

  it("F7, NF2: closing and accepting at the same time leave either a closed post or an agreement, never both half done", async () => {
    const postId = await createPost(student.id, "seeking");
    const proposalId = await sendOrThrow(postId, NOW);

    const [closed, accepted] = await Promise.all([
      closePost(postId, student.id, NOW),
      acceptProposal(proposalId, student.id, NOW),
    ]);

    const outcome = {
      close: closed.ok ? "ok" : closed.code,
      accept: accepted.ok ? "ok" : accepted.code,
      post: await readPostStatus(postId),
      proposals: (await readProposals(postId)).map((p) => p.status),
      receiver: await readAccount(student.id),
    };
    // The post is locked by both, so one of them waits for the other.
    expect([
      // Closed first: the proposal was declined, so the accept finds it answered.
      {
        close: "ok",
        accept: "alreadyAnswered",
        post: "closed",
        proposals: ["declined"],
        receiver: { balance: INITIAL_POINTS, reserved: 0 },
      },
      // Accepted first: a seeking post is closed by the accept, so there is nothing
      // left to close, and the agreement reserves the receiver's point.
      {
        close: "alreadyClosed",
        accept: "ok",
        post: "closed",
        proposals: ["accepted"],
        receiver: { balance: INITIAL_POINTS, reserved: 1 },
      },
    ]).toContainEqual(outcome);
  });

  it("F7, NF2: a proposal sent while the post is closed is either refused or declined, never left waiting", async () => {
    const postId = await createPost(student.id, "offering");

    const [closed, sent] = await Promise.all([
      closePost(postId, student.id, NOW),
      sendProposal(postId, otherStudent.id, NOW),
    ]);

    const outcome = {
      close: closed.ok ? "ok" : closed.code,
      send: sent.ok ? "ok" : sent.code,
      post: await readPostStatus(postId),
      proposals: (await readProposals(postId)).map((p) => p.status),
    };
    expect([
      // Closed first: the post is no longer open.
      { close: "ok", send: "postNotOpen", post: "closed", proposals: [] },
      // Sent first: the close declines it.
      { close: "ok", send: "ok", post: "closed", proposals: ["declined"] },
    ]).toContainEqual(outcome);
  });
});

describe("hasListedPost against the database", () => {
  // No point accounts and no expectPointsConsistent: these tests move no points.
  beforeEach(resetDatabase);

  it("F9, NF5.1: is true when the student has an open post", async () => {
    await createPost(student.id, "offering");

    expect(await hasListedPost(student.id)).toBe(true);
  });

  it("F9, NF5.1: is false when the student's only post is closed", async () => {
    const postId = await createPost(student.id, "offering");
    expect(await closePost(postId, student.id, NOW)).toEqual({ ok: true });

    expect(await hasListedPost(student.id)).toBe(false);
  });

  it("F9, NF5.1: is false when only another student has an open post", async () => {
    await createPost(otherStudent.id, "offering");

    expect(await hasListedPost(student.id)).toBe(false);
  });
});

// F6: the lists getPosts reads, as the student sees them on /posts.
const ALL: PostSearch & { page: number } = {
  query: "",
  type: undefined,
  tagIds: [],
  sort: "newest",
  mine: false,
  page: 1,
};
const MINE = { ...ALL, mine: true };

async function savePostNamed(authorId: string, title: string, tagNames: string[] = []) {
  return savePost(authorId, { type: "offering", title, description: "Integration test" }, tagNames);
}

async function closeOrThrow(postId: string, authorId: string) {
  const closed = await closePost(postId, authorId, NOW);
  if (!closed.ok) throw new Error(`The close was refused: ${closed.code}`);
}

async function listed(userId: string, search: PostSearch & { page: number }) {
  const posts = await getPosts(userId, search);
  expect(posts.unavailable).toBe(false);
  return posts;
}

describe("getPosts against the database", () => {
  // No expectPointsConsistent: these tests move no points. The one that sends a proposal
  // opens the point accounts sendProposal reads.
  beforeEach(resetDatabase);

  it("F6, F7, F22: My posts shows the student's own open and closed posts, open first, and not one a moderator removed", async () => {
    const openId = await savePostNamed(student.id, "Open post");
    const closedId = await savePostNamed(student.id, "Closed post");
    await closeOrThrow(closedId, student.id);
    // The closed post is the newer, so only the rule that open comes first puts it second.
    await db.update(post).set({ createdAt: NOW }).where(eq(post.id, openId));
    await db
      .update(post)
      .set({ createdAt: hoursAfter(NOW, 1) })
      .where(eq(post.id, closedId));
    const removedId = await savePostNamed(student.id, "Removed post");
    await db.update(post).set({ status: "removed" }).where(eq(post.id, removedId));
    await savePostNamed(otherStudent.id, "Another student's post");

    const posts = await listed(student.id, MINE);

    expect(posts.items.map(({ id, status }) => ({ id, status }))).toEqual([
      { id: openId, status: "open" },
      { id: closedId, status: "closed" },
    ]);
    expect(posts.total).toBe(2);
  });

  it("F6, F7: a closed post is not in the list of open posts, and another student's closed post is never shown", async () => {
    const ownOpenId = await savePostNamed(student.id, "Own open post");
    const ownClosedId = await savePostNamed(student.id, "Own closed post");
    await closeOrThrow(ownClosedId, student.id);
    const otherClosedId = await savePostNamed(otherStudent.id, "Another student's closed post");
    await closeOrThrow(otherClosedId, otherStudent.id);

    const all = await listed(student.id, ALL);
    const mine = await listed(student.id, MINE);
    const theirs = await listed(otherStudent.id, MINE);

    expect(all.items.map(({ id }) => id)).toEqual([ownOpenId]);
    expect(mine.items.map(({ id }) => id)).toEqual([ownOpenId, ownClosedId]);
    expect(theirs.items.map(({ id }) => id)).toEqual([otherClosedId]);
  });

  it("F6: under My posts the search and the tags narrow the student's own posts, and the tags come from them", async () => {
    const sqlId = await savePostNamed(student.id, "SQL joins", ["sql"]);
    await closeOrThrow(sqlId, student.id);
    await savePostNamed(student.id, "Git basics", ["git"]);
    await savePostNamed(otherStudent.id, "SQL for beginners", ["sql", "python"]);

    const searched = await listed(student.id, { ...MINE, query: "sql" });
    expect(searched.items.map(({ id }) => id)).toEqual([sqlId]);

    const options = (await listed(student.id, MINE)).tagOptions;
    expect(options.map(({ name }) => name)).toEqual(["git", "sql"]);

    const sqlTagId = options.find(({ name }) => name === "sql")?.id;
    if (!sqlTagId) throw new Error("The sql tag is missing.");
    const filtered = await listed(student.id, { ...MINE, tagIds: [sqlTagId] });
    expect(filtered.items.map(({ id }) => id)).toEqual([sqlId]);
  });

  it("F9, F10, F18: the counts are only on the student's own post, and the rating only on another student's", async () => {
    await ensurePointAccount(student.id);
    await ensurePointAccount(otherStudent.id);
    const postId = await savePostNamed(student.id, "Own open post");
    await sendOrThrow(postId, NOW);

    const [own] = (await listed(student.id, ALL)).items;
    const [theirs] = (await listed(otherStudent.id, ALL)).items;

    expect(own).toMatchObject({ id: postId, pendingProposalCount: 1, conversationCount: 1 });
    expect(own.authorRating).toBeNull();
    expect(theirs).toMatchObject({
      id: postId,
      pendingProposalCount: null,
      conversationCount: null,
    });
    expect(theirs.authorRating).not.toBeNull();
  });
});
