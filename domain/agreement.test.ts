import { describe, it, expect } from "vitest";
import {
  isAgreementRunning,
  AGREEMENT_DURATION_DAYS,
  AUTO_RELEASE_AFTER_MS,
  agreementExpiresAt,
  autoReleaseAt,
  availableActions,
  decide,
  dueSystemAction,
  SYSTEM_ACTOR,
  type Action,
  type Agreement,
  type NewPointTransaction,
} from "./agreement";

const base: Agreement = {
  id: "a1",
  helperId: "helper",
  receiverId: "receiver",
  status: "accepted",
  points: 1,
  expiresAt: new Date("2026-10-01T12:00:00Z"),
  helperConfirmedAt: null,
  receiverConfirmedAt: null,
};

const now = new Date("2026-09-25T12:00:00Z");
const dayMs = 24 * 60 * 60 * 1000;
const markedAt = new Date("2026-09-25T10:00:00Z");
const marked: Agreement = { ...base, helperConfirmedAt: markedAt };
const disputed: Agreement = { ...marked, status: "disputed" };

const oneMsBefore = (date: Date) => new Date(date.getTime() - 1);

function applyTransactions(
  balance: Record<string, number>,
  transactions: NewPointTransaction[],
): Record<string, number> {
  const result = { ...balance };
  for (const transaction of transactions) {
    result[transaction.userId] = (result[transaction.userId] ?? 0) + transaction.amount;
  }
  return result;
}

const validCases: {
  name: string;
  agreement: Agreement;
  action: Action;
  actor: string;
  at?: Date;
}[] = [
  { name: "confirm", agreement: base, action: { kind: "confirm" }, actor: "receiver" },
  { name: "markDone", agreement: base, action: { kind: "markDone" }, actor: "helper" },
  { name: "cancel", agreement: base, action: { kind: "cancel" }, actor: "receiver" },
  {
    name: "dispute",
    agreement: marked,
    action: { kind: "dispute", reason: "x" },
    actor: "receiver",
  },
  {
    name: "resolveDispute upheld",
    agreement: disputed,
    action: { kind: "resolveDispute", outcome: "upheld" },
    actor: "moderator",
  },
  {
    name: "resolveDispute rejected",
    agreement: disputed,
    action: { kind: "resolveDispute", outcome: "rejected" },
    actor: "moderator",
  },
  {
    name: "expire",
    agreement: base,
    action: { kind: "expire" },
    actor: SYSTEM_ACTOR,
    at: base.expiresAt,
  },
  {
    name: "autoRelease",
    agreement: marked,
    action: { kind: "autoRelease" },
    actor: SYSTEM_ACTOR,
    at: new Date(markedAt.getTime() + dayMs),
  },
];

describe("decide", () => {
  it("F12: the receiver confirms an accepted agreement, which releases the points and saves when", () => {
    expect(decide(base, { kind: "confirm" }, "receiver", now)).toEqual({
      ok: true,
      newStatus: "completed",
      transactions: [
        { userId: "helper", amount: 1, type: "release" },
        { userId: "receiver", amount: -1, type: "release" },
      ],
      timestamps: { receiverConfirmedAt: now },
    });
  });
  it("F12: the helper cannot confirm", () => {
    const result = decide(base, { kind: "confirm" }, "helper", now);
    expect(result).toEqual({ ok: false, code: "notReceiver" });
  });

  it.each(["completed", "cancelled", "expired", "disputed"] as const)(
    "F12: an agreement with status %s cannot be confirmed",
    (status) => {
      expect(decide({ ...base, status }, { kind: "confirm" }, "receiver", now)).toEqual({
        ok: false,
        code: "notActive",
      });
    },
  );
  it("F13: the helper cannot mark the help as done twice", () => {
    const alreadyMarked = { ...base, helperConfirmedAt: new Date("2026-09-25T10:00:00Z") };
    const result = decide(alreadyMarked, { kind: "markDone" }, "helper", now);
    expect(result).toEqual({ ok: false, code: "alreadyMarkedDone" });
  });
  it("F13: the helper marks the help as done", () => {
    const result = decide(base, { kind: "markDone" }, "helper", now);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.newStatus).toBe("accepted");
    expect(result.transactions).toHaveLength(0);
    expect(result.timestamps?.helperConfirmedAt).toEqual(now);
  });
  it("F11: the receiver cancels an accepted agreement", () => {
    const result = decide(base, { kind: "cancel" }, "receiver", now);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.newStatus).toBe("cancelled");
    expect(result.transactions).toHaveLength(0);
  });

  it("F11: the helper can also cancel", () => {
    const result = decide(base, { kind: "cancel" }, "helper", now);
    expect(result.ok).toBe(true);
  });

  it("F11: someone outside the agreement cannot cancel", () => {
    const result = decide(base, { kind: "cancel" }, "someone-else", now);
    expect(result).toEqual({ ok: false, code: "notParty" });
  });

  it("F11: cannot be cancelled after the help is marked as done", () => {
    const result = decide(marked, { kind: "cancel" }, "receiver", now);
    expect(result).toEqual({ ok: false, code: "alreadyMarkedDone" });
  });
  it("F15: the receiver disputes after the help is marked as done", () => {
    const result = decide(
      marked,
      { kind: "dispute", reason: "The help was never given" },
      "receiver",
      now,
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.newStatus).toBe("disputed");
    expect(result.disputeReason).toBe("The help was never given");
  });

  it("F15: cannot be disputed before the help is marked as done", () => {
    const result = decide(base, { kind: "dispute", reason: "..." }, "receiver", now);
    expect(result).toEqual({ ok: false, code: "notMarkedDone" });
  });

  it.each(["helper", "someone-else"])("F15: %s cannot dispute", (actor) => {
    const result = decide(marked, { kind: "dispute", reason: "..." }, actor, now);
    expect(result).toEqual({ ok: false, code: "notReceiver" });
  });

  it("F16: an upheld dispute lifts the reservation without moving points", () => {
    const result = decide(
      disputed,
      { kind: "resolveDispute", outcome: "upheld" },
      "moderator",
      now,
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.newStatus).toBe("cancelled");
    expect(result.transactions).toHaveLength(0);
  });

  it("F16: a rejected dispute releases the points to the helper", () => {
    const result = decide(
      disputed,
      { kind: "resolveDispute", outcome: "rejected" },
      "moderator",
      now,
    );
    expect(result).toEqual({
      ok: true,
      newStatus: "completed",
      transactions: [
        { userId: "helper", amount: 1, type: "release" },
        { userId: "receiver", amount: -1, type: "release" },
      ],
    });
  });

  it("F16: a dispute cannot be resolved on an agreement that is not disputed", () => {
    const result = decide(base, { kind: "resolveDispute", outcome: "upheld" }, "moderator", now);
    expect(result).toEqual({ ok: false, code: "notDisputed" });
  });
  it.each(["completed", "cancelled", "expired", "disputed"] as const)(
    "F13: the help cannot be marked as done on an agreement with status %s",
    (status) => {
      const agreement = { ...base, status };
      expect(decide(agreement, { kind: "markDone" }, "helper", now)).toEqual({
        ok: false,
        code: "notActive",
      });
    },
  );

  it.each(["receiver", "someone-else"])("F13: %s cannot mark the help as done", (actor) => {
    expect(decide(base, { kind: "markDone" }, actor, now)).toEqual({
      ok: false,
      code: "notHelper",
    });
  });

  it.each(["completed", "cancelled", "expired", "disputed"] as const)(
    "F11: an agreement with status %s cannot be cancelled",
    (status) => {
      const agreement = { ...base, status };
      expect(decide(agreement, { kind: "cancel" }, "receiver", now)).toEqual({
        ok: false,
        code: "notActive",
      });
    },
  );

  it.each(["completed", "cancelled", "expired", "disputed"] as const)(
    "F15: an agreement with status %s cannot be disputed",
    (status) => {
      const agreement = { ...marked, status };
      const dispute = { kind: "dispute", reason: "The help was never given" } as const;
      expect(decide(agreement, dispute, "receiver", now)).toEqual({ ok: false, code: "notActive" });
    },
  );
  it.each(validCases)(
    "invariant: $name neither creates nor removes points",
    ({ agreement, action, actor, at }) => {
      const result = decide(agreement, action, actor, at ?? now);
      if (!result.ok) throw new Error("expected ok");
      const sum = result.transactions.reduce((acc, p) => acc + p.amount, 0);
      expect(sum).toBe(0);
    },
  );

  it("lifecycle: a cancelled agreement leaves both balances unchanged", () => {
    const start = { receiver: 5, helper: 5 };
    const result = decide(base, { kind: "cancel" }, "receiver", now);
    if (!result.ok) throw new Error("expected ok");
    expect(applyTransactions(start, result.transactions)).toEqual({ receiver: 5, helper: 5 });
  });

  it("lifecycle: a confirmed agreement moves one point to the helper", () => {
    const start = { receiver: 5, helper: 5 };
    const result = decide(base, { kind: "confirm" }, "receiver", now);
    if (!result.ok) throw new Error("expected ok");
    expect(applyTransactions(start, result.transactions)).toEqual({ receiver: 4, helper: 6 });
  });
});

describe("decide: system actions and deadlines", () => {
  const expiresAt = base.expiresAt;
  const releaseAt = new Date(markedAt.getTime() + dayMs);

  it("F14: the agreement expires exactly at the expiry time, without moving points", () => {
    const result = decide(base, { kind: "expire" }, SYSTEM_ACTOR, expiresAt);

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.newStatus).toBe("expired");
    expect(result.transactions).toHaveLength(0);
  });

  it("F14: the agreement does not expire one millisecond before the expiry time", () => {
    const result = decide(base, { kind: "expire" }, SYSTEM_ACTOR, oneMsBefore(expiresAt));

    expect(result).toEqual({ ok: false, code: "tooEarly" });
  });

  it.each(["helper", "receiver", "moderator"])("F14: %s cannot expire the agreement", (actor) => {
    expect(decide(base, { kind: "expire" }, actor, expiresAt)).toEqual({
      ok: false,
      code: "onlySystem",
    });
  });

  it("F14: the agreement does not expire when the help is marked as done", () => {
    expect(decide(marked, { kind: "expire" }, SYSTEM_ACTOR, expiresAt)).toEqual({
      ok: false,
      code: "alreadyMarkedDone",
    });
  });

  it("F14: the agreement does not expire when the receiver has confirmed", () => {
    const confirmed = { ...base, receiverConfirmedAt: now };

    expect(decide(confirmed, { kind: "expire" }, SYSTEM_ACTOR, expiresAt)).toEqual({
      ok: false,
      code: "alreadyMarkedDone",
    });
  });

  it.each(["completed", "cancelled", "expired", "disputed"] as const)(
    "F14: an agreement with status %s cannot expire",
    (status) => {
      expect(decide({ ...base, status }, { kind: "expire" }, SYSTEM_ACTOR, expiresAt)).toEqual({
        ok: false,
        code: "notActive",
      });
    },
  );

  it("F13: the points are released exactly 24 hours after the help is marked as done", () => {
    const result = decide(marked, { kind: "autoRelease" }, SYSTEM_ACTOR, releaseAt);

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.newStatus).toBe("completed");
    expect(applyTransactions({ helper: 0, receiver: 1 }, result.transactions)).toEqual({
      helper: 1,
      receiver: 0,
    });
    expect(result.transactions.every((transaction) => transaction.type === "release")).toBe(true);
  });

  it("F13: the points are not released one millisecond before the 24 hours have passed", () => {
    const result = decide(marked, { kind: "autoRelease" }, SYSTEM_ACTOR, oneMsBefore(releaseAt));

    expect(result).toEqual({ ok: false, code: "tooEarly" });
  });

  it.each(["helper", "receiver", "moderator"])("F13: %s cannot release automatically", (actor) => {
    expect(decide(marked, { kind: "autoRelease" }, actor, releaseAt)).toEqual({
      ok: false,
      code: "onlySystem",
    });
  });

  it("F13: the points are not released automatically before the help is marked as done", () => {
    expect(decide(base, { kind: "autoRelease" }, SYSTEM_ACTOR, releaseAt)).toEqual({
      ok: false,
      code: "notMarkedDone",
    });
  });

  it("F15: the receiver can dispute one millisecond before the 24 hours have passed", () => {
    const result = decide(
      marked,
      { kind: "dispute", reason: "The help was never given" },
      "receiver",
      oneMsBefore(releaseAt),
    );

    expect(result.ok).toBe(true);
  });

  it("F15: the receiver cannot dispute once the 24 hours have passed", () => {
    const dispute = { kind: "dispute", reason: "The help was never given" } as const;
    const sixHoursLater = new Date(releaseAt.getTime() + 6 * 60 * 60 * 1000);

    expect(decide(marked, dispute, "receiver", releaseAt)).toEqual({
      ok: false,
      code: "disputeWindowPassed",
    });
    expect(decide(marked, dispute, "receiver", sixHoursLater)).toEqual({
      ok: false,
      code: "disputeWindowPassed",
    });
  });

  it("F13, F15: at any moment exactly one of release and dispute is possible", () => {
    const dispute = { kind: "dispute", reason: "The help was never given" } as const;

    for (const moment of [oneMsBefore(releaseAt), releaseAt]) {
      const released = decide(marked, { kind: "autoRelease" }, SYSTEM_ACTOR, moment).ok;
      const disputedNow = decide(marked, dispute, "receiver", moment).ok;

      expect(released).not.toBe(disputedNow);
    }
  });

  it("F13, F14: the help cannot be marked as done once the agreement has expired", () => {
    expect(decide(base, { kind: "markDone" }, "helper", expiresAt)).toEqual({
      ok: false,
      code: "expired",
    });
  });

  it("F13, F14: at any moment exactly one of expiry and marking the help as done is possible", () => {
    for (const moment of [oneMsBefore(expiresAt), expiresAt]) {
      const expired = decide(base, { kind: "expire" }, SYSTEM_ACTOR, moment).ok;
      const markedNow = decide(base, { kind: "markDone" }, "helper", moment).ok;

      expect(expired).not.toBe(markedNow);
    }
  });

  it("F12, F14: the receiver cannot confirm once the agreement has expired", () => {
    expect(decide(base, { kind: "confirm" }, "receiver", oneMsBefore(expiresAt)).ok).toBe(true);
    expect(decide(base, { kind: "confirm" }, "receiver", expiresAt)).toEqual({
      ok: false,
      code: "expired",
    });
  });

  it("F12, F13: the receiver can confirm after the expiry time when the help was marked as done in time", () => {
    expect(decide(marked, { kind: "confirm" }, "receiver", expiresAt).ok).toBe(true);
  });

  it("F11, F14: an agreement cannot be cancelled once it has expired", () => {
    expect(decide(base, { kind: "cancel" }, "helper", oneMsBefore(expiresAt)).ok).toBe(true);
    expect(decide(base, { kind: "cancel" }, "helper", expiresAt)).toEqual({
      ok: false,
      code: "expired",
    });
  });

  it.each([
    { name: "confirm", action: { kind: "confirm" }, actor: "receiver" },
    { name: "cancel", action: { kind: "cancel" }, actor: "receiver" },
  ] as const)(
    "F14: at any moment exactly one of expiry and $name is possible",
    ({ action, actor }) => {
      for (const moment of [oneMsBefore(expiresAt), expiresAt]) {
        const expired = decide(base, { kind: "expire" }, SYSTEM_ACTOR, moment).ok;
        const acted = decide(base, action, actor, moment).ok;

        expect(expired).not.toBe(acted);
      }
    },
  );

  it.each(["completed", "cancelled", "expired", "disputed"] as const)(
    "F13: an agreement with status %s is not released automatically",
    (status) => {
      const agreement = { ...marked, status };

      expect(decide(agreement, { kind: "autoRelease" }, SYSTEM_ACTOR, releaseAt)).toEqual({
        ok: false,
        code: "notActive",
      });
    },
  );
});

describe("dueSystemAction", () => {
  it("F14: boundary: nothing is due one millisecond before the deadline", () => {
    expect(dueSystemAction(base, oneMsBefore(base.expiresAt))).toBeNull();
  });

  it("F14: an agreement expires when the deadline is reached", () => {
    expect(dueSystemAction(base, base.expiresAt)).toEqual({ kind: "expire" });
  });

  it("F13: boundary: nothing is due one millisecond before the 24 hours have passed", () => {
    const releaseAt = new Date(markedAt.getTime() + dayMs);
    expect(dueSystemAction(marked, oneMsBefore(releaseAt))).toBeNull();
  });

  it("F13: the points are released 24 hours after the help was marked as done", () => {
    expect(dueSystemAction(marked, new Date(markedAt.getTime() + dayMs))).toEqual({
      kind: "autoRelease",
    });
  });

  it("F13, F14: help marked as done is released, not expired, after the deadline", () => {
    expect(dueSystemAction(marked, base.expiresAt)).toEqual({ kind: "autoRelease" });
  });

  // lib/agreements.ts saves the actor of a cancellation as cancelledById, a reference to
  // a user, so the system must never be the one who cancels.
  it.each([
    { kind: "expire", agreement: base, at: base.expiresAt },
    { kind: "autoRelease", agreement: marked, at: new Date(markedAt.getTime() + dayMs) },
  ])("F11, F13, F14: the system action $kind never cancels an agreement", ({ agreement, at }) => {
    const action = dueSystemAction(agreement, at);
    if (action === null) throw new Error("expected a system action to be due");
    const decision = decide(agreement, action, SYSTEM_ACTOR, at);
    expect(decision.ok).toBe(true);
    expect(decision.ok && decision.newStatus).not.toBe("cancelled");
  });

  it.each(["disputed", "completed", "cancelled", "expired"] as const)(
    "F15: nothing is due on an agreement with status %s",
    (status) => {
      expect(dueSystemAction({ ...marked, status }, new Date("2027-01-01T00:00:00Z"))).toBeNull();
    },
  );
});

describe("AUTO_RELEASE_AFTER_MS", () => {
  it("F13, F15: the receiver has 24 hours to confirm or dispute", () => {
    expect(AUTO_RELEASE_AFTER_MS).toBe(24 * 60 * 60 * 1000);
  });
});

describe("agreementExpiresAt", () => {
  it("F14: the deadline is 7 days after the agreement is made", () => {
    const createdAt = new Date("2026-10-20T10:00:00.000Z");

    expect(AGREEMENT_DURATION_DAYS).toBe(7);
    expect(agreementExpiresAt(createdAt)).toEqual(new Date("2026-10-27T10:00:00.000Z"));
  });

  it("F14: the deadline does not change the time it was given", () => {
    const createdAt = new Date("2026-10-20T10:00:00.000Z");
    agreementExpiresAt(createdAt);

    expect(createdAt).toEqual(new Date("2026-10-20T10:00:00.000Z"));
  });
});

describe("autoReleaseAt", () => {
  it("F13: the points are released 24 hours after the help was marked as done", () => {
    expect(autoReleaseAt(markedAt)).toEqual(new Date(markedAt.getTime() + dayMs));
  });

  it("F13: autoRelease is refused one millisecond before autoReleaseAt and allowed at it", () => {
    const at = autoReleaseAt(markedAt);
    expect(decide(marked, { kind: "autoRelease" }, SYSTEM_ACTOR, oneMsBefore(at))).toEqual({
      ok: false,
      code: "tooEarly",
    });
    expect(decide(marked, { kind: "autoRelease" }, SYSTEM_ACTOR, at).ok).toBe(true);
  });
});

describe("availableActions", () => {
  it("F11, F13: the helper can mark the help as given or cancel", () => {
    expect(availableActions(base, "helper", now)).toEqual(["markDone", "cancel"]);
  });

  it("F11, F12: the receiver can confirm or cancel", () => {
    expect(availableActions(base, "receiver", now)).toEqual(["confirm", "cancel"]);
  });

  it("F11, F13, F15: once the help is marked as given, neither party can cancel, and the receiver can confirm or dispute", () => {
    expect(availableActions(marked, "helper", now)).toEqual([]);
    expect(availableActions(marked, "receiver", now)).toEqual(["confirm", "dispute"]);
  });

  it("F15: the receiver is no longer offered to dispute once the 24 hours have passed", () => {
    const releaseAt = autoReleaseAt(markedAt);
    expect(availableActions(marked, "receiver", oneMsBefore(releaseAt))).toContain("dispute");
    expect(availableActions(marked, "receiver", releaseAt)).not.toContain("dispute");
  });

  it("F15: a disputed agreement offers nothing to either party", () => {
    expect(availableActions(disputed, "helper", now)).toEqual([]);
    expect(availableActions(disputed, "receiver", now)).toEqual([]);
  });

  it("F14: after the deadline, neither party is offered anything", () => {
    expect(availableActions(base, "helper", base.expiresAt)).toEqual([]);
    expect(availableActions(base, "receiver", base.expiresAt)).toEqual([]);
  });

  it("F12: a completed agreement offers nothing", () => {
    const completed: Agreement = { ...marked, status: "completed" };
    expect(availableActions(completed, "helper", now)).toEqual([]);
    expect(availableActions(completed, "receiver", now)).toEqual([]);
  });

  it("F12, F13: a student who is not a party is offered nothing", () => {
    expect(availableActions(base, "someone-else", now)).toEqual([]);
  });
});

describe("decide: removePost", () => {
  const removePost: Action = { kind: "removePost" };

  it("F22: a running agreement on a removed post is cancelled without moving points", () => {
    expect(decide(base, removePost, "moderator", now)).toEqual({
      ok: true,
      newStatus: "cancelled",
      transactions: [],
    });
  });

  it("F22: also when the helper has marked the help as done", () => {
    const decision = decide(marked, removePost, "moderator", now);
    expect(decision).toEqual({ ok: true, newStatus: "cancelled", transactions: [] });
  });

  it("F22: also when the receiver has disputed it", () => {
    const decision = decide(disputed, removePost, "moderator", now);
    expect(decision).toEqual({ ok: true, newStatus: "cancelled", transactions: [] });
  });

  it("F22: an agreement that has already ended is left as it is", () => {
    for (const status of ["completed", "cancelled", "expired"] as const) {
      expect(decide({ ...base, status }, removePost, "moderator", now)).toEqual({
        ok: false,
        code: "notActive",
      });
    }
  });
});

describe("isAgreementRunning", () => {
  it.each([
    ["accepted", true],
    ["disputed", true],
    ["completed", false],
    ["cancelled", false],
    ["expired", false],
  ] as const)("F9, F10: an agreement that is %s is running: %s", (status, running) => {
    expect(isAgreementRunning(status)).toBe(running);
  });
});
