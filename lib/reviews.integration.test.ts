import { count, eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { db } from "@/db";
import { review } from "@/db/schema";
import { runAgreementAction } from "@/lib/agreements";
import { saveReview } from "@/lib/reviews";
import { resetDatabase } from "@/test/integration/database";
import {
  createAgreement,
  expectPointsConsistent,
  hoursAfter,
  NOW,
} from "@/test/integration/fixtures";
import { otherStudent, student } from "@/test/integration/test-users";

// The student is the receiver and the other student the helper, as createAgreement makes
// them. The receiver confirms, so the agreement is completed and can be reviewed.
async function createCompletedAgreement() {
  const created = await createAgreement();
  const confirmed = await runAgreementAction(
    created.agreementId,
    { kind: "confirm" },
    created.receiverId,
    NOW,
  );
  if (!confirmed.ok) throw new Error(`The confirmation was refused: ${confirmed.code}`);
  return created;
}

async function readReviews(agreementId: string) {
  return db
    .select({
      reviewerId: review.reviewerId,
      revieweeId: review.revieweeId,
      score: review.score,
      givenAt: review.givenAt,
    })
    .from(review)
    .where(eq(review.agreementId, agreementId))
    .orderBy(review.score);
}

describe("saveReview against the database", () => {
  beforeEach(resetDatabase);
  afterEach(expectPointsConsistent);

  it("F17: both parties review each other once the agreement is completed", async () => {
    const { agreementId } = await createCompletedAgreement();
    const givenAt = hoursAfter(NOW, 1);

    expect(await saveReview(agreementId, student.id, 5, givenAt)).toEqual({ ok: true });
    expect(await saveReview(agreementId, otherStudent.id, 4, givenAt)).toEqual({ ok: true });

    expect(await readReviews(agreementId)).toEqual([
      { reviewerId: otherStudent.id, revieweeId: student.id, score: 4, givenAt },
      { reviewerId: student.id, revieweeId: otherStudent.id, score: 5, givenAt },
    ]);
  });

  it("F17: an agreement that is not completed cannot be reviewed, and nothing is saved", async () => {
    const { agreementId } = await createAgreement();

    expect(await saveReview(agreementId, student.id, 5, NOW)).toEqual({
      ok: false,
      code: "notCompleted",
    });
    expect(await readReviews(agreementId)).toEqual([]);
  });

  it("F17: an agreement that does not exist gives notFound", async () => {
    expect(await saveReview("00000000-0000-4000-8000-000000000000", student.id, 5, NOW)).toEqual({
      ok: false,
      code: "notFound",
    });
  });

  it("F17, NF2: two reviews from the same student at the same time save one", async () => {
    const { agreementId } = await createCompletedAgreement();

    const results = await Promise.all([
      saveReview(agreementId, student.id, 5, NOW),
      saveReview(agreementId, student.id, 3, NOW),
    ]);

    expect(results).toContainEqual({ ok: true });
    expect(results).toContainEqual({ ok: false, code: "alreadyReviewed" });
    const [{ reviews }] = await db
      .select({ reviews: count() })
      .from(review)
      .where(eq(review.agreementId, agreementId));
    expect(reviews).toBe(1);
  });
});
