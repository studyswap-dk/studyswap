import { and, asc, count, eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { db } from "@/db";
import { conversation, message } from "@/db/schema";
import { AGREEMENT_DURATION_DAYS } from "@/domain/agreement";
import { runAgreementAction, settleOverdueAgreements } from "@/lib/agreements";
import { getConversationsOnMyPost, getMyConversations, saveMessage } from "@/lib/conversations";
import { ensurePointAccount } from "@/lib/point-account";
import { acceptProposal, declineProposal, sendProposal } from "@/lib/proposals";
import { resetDatabase } from "@/test/integration/database";
import {
  createAgreement,
  createPost,
  expectPointsConsistent,
  hoursAfter,
  NOW,
} from "@/test/integration/fixtures";
import { otherStudent, student } from "@/test/integration/test-users";

// The student is the author of every post, and the other student writes to them and sends
// the proposals, so the other student is the participant in every conversation.

async function sendOrThrow(postId: string) {
  const sent = await sendProposal(postId, otherStudent.id, NOW);
  if (!sent.ok) throw new Error(`The proposal was refused: ${sent.code}`);
  return sent.proposalId;
}

async function acceptOrThrow(proposalId: string) {
  const accepted = await acceptProposal(proposalId, student.id, NOW);
  if (!accepted.ok) throw new Error(`The accept was refused: ${accepted.code}`);
  return accepted.agreementId;
}

// Whether each of the student's conversations is marked, by post, as /conversations
// reads them for userId.
async function marksOnConversationsPage(userId: string) {
  const conversations = await getMyConversations(userId);
  return Object.fromEntries(conversations.map((item) => [item.postId, item.hasRunningAgreement]));
}

async function marksOnPost(postId: string) {
  const conversations = await getConversationsOnMyPost(student.id, postId);
  return conversations?.map((item) => item.hasRunningAgreement);
}

describe("conversations with a running agreement against the database", () => {
  beforeEach(resetDatabase);
  afterEach(expectPointsConsistent);

  it("F9, F10: only the conversation on the post with the agreement is marked, seen from both students", async () => {
    const { postId: agreedPostId } = await createAgreement();
    const declinedPostId = await createPost(student.id, "offering");
    const declined = await declineProposal(await sendOrThrow(declinedPostId), student.id, NOW);
    expect(declined).toEqual({ ok: true });

    // The list on a post is only for its author.
    expect(await getConversationsOnMyPost(otherStudent.id, agreedPostId)).toBeNull();
    expect(await marksOnPost(agreedPostId)).toEqual([true]);
    expect(await marksOnPost(declinedPostId)).toEqual([false]);
    const expected = { [agreedPostId]: true, [declinedPostId]: false };
    expect(await marksOnConversationsPage(student.id)).toEqual(expected);
    expect(await marksOnConversationsPage(otherStudent.id)).toEqual(expected);
  });

  it("F9, F11, F14: a cancelled or an expired agreement leaves no mark", async () => {
    const cancelled = await createAgreement();
    const result = await runAgreementAction(
      cancelled.agreementId,
      { kind: "cancel" },
      cancelled.helperId,
      NOW,
    );
    expect(result.ok).toBe(true);
    const expired = await createAgreement();
    const deadline = hoursAfter(NOW, AGREEMENT_DURATION_DAYS * 24);
    expect(await settleOverdueAgreements(student.id, deadline)).toBe(1);

    expect(await marksOnConversationsPage(student.id)).toEqual({
      [cancelled.postId]: false,
      [expired.postId]: false,
    });
  });

  it("F9, F15: an agreement under dispute keeps the mark, because the two still deal with each other", async () => {
    const { agreementId, postId, helperId, receiverId } = await createAgreement();
    const marked = await runAgreementAction(agreementId, { kind: "markDone" }, helperId, NOW);
    expect(marked.ok).toBe(true);
    const disputed = await runAgreementAction(
      agreementId,
      { kind: "dispute", reason: "The help was never given, so I do not want to pay for it." },
      receiverId,
      hoursAfter(NOW, 1),
    );
    expect(disputed.ok).toBe(true);

    expect(await marksOnPost(postId)).toEqual([true]);
  });

  it("F9: a newer agreement that ended does not hide an older one that still runs", async () => {
    await ensurePointAccount(student.id);
    await ensurePointAccount(otherStudent.id);
    // A post offering help stays open after an accept, so the same two can agree twice.
    const postId = await createPost(student.id, "offering");
    await acceptOrThrow(await sendOrThrow(postId));
    const newerId = await acceptOrThrow(await sendOrThrow(postId));
    const result = await runAgreementAction(newerId, { kind: "cancel" }, student.id, NOW);
    expect(result.ok).toBe(true);

    expect(await marksOnPost(postId)).toEqual([true]);
    expect(await marksOnConversationsPage(otherStudent.id)).toEqual({ [postId]: true });
  });
});

// F10: the messages in the conversation between the student's post and the other
// student, oldest first, and how many conversations there are on the post.
async function readConversation(postId: string) {
  const [{ conversations }] = await db
    .select({ conversations: count() })
    .from(conversation)
    .where(eq(conversation.postId, postId));
  const messages = await db
    .select({ senderId: message.senderId, body: message.body })
    .from(message)
    .innerJoin(conversation, eq(message.conversationId, conversation.id))
    .where(and(eq(conversation.postId, postId), eq(conversation.participantId, otherStudent.id)))
    .orderBy(asc(message.createdAt), asc(message.body));
  return { conversations, messages };
}

describe("saveMessage against the database", () => {
  // No expectPointsConsistent: these tests move no points. The one that sends a proposal
  // opens the point accounts sendProposal reads.
  beforeEach(resetDatabase);

  it("F10: the first message starts the conversation, and the reply goes in the same one", async () => {
    const postId = await createPost(student.id, "offering");

    await saveMessage(postId, otherStudent.id, otherStudent.id, "1 Can you help me?");
    await saveMessage(postId, otherStudent.id, student.id, "2 Yes, on Thursday.");

    expect(await readConversation(postId)).toEqual({
      conversations: 1,
      messages: [
        { senderId: otherStudent.id, body: "1 Can you help me?" },
        { senderId: student.id, body: "2 Yes, on Thursday." },
      ],
    });
  });

  it("F8, F10: a message after a proposal goes in the conversation the proposal started", async () => {
    await ensurePointAccount(student.id);
    await ensurePointAccount(otherStudent.id);
    const postId = await createPost(student.id, "offering");
    await sendOrThrow(postId);

    await saveMessage(postId, otherStudent.id, otherStudent.id, "About my proposal");

    expect(await readConversation(postId)).toEqual({
      conversations: 1,
      messages: [{ senderId: otherStudent.id, body: "About my proposal" }],
    });
  });

  it("F10, NF2: two first messages at the same time start one conversation and keep both", async () => {
    const postId = await createPost(student.id, "offering");

    await Promise.all([
      saveMessage(postId, otherStudent.id, otherStudent.id, "a"),
      saveMessage(postId, otherStudent.id, otherStudent.id, "b"),
    ]);

    const { conversations, messages } = await readConversation(postId);
    expect(conversations).toBe(1);
    expect(messages.map(({ body }) => body).toSorted()).toEqual(["a", "b"]);
  });
});
