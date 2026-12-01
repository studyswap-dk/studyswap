import { eq } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";

import { db } from "@/db";
import { agreement, post, proposal, userInNeonAuth } from "@/db/schema";
import { DEFAULT_LOCALE, getTexts } from "@/lib/texts";

import { helpGivenMail } from "./help-given-mail";
import { sendMail, type SendMailResult } from "./resend";

const helperUser = alias(userInNeonAuth, "helperUser");
const receiverUser = alias(userInNeonAuth, "receiverUser");

export type HelpGivenMailResult =
  | SendMailResult
  | { ok: false; code: "notFound" | "notMarkedDone" };

// NF5.2, F13: mails the receiver that the helper has marked the help as given. Not for one
// student: markAgreementDone calls it after runAgreementAction has accepted the helper's
// markDone, with the id it checked. It reads the agreement again, so the mail says what
// is saved, and it sends nothing if the agreement has ended in the meantime, for example
// because the receiver confirmed at once.
export async function sendHelpGivenMail(agreementId: string): Promise<HelpGivenMailResult> {
  const appUrl = process.env.APP_URL;
  if (!appUrl) {
    console.info("APP_URL is not set, so the mail was not sent.");
    return { ok: false, code: "notConfigured" };
  }

  const [row] = await db
    .select({
      status: agreement.status,
      helperConfirmedAt: agreement.helperConfirmedAt,
      postTitle: post.title,
      helperName: helperUser.name,
      receiverName: receiverUser.name,
      receiverEmail: receiverUser.email,
    })
    .from(agreement)
    .innerJoin(proposal, eq(agreement.proposalId, proposal.id))
    .innerJoin(post, eq(proposal.postId, post.id))
    .innerJoin(helperUser, eq(agreement.helperId, helperUser.id))
    .innerJoin(receiverUser, eq(agreement.receiverId, receiverUser.id))
    .where(eq(agreement.id, agreementId))
    .limit(1);

  if (!row) return { ok: false, code: "notFound" };
  if (row.status !== "accepted" || row.helperConfirmedAt === null) {
    return { ok: false, code: "notMarkedDone" };
  }

  const mail = helpGivenMail(
    {
      receiverName: row.receiverName,
      helperName: row.helperName,
      postTitle: row.postTitle,
      helperConfirmedAt: row.helperConfirmedAt,
      appUrl,
    },
    getTexts(DEFAULT_LOCALE).mail.helpGiven,
  );
  // One mail per agreement: markDone can only succeed once, and the key keeps Resend
  // from sending it twice if the call is repeated.
  return sendMail(row.receiverEmail, mail, `help-given/${agreementId}`);
}
