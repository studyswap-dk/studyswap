import { and, desc, eq, isNotNull, lte, or } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";

import { db } from "@/db";
import { agreement, dispute, post, proposal, review, userInNeonAuth } from "@/db/schema";
import {
  type Action,
  type Agreement,
  type AgreementRefusal,
  AUTO_RELEASE_AFTER_MS,
  type Decision,
  decide,
  dueSystemAction,
  SYSTEM_ACTOR,
} from "@/domain/agreement";
import { disputeStatusAfter, type DisputeStatus } from "@/domain/dispute";
import {
  PointAccountError,
  type PointAccountRefusal,
  settlePoints,
  type Transaction,
} from "@/lib/point-account";

// Another request changed the agreement between the read and the update.
export class AgreementConflictError extends Error {
  constructor() {
    super("The agreement was changed at the same time");
    this.name = "AgreementConflictError";
  }
}

// NF1: why an action on an agreement is refused: by the rules, because the agreement
// does not exist, because another request changed it at the same time, or by the
// points. The user interface turns the code into a text.
export type AgreementActionRefusal =
  | AgreementRefusal
  | PointAccountRefusal
  | "notFound"
  | "conflict";

export type AgreementResult =
  | Extract<Decision, { ok: true }>
  | { ok: false; code: AgreementActionRefusal };

const agreementColumns = {
  id: agreement.id,
  helperId: agreement.helperId,
  receiverId: agreement.receiverId,
  status: agreement.status,
  points: agreement.points,
  expiresAt: agreement.expiresAt,
  helperConfirmedAt: agreement.helperConfirmedAt,
  receiverConfirmedAt: agreement.receiverConfirmedAt,
};

// NF3: run an action on an agreement inside tx: lock the row, let decide() judge it,
// save the new status and settle the points, all in the same transaction. The update
// only matches while the status is the one decide() saw, so the check and the change
// are one step (design.tex, "Nøgler og begrænsninger").
//
// The dispute is saved and closed here too (F15, F16). The caller checks moderator
// rights for "resolveDispute" and "removePost", and validates the reason of a dispute.
export async function applyAgreementAction(
  tx: Transaction,
  agreementId: string,
  action: Action,
  actorId: string,
  now: Date,
): Promise<AgreementResult> {
  const [current] = await tx
    .select(agreementColumns)
    .from(agreement)
    .where(eq(agreement.id, agreementId))
    .for("update");
  if (!current) return { ok: false, code: "notFound" };

  const decision = decide(current, action, actorId, now);
  if (!decision.ok) return decision;

  const updated = await tx
    .update(agreement)
    .set({
      status: decision.newStatus,
      ...decision.timestamps,
      ...(decision.newStatus === "completed" && { completedAt: now }),
      // F11, F16, F22: who cancelled it, a party or the moderator. The system's own
      // actions from dueSystemAction() expire or complete an agreement but never cancel
      // it, so actorId is a user here.
      ...(decision.newStatus === "cancelled" && { cancelledAt: now, cancelledById: actorId }),
    })
    .where(and(eq(agreement.id, agreementId), eq(agreement.status, current.status)))
    .returning({ id: agreement.id });
  if (updated.length === 0) {
    throw new AgreementConflictError();
  }

  // F15, F16: the dispute follows the agreement's status in the same transaction.
  if (decision.newStatus === "disputed") {
    await tx.insert(dispute).values({
      agreementId,
      reason: decision.disputeReason ?? "",
      createdAt: now,
    });
  } else if (current.status === "disputed") {
    const closed = await tx
      .update(dispute)
      .set({
        status: disputeStatusAfter(decision.newStatus),
        resolvedById: actorId,
        resolvedAt: now,
      })
      .where(and(eq(dispute.agreementId, agreementId), eq(dispute.status, "open")))
      .returning({ id: dispute.id });
    // A disputed agreement always has exactly one open dispute, but the database cannot
    // enforce that across the two tables. If it does not, the whole action is rolled
    // back, so points never move without a record of who decided.
    if (closed.length !== 1) {
      throw new Error(`Agreement ${agreementId} is disputed without one open dispute`);
    }
  }

  await settlePoints(tx, current, decision.newStatus, decision.transactions);
  return decision;
}

// The same as applyAgreementAction in a transaction of its own, for a Server Action.
// A refusal from the database comes back as a code instead of an exception.
export async function runAgreementAction(
  agreementId: string,
  action: Action,
  actorId: string,
  now: Date,
): Promise<AgreementResult> {
  try {
    return await db.transaction((tx) =>
      applyAgreementAction(tx, agreementId, action, actorId, now),
    );
  } catch (error) {
    if (error instanceof PointAccountError) return { ok: false, code: error.code };
    if (error instanceof AgreementConflictError) return { ok: false, code: "conflict" };
    throw error;
  }
}

// F13, F14: there are no background jobs, so an agreement that is overdue is
// completed or expired when one of its parties is read. Each agreement is settled in
// a transaction of its own, so the account locks of one never wait on another.
// Returns how many agreements were settled.
export async function settleOverdueAgreements(userId: string, now: Date): Promise<number> {
  const candidates = await db
    .select(agreementColumns)
    .from(agreement)
    .where(
      and(
        or(eq(agreement.helperId, userId), eq(agreement.receiverId, userId)),
        eq(agreement.status, "accepted"),
        or(
          lte(agreement.expiresAt, now),
          and(
            isNotNull(agreement.helperConfirmedAt),
            lte(agreement.helperConfirmedAt, new Date(now.getTime() - AUTO_RELEASE_AFTER_MS)),
          ),
        ),
      ),
    );

  let settled = 0;
  for (const candidate of candidates) {
    const action = dueSystemAction(candidate, now);
    if (!action) continue;
    // Read again under lock: another request may have settled it since.
    const decision = await runAgreementAction(candidate.id, action, SYSTEM_ACTOR, now);
    if (decision.ok) settled++;
  }
  return settled;
}

const helperUser = alias(userInNeonAuth, "helperUser");
const receiverUser = alias(userInNeonAuth, "receiverUser");

export type AgreementListItem = Agreement & {
  createdAt: Date;
  completedAt: Date | null;
  cancelledAt: Date | null;
  reviewedByMe: boolean;
  helperName: string;
  receiverName: string;
  post: {
    id: string;
    title: string;
    status: (typeof post.status.enumValues)[number];
  };
  // The participant of the conversation the agreement came from, for the link to it.
  proposerId: string;
  // F15, F16: null when the agreement has no dispute.
  dispute: { reason: string; status: DisputeStatus } | null;
};

// F11 to F15, F19: the agreements where the student is a party, running and ended, newest
// first. The caller passes a userId from requireStudent() in this request, after
// settling that student's overdue agreements, so the statuses shown are the ones
// decide() would see now.
export async function getAgreementList(userId: string): Promise<AgreementListItem[]> {
  const rows = await db
    .select({
      ...agreementColumns,
      createdAt: agreement.createdAt,
      completedAt: agreement.completedAt,
      cancelledAt: agreement.cancelledAt,
      reviewId: review.id,
      helperName: helperUser.name,
      receiverName: receiverUser.name,
      postId: post.id,
      postTitle: post.title,
      postStatus: post.status,
      proposerId: proposal.proposerId,
      dispute: { reason: dispute.reason, status: dispute.status },
    })
    .from(agreement)
    .innerJoin(proposal, eq(agreement.proposalId, proposal.id))
    .innerJoin(post, eq(proposal.postId, post.id))
    .innerJoin(helperUser, eq(agreement.helperId, helperUser.id))
    .innerJoin(receiverUser, eq(agreement.receiverId, receiverUser.id))
    .leftJoin(review, and(eq(review.agreementId, agreement.id), eq(review.reviewerId, userId)))
    .leftJoin(dispute, eq(dispute.agreementId, agreement.id))
    .where(or(eq(agreement.helperId, userId), eq(agreement.receiverId, userId)))
    .orderBy(desc(agreement.createdAt), desc(agreement.id));

  return rows.map(
    ({ postId, postTitle, postStatus, reviewId, helperName, receiverName, ...row }) => ({
      ...row,
      reviewedByMe: reviewId !== null,
      helperName: helperName.trim() || "A student",
      receiverName: receiverName.trim() || "A student",
      post: { id: postId, title: postTitle, status: postStatus },
    }),
  );
}
