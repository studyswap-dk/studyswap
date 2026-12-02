// Drizzle schema. drizzle.config.ts points here, and everything exported is part of it.
//
// neon_auth: Neon's tables, pulled in so our tables can reference users.
// They must stay exported: if a table disappears from here, `db:generate`
// thinks it was deleted and creates a migration that drops it from Neon.
export * from "./neon-auth";
export * from "./neon-auth-relations";

import { sql } from "drizzle-orm";
import {
  check,
  index,
  integer,
  pgEnum,
  pgTable,
  smallint,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

import { userInNeonAuth } from "./neon-auth";

// public: our own tables, added from the ER diagram in the report repo
// (assets/figures/er-diagram.drawio), one table per pull request.
// Table, column and enum names are camelCase, as decided for the whole database.
//
// After changing this file: `pnpm run db:generate --name <what_it_does>`, e.g.
// `--name create_post`, creates a migration in ./drizzle, and `pnpm run db:migrate`
// applies it to the database in DATABASE_URL_UNPOOLED. Without --name, Drizzle
// picks a random name.

export const postType = pgEnum("postType", ["seeking", "offering"]);
export const postStatus = pgEnum("postStatus", ["open", "closed", "removed"]);

export const post = pgTable(
  "post",
  {
    id: uuid().primaryKey().defaultRandom(),
    authorId: uuid()
      .notNull()
      .references(() => userInNeonAuth.id),
    type: postType().notNull(),
    title: text().notNull(),
    description: text().notNull(),
    status: postStatus().notNull().default("open"),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (table) => [index("post_status_createdAt_idx").on(table.status, table.createdAt)],
);

export const tag = pgTable("tag", {
  id: uuid().primaryKey().defaultRandom(),
  name: text().notNull().unique(),
});

export const postTag = pgTable(
  "postTag",
  {
    id: uuid().primaryKey().defaultRandom(),
    postId: uuid()
      .notNull()
      .references(() => post.id),
    tagId: uuid()
      .notNull()
      .references(() => tag.id),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    unique("postTag_postId_tagId_key").on(table.postId, table.tagId),
    index("postTag_tagId_idx").on(table.tagId),
  ],
);

export const profile = pgTable("profile", {
  id: uuid().primaryKey().defaultRandom(),
  userId: uuid()
    .notNull()
    .unique()
    .references(() => userInNeonAuth.id),
  programme: text().notNull(),
  createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp({ withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
});

// F8, F9: a student sends a proposal on someone else's post, and the author
// accepts or declines it. The rules that need other tables (not on your own post,
// enough available points, closing a seeking post) live in domain/proposal.ts.
export const proposalStatus = pgEnum("proposalStatus", [
  "pending",
  "accepted",
  "declined",
  "withdrawn",
]);

export const proposal = pgTable(
  "proposal",
  {
    id: uuid().primaryKey().defaultRandom(),
    postId: uuid()
      .notNull()
      .references(() => post.id),
    proposerId: uuid()
      .notNull()
      .references(() => userInNeonAuth.id),
    status: proposalStatus().notNull().default("pending"),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    // Set when the proposal is accepted, declined or withdrawn.
    decidedAt: timestamp({ withTimezone: true }),
  },
  (table) => [
    // F8: at most one unanswered proposal per student per post.
    uniqueIndex("proposal_postId_proposerId_pending_key")
      .on(table.postId, table.proposerId)
      .where(sql`${table.status} = 'pending'`),
    // F9: the author lists the proposals on a post.
    index("proposal_postId_status_idx").on(table.postId, table.status),
  ],
);

// NF3: the states of an agreement, the same as AgreementStatus in domain/agreement.ts.
// "Marked as done" (F13) is not a state of its own but accepted with helperConfirmedAt set.
export const agreementStatus = pgEnum("agreementStatus", [
  "accepted",
  "completed",
  "cancelled",
  "expired",
  "disputed",
]);

export const agreement = pgTable(
  "agreement",
  {
    id: uuid().primaryKey().defaultRandom(),
    // F9: an agreement is created when its proposal is accepted, at most one per proposal.
    proposalId: uuid()
      .notNull()
      .unique()
      .references(() => proposal.id),
    helperId: uuid()
      .notNull()
      .references(() => userInNeonAuth.id),
    receiverId: uuid()
      .notNull()
      .references(() => userInNeonAuth.id),
    // Who cancelled the agreement: a party (F11), or the moderator who upheld a dispute
    // (F16) or removed the post (F22).
    cancelledById: uuid().references(() => userInNeonAuth.id),
    points: integer().notNull(),
    status: agreementStatus().notNull().default("accepted"),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    // F14: the agreement expires if help is neither confirmed nor marked as done by then.
    expiresAt: timestamp({ withTimezone: true }).notNull(),
    // F13: the helper marked the help as done.
    helperConfirmedAt: timestamp({ withTimezone: true }),
    // F12: the receiver confirmed the help was given.
    receiverConfirmedAt: timestamp({ withTimezone: true }),
    // Set when the agreement becomes completed (F12, F13, F16).
    completedAt: timestamp({ withTimezone: true }),
    // Set when the agreement becomes cancelled (F11, F16, F22).
    cancelledAt: timestamp({ withTimezone: true }),
  },
  (table) => [
    check("agreement_points_positive", sql`${table.points} > 0`),
    check("agreement_parties_differ", sql`${table.helperId} <> ${table.receiverId}`),
    index("agreement_helperId_idx").on(table.helperId),
    index("agreement_receiverId_idx").on(table.receiverId),
  ],
);

// F15, F16: the receiver disputes the help, and a moderator upholds or rejects it.
// Saved and closed together with the agreement's status in applyAgreementAction.
export const disputeStatus = pgEnum("disputeStatus", ["open", "upheld", "rejected"]);

export const dispute = pgTable(
  "dispute",
  {
    id: uuid().primaryKey().defaultRandom(),
    // An agreement can only be disputed once.
    agreementId: uuid()
      .notNull()
      .unique()
      .references(() => agreement.id),
    reason: text().notNull(),
    status: disputeStatus().notNull().default("open"),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    // Who decided the dispute and when. Set together when it is no longer open.
    resolvedById: uuid().references(() => userInNeonAuth.id),
    resolvedAt: timestamp({ withTimezone: true }),
  },
  (table) => [
    check("dispute_reason_not_blank", sql`btrim(${table.reason}) <> ''`),
    // F16: a decided dispute always has both resolvedAt and resolvedById.
    check(
      "dispute_resolved_when_not_open",
      sql`(${table.status} = 'open') = (${table.resolvedAt} IS NULL) AND (${table.resolvedAt} IS NULL) = (${table.resolvedById} IS NULL)`,
    ),
    // F16: the moderator lists the open disputes, oldest first.
    index("dispute_status_createdAt_idx").on(table.status, table.createdAt),
  ],
);

// F17, F18: each party may review the other once after an agreement is completed.
export const review = pgTable(
  "review",
  {
    id: uuid().primaryKey().defaultRandom(),
    agreementId: uuid()
      .notNull()
      .references(() => agreement.id),
    reviewerId: uuid()
      .notNull()
      .references(() => userInNeonAuth.id),
    revieweeId: uuid()
      .notNull()
      .references(() => userInNeonAuth.id),
    score: smallint().notNull(),
    givenAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    unique("review_agreementId_reviewerId_key").on(table.agreementId, table.reviewerId),
    check("review_score_between_1_and_5", sql`${table.score} BETWEEN 1 AND 5`),
    check("review_parties_differ", sql`${table.reviewerId} <> ${table.revieweeId}`),
    index("review_revieweeId_idx").on(table.revieweeId),
  ],
);

// F10: one conversation per post per student who writes to its author. It begins
// with the first question on the post and continues through the proposal and the
// agreement, so a proposal or an agreement finds its conversation from the post
// and the proposer instead of storing a reference of its own.
export const conversation = pgTable(
  "conversation",
  {
    id: uuid().primaryKey().defaultRandom(),
    postId: uuid()
      .notNull()
      .references(() => post.id),
    // The student who writes to the author. Never the author; checked in domain/.
    participantId: uuid()
      .notNull()
      .references(() => userInNeonAuth.id),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    // F10: one conversation per post per student. Also covers the author's list
    // of conversations on a post.
    unique("conversation_postId_participantId_key").on(table.postId, table.participantId),
    // F10: a student's own conversations.
    index("conversation_participantId_idx").on(table.participantId),
  ],
);

// F10: a message in a conversation. Only the author of the post and the participant
// may read or send; that check needs the post and is done where the message is saved.
export const message = pgTable(
  "message",
  {
    id: uuid().primaryKey().defaultRandom(),
    conversationId: uuid()
      .notNull()
      .references(() => conversation.id),
    senderId: uuid()
      .notNull()
      .references(() => userInNeonAuth.id),
    body: text().notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check("message_body_not_blank", sql`btrim(${table.body}) <> ''`),
    // The conversation is read oldest first.
    index("message_conversationId_createdAt_idx").on(table.conversationId, table.createdAt),
  ],
);

// F2, NF2: each student has one point account. balance and reserved are derived
// figures: balance is the sum of the account's transactions, and reserved is the
// points of the agreements the student receives help in that are still running.
// Both are updated in the same database transaction as the change behind them.
export const pointAccount = pgTable(
  "pointAccount",
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: uuid()
      .notNull()
      .unique()
      .references(() => userInNeonAuth.id),
    // Starts at 0; the starting balance comes from the "initial" transaction.
    balance: integer().notNull().default(0),
    // Points bound by accepted agreements. They are still the student's but cannot be used again.
    reserved: integer().notNull().default(0),
    updatedAt: timestamp({ withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    check("pointAccount_reserved_nonnegative", sql`${table.reserved} >= 0`),
    // Points cannot be reserved beyond the balance, and the balance never goes below 0.
    check("pointAccount_reserved_within_balance", sql`${table.balance} >= ${table.reserved}`),
  ],
);

// "initial": the starting balance for a new user. "release": one of the two
// transactions that move points from the receiver to the helper (F12, F13, F16).
export const transactionType = pgEnum("transactionType", ["initial", "release"]);

export const pointTransaction = pgTable(
  "pointTransaction",
  {
    id: uuid().primaryKey().defaultRandom(),
    accountId: uuid()
      .notNull()
      .references(() => pointAccount.id),
    // The agreement that caused the transaction; none for "initial".
    agreementId: uuid().references(() => agreement.id),
    // Positive when points are added to the account, negative when they are taken.
    amount: integer().notNull(),
    type: transactionType().notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check("pointTransaction_amount_nonzero", sql`${table.amount} <> 0`),
    check(
      "pointTransaction_agreement_matches_type",
      sql`(${table.type} = 'initial') = (${table.agreementId} IS NULL)`,
    ),
    // F2: a student's account movements, newest first.
    index("pointTransaction_accountId_createdAt_idx").on(table.accountId, table.createdAt),
    // NF2: an agreement releases points once per account, so a second release is refused.
    uniqueIndex("pointTransaction_agreementId_accountId_key").on(
      table.agreementId,
      table.accountId,
    ),
    // NF2: the starting balance is given once per account.
    uniqueIndex("pointTransaction_accountId_initial_key")
      .on(table.accountId)
      .where(sql`${table.type} = 'initial'`),
  ],
);

// F20, F21, F22: a student reports a post that breaks the guidelines, and a moderator
// handles it: "resolved" when the post is removed, "dismissed" when it stays. The rules
// live in domain/report.ts.
export const reportStatus = pgEnum("reportStatus", ["open", "resolved", "dismissed"]);

export const report = pgTable(
  "report",
  {
    id: uuid().primaryKey().defaultRandom(),
    postId: uuid()
      .notNull()
      .references(() => post.id),
    reporterId: uuid()
      .notNull()
      .references(() => userInNeonAuth.id),
    reason: text().notNull(),
    status: reportStatus().notNull().default("open"),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    // The moderator who handled the report, and when. Set together when it stops being open.
    resolvedById: uuid().references(() => userInNeonAuth.id),
    resolvedAt: timestamp({ withTimezone: true }),
  },
  (table) => [
    check("report_reason_not_blank", sql`btrim(${table.reason}) <> ''`),
    // F21, F22: a report is open exactly when it has no resolvedAt, and resolvedAt and
    // resolvedById are always set together, so a handled report always says who
    // handled it.
    check(
      "report_handled_when_not_open",
      sql`(${table.status} = 'open') = (${table.resolvedAt} IS NULL) AND (${table.resolvedAt} IS NULL) = (${table.resolvedById} IS NULL)`,
    ),
    // F20: at most one open report per student per post.
    uniqueIndex("report_postId_reporterId_open_key")
      .on(table.postId, table.reporterId)
      .where(sql`${table.status} = 'open'`),
    // F21: the moderator lists the open reports, oldest first.
    index("report_status_createdAt_idx").on(table.status, table.createdAt),
  ],
);
