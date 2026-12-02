import { and, count, eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { db } from "@/db";
import { agreement, conversation, post, profile, proposal } from "@/db/schema";
import { AGREEMENT_DURATION_DAYS } from "@/domain/agreement";
import { INITIAL_POINTS } from "@/domain/point-account";
import { ensurePointAccount } from "@/lib/point-account";
import {
  acceptProposal,
  countPendingProposals,
  declineProposal,
  getReceivedProposals,
  getSentProposals,
  sendProposal,
  withdrawProposal,
} from "@/lib/proposals";
import { resetDatabase } from "@/test/integration/database";
import {
  createAgreement,
  createPost,
  expectPointsConsistent,
  hoursAfter,
  NOW,
  readAccount,
  readAgreement,
} from "@/test/integration/fixtures";
import { otherStudent, student } from "@/test/integration/test-users";

describe("proposals against the database", () => {
  beforeEach(resetDatabase);
  afterEach(expectPointsConsistent);

  it("F9: accepting creates the agreement and reserves the receiver's point in one step", async () => {
    const { agreementId, proposalId, postId, helperId, receiverId } = await createAgreement();

    const created = await readAgreement(agreementId);
    expect(created).toMatchObject({ status: "accepted", helperId, receiverId, points: 1 });
    expect(created.expiresAt).toEqual(hoursAfter(NOW, AGREEMENT_DURATION_DAYS * 24));

    const [accepted] = await db
      .select({ status: proposal.status })
      .from(proposal)
      .where(eq(proposal.id, proposalId));
    expect(accepted.status).toBe("accepted");

    // A post seeking help is closed once one proposal is accepted.
    const [closed] = await db.select({ status: post.status }).from(post).where(eq(post.id, postId));
    expect(closed.status).toBe("closed");

    expect(await readAccount(receiverId)).toEqual({ balance: INITIAL_POINTS, reserved: 1 });
    expect(await readAccount(helperId)).toEqual({ balance: INITIAL_POINTS, reserved: 0 });
  });

  it("F9: a receiver without available points is refused, and nothing is saved", async () => {
    // The student uses all five points on five agreements.
    for (let i = 0; i < INITIAL_POINTS; i++) {
      await createAgreement();
    }

    const postId = await createPost(student.id, "seeking");
    const sent = await sendProposal(postId, otherStudent.id, NOW);
    if (!sent.ok) throw new Error(sent.code);

    const result = await acceptProposal(sent.proposalId, student.id, NOW);
    expect(result).toEqual({ ok: false, code: "insufficientPoints" });

    expect(await db.select({ id: agreement.id }).from(agreement)).toHaveLength(INITIAL_POINTS);
    const [pending] = await db
      .select({ status: proposal.status })
      .from(proposal)
      .where(eq(proposal.id, sent.proposalId));
    expect(pending.status).toBe("pending");
    const [open] = await db.select({ status: post.status }).from(post).where(eq(post.id, postId));
    expect(open.status).toBe("open");
    expect(await readAccount(student.id)).toEqual({
      balance: INITIAL_POINTS,
      reserved: INITIAL_POINTS,
    });
  });

  it("F9, NF2: two accepts at the same time cannot reserve more points than the receiver has", async () => {
    // The student uses four of the five points on four agreements, so one is left.
    for (let i = 0; i < INITIAL_POINTS - 1; i++) {
      await createAgreement();
    }
    expect(await readAccount(student.id)).toEqual({
      balance: INITIAL_POINTS,
      reserved: INITIAL_POINTS - 1,
    });

    // Two more posts, each with a proposal, accepted at the same time.
    const proposalIds: string[] = [];
    for (let i = 0; i < 2; i++) {
      const postId = await createPost(student.id, "seeking");
      const sent = await sendProposal(postId, otherStudent.id, NOW);
      if (!sent.ok) throw new Error(sent.code);
      proposalIds.push(sent.proposalId);
    }
    const results = await Promise.all(proposalIds.map((id) => acceptProposal(id, student.id, NOW)));

    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect(results.filter((r) => !r.ok)).toEqual([{ ok: false, code: "insufficientPoints" }]);
    expect(await readAccount(student.id)).toEqual({
      balance: INITIAL_POINTS,
      reserved: INITIAL_POINTS,
    });
    expect(await db.select({ id: agreement.id }).from(agreement)).toHaveLength(INITIAL_POINTS);
  });

  it("F9, NF5: counts only the proposals on the student's own posts that wait for an answer", async () => {
    const waitingPost = await createPost(student.id, "offering");
    const declinedPost = await createPost(student.id, "offering");
    const theirPost = await createPost(otherStudent.id, "offering");
    await send(waitingPost, otherStudent.id, NOW);
    const declined = await send(declinedPost, otherStudent.id, NOW);
    expect(await declineProposal(declined, student.id, NOW)).toEqual({ ok: true });
    // Sent by the student, so it waits for the other student's answer, not theirs.
    await send(theirPost, student.id, NOW);

    expect(await countPendingProposals(student.id)).toBe(1);
    expect(await countPendingProposals(otherStudent.id)).toBe(1);
  });

  it("F1, F18: a proposal shows the other student's programme and rating, also without reviews", async () => {
    await db
      .insert(profile)
      .values({ userId: otherStudent.id, programme: "bachelor-computer-science" });
    await send(await createPost(student.id, "offering"), otherStudent.id, NOW);

    const [received] = await getReceivedProposals(student.id);
    const [sent] = await getSentProposals(otherStudent.id);

    expect(received).toMatchObject({
      otherProgramme: "bachelor-computer-science",
      otherRating: { average: 0, count: 0 },
    });
    // The student has no profile, so there is no programme to show.
    expect(sent.otherProgramme).toBeNull();
  });

  it("F8, F9: the proposals waiting for an answer come first, then the newest", async () => {
    // The waiting proposal is the oldest, so newest first alone would put it last.
    const waiting = await send(await createPost(student.id, "offering"), otherStudent.id, NOW);
    const declined = await send(
      await createPost(student.id, "offering"),
      otherStudent.id,
      hoursAfter(NOW, 1),
    );
    const withdrawn = await send(
      await createPost(student.id, "offering"),
      otherStudent.id,
      hoursAfter(NOW, 2),
    );
    await declineProposal(declined, student.id, hoursAfter(NOW, 3));
    await withdrawProposal(withdrawn, otherStudent.id, hoursAfter(NOW, 3));

    const received = await getReceivedProposals(student.id);
    const sent = await getSentProposals(otherStudent.id);

    expect(received.map(({ id }) => id)).toEqual([waiting, withdrawn, declined]);
    expect(sent.map(({ id }) => id)).toEqual([waiting, withdrawn, declined]);
  });

  it("F8: the proposer withdraws a pending proposal, which can then not be accepted", async () => {
    await ensurePointAccount(student.id);
    await ensurePointAccount(otherStudent.id);
    const postId = await createPost(student.id, "seeking");
    const proposalId = await send(postId, otherStudent.id, NOW);

    expect(await withdrawProposal(proposalId, student.id, NOW)).toEqual({
      ok: false,
      code: "notProposer",
    });
    expect(await withdrawProposal(proposalId, otherStudent.id, NOW)).toEqual({ ok: true });
    expect(await readProposal(proposalId)).toEqual({ status: "withdrawn", decidedAt: NOW });

    expect(await acceptProposal(proposalId, student.id, NOW)).toEqual({
      ok: false,
      code: "alreadyAnswered",
    });
    expect(await readAccount(student.id)).toEqual({ balance: INITIAL_POINTS, reserved: 0 });
  });

  it("F9: the author declines a pending proposal, and it cannot be answered again", async () => {
    await ensurePointAccount(student.id);
    await ensurePointAccount(otherStudent.id);
    const postId = await createPost(student.id, "seeking");
    const proposalId = await send(postId, otherStudent.id, NOW);

    expect(await declineProposal(proposalId, otherStudent.id, NOW)).toEqual({
      ok: false,
      code: "notAuthor",
    });
    expect(await declineProposal(proposalId, student.id, NOW)).toEqual({ ok: true });
    expect(await readProposal(proposalId)).toEqual({ status: "declined", decidedAt: NOW });

    const later = hoursAfter(NOW, 1);
    expect(await withdrawProposal(proposalId, otherStudent.id, later)).toEqual({
      ok: false,
      code: "alreadyAnswered",
    });
    expect(await declineProposal(proposalId, student.id, later)).toEqual({
      ok: false,
      code: "alreadyAnswered",
    });
    // The first answer stands, with its time.
    expect(await readProposal(proposalId)).toEqual({ status: "declined", decidedAt: NOW });
  });

  it("F8: the same proposal sent twice at the same time is saved once", async () => {
    await ensurePointAccount(student.id);
    await ensurePointAccount(otherStudent.id);
    const postId = await createPost(student.id, "seeking");

    const results = await Promise.all([
      sendProposal(postId, otherStudent.id, NOW),
      sendProposal(postId, otherStudent.id, NOW),
    ]);

    // Both can pass the rule before either has saved. The unique index on pending
    // proposals refuses the second, with the same code as the rule gives.
    expect(results.filter((result) => result.ok)).toHaveLength(1);
    expect(results.find((result) => !result.ok)).toEqual({ ok: false, code: "alreadyPending" });
    const pending = await db
      .select({ id: proposal.id })
      .from(proposal)
      .where(and(eq(proposal.postId, postId), eq(proposal.status, "pending")));
    expect(pending).toHaveLength(1);
    const [{ conversations }] = await db
      .select({ conversations: count() })
      .from(conversation)
      .where(eq(conversation.postId, postId));
    expect(conversations).toBe(1);
  });

  it("F8, F9, NF2: accepting and withdrawing at the same time end with one of them", async () => {
    await ensurePointAccount(student.id);
    await ensurePointAccount(otherStudent.id);
    const postId = await createPost(student.id, "seeking");
    const proposalId = await send(postId, otherStudent.id, NOW);

    const [accepted, withdrawn] = await Promise.all([
      acceptProposal(proposalId, student.id, NOW),
      withdrawProposal(proposalId, otherStudent.id, NOW),
    ]);

    // The proposal is locked, so the second waits and finds it answered. Either can win,
    // so the test checks that the outcome is one of the two that make sense.
    const agreements = await db
      .select({ id: agreement.id })
      .from(agreement)
      .where(eq(agreement.proposalId, proposalId));
    expect([
      {
        accepted: "ok",
        withdrawn: "alreadyAnswered",
        proposal: "accepted",
        agreements: 1,
        receiver: { balance: INITIAL_POINTS, reserved: 1 },
      },
      {
        accepted: "alreadyAnswered",
        withdrawn: "ok",
        proposal: "withdrawn",
        agreements: 0,
        receiver: { balance: INITIAL_POINTS, reserved: 0 },
      },
    ]).toContainEqual({
      accepted: accepted.ok ? "ok" : accepted.code,
      withdrawn: withdrawn.ok ? "ok" : withdrawn.code,
      proposal: (await readProposal(proposalId)).status,
      agreements: agreements.length,
      receiver: await readAccount(student.id),
    });
  });
});

// Sends a proposal that must succeed, and returns its id.
async function send(postId: string, proposerId: string, now: Date): Promise<string> {
  const sent = await sendProposal(postId, proposerId, now);
  if (!sent.ok) throw new Error(`The proposal was refused: ${sent.code}`);
  return sent.proposalId;
}

async function readProposal(proposalId: string) {
  const [found] = await db
    .select({ status: proposal.status, decidedAt: proposal.decidedAt })
    .from(proposal)
    .where(eq(proposal.id, proposalId));
  return found;
}
