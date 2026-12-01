import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { cardTitleId } from "@/components/confirm/card-title-id";
import { TextsProvider } from "@/components/texts/texts-provider";
import { en } from "@/lib/texts/en";

import { AgreementCard } from "./agreement-card";
import type { PartyAction } from "@/domain/agreement";
import type { AgreementListItem } from "@/lib/agreements";

// The buttons call Server Actions, which reach the database. Rendering only needs them
// to exist.
vi.mock("@/app/actions/agreements", () => ({
  confirmAgreement: vi.fn<() => Promise<{ ok: true }>>(),
  markAgreementDone: vi.fn<() => Promise<{ ok: true }>>(),
  cancelAgreement: vi.fn<() => Promise<{ ok: true }>>(),
  disputeAgreement: vi.fn<() => Promise<{ ok: true }>>(),
}));

const HELPER = "11111111-1111-4111-8111-111111111111";
const RECEIVER = "22222222-2222-4222-8222-222222222222";

const agreement: AgreementListItem = {
  id: "33333333-3333-4333-8333-333333333333",
  helperId: HELPER,
  receiverId: RECEIVER,
  status: "accepted",
  points: 2,
  expiresAt: new Date("2026-10-31T12:00:00Z"),
  helperConfirmedAt: null,
  receiverConfirmedAt: null,
  createdAt: new Date("2026-10-24T12:00:00Z"),
  completedAt: null,
  cancelledAt: null,
  reviewedByMe: false,
  helperName: "Helper Student",
  receiverName: "Receiver Student",
  post: { id: "44444444-4444-4444-8444-444444444444", title: "Math tutoring", status: "open" },
  proposerId: HELPER,
  dispute: null,
};

function render(entry: AgreementListItem, userId: string, actions: PartyAction[]) {
  const card = createElement(AgreementCard, { agreement: entry, userId, actions });
  return renderToStaticMarkup(createElement(TextsProvider, { texts: en }, card));
}

describe("AgreementCard", () => {
  it("F12: the receiver sees who helps and the button to confirm", () => {
    const html = render(agreement, RECEIVER, ["confirm"]);

    expect(html).toContain("Helper Student helps you");
    expect(html).toContain("Confirm help received");
    expect(html).not.toContain("Mark help as given");
    expect(html).toContain(
      'href="/posts/44444444-4444-4444-8444-444444444444/conversations/11111111-1111-4111-8111-111111111111"',
    );
  });

  it("F13: once the help is marked as given, the helper reads that the receiver must confirm", () => {
    const html = render(
      { ...agreement, helperConfirmedAt: new Date("2026-10-25T12:00:00Z") },
      HELPER,
      [],
    );

    expect(html).toContain("You help Receiver Student");
    expect(html).toContain("You marked the help as given");
    expect(html).toContain("when Receiver Student confirms");
    expect(html).toContain("automatically on 26 Oct 2026");
  });

  it("F12, F13: once the help is marked as given, the receiver reads that they must confirm", () => {
    const html = render(
      { ...agreement, helperConfirmedAt: new Date("2026-10-25T12:00:00Z") },
      RECEIVER,
      ["confirm"],
    );

    expect(html).toContain("Helper Student marked the help as given");
    expect(html).toContain("when you confirm");
    expect(html).not.toContain("the receiver confirms");
    expect(html).toContain("Confirm help received");
  });

  it("F14: an expired agreement says when it expired and that the points were returned", () => {
    const html = render({ ...agreement, status: "expired" }, RECEIVER, []);

    expect(html).toContain("Expired on 31 Oct 2026");
    expect(html).toContain("The reserved points were returned");
  });

  it("F12: a completed agreement says when it was completed, and one point is singular", () => {
    const html = render(
      {
        ...agreement,
        status: "completed",
        points: 1,
        receiverConfirmedAt: new Date("2026-10-25T12:00:00Z"),
        completedAt: new Date("2026-10-25T12:00:00Z"),
      },
      RECEIVER,
      [],
    );

    expect(html).toContain("Completed on 25 Oct 2026");
    expect(html).toContain(">point</span>");
    expect(html).not.toContain(">points</span>");
  });

  it("F17: a party can open a review for a completed agreement", () => {
    const html = render({ ...agreement, status: "completed" }, RECEIVER, []);

    expect(html).toContain(`href="/reviews/${agreement.id}"`);
    expect(html).toContain("Review Helper Student");
  });

  it("F17: a completed agreement has no review link after this party has reviewed", () => {
    const html = render({ ...agreement, status: "completed", reviewedByMe: true }, RECEIVER, []);

    expect(html).not.toContain(`href="/reviews/${agreement.id}"`);
  });

  it("F22: a removed post's title and the link to the conversation are hidden", () => {
    const html = render(
      { ...agreement, post: { ...agreement.post, status: "removed" } },
      RECEIVER,
      [],
    );

    expect(html).toContain("Post removed");
    expect(html).not.toContain("Math tutoring");
    expect(html).not.toContain("Open the conversation");
  });

  it("F15: once the help is marked as given, the receiver can dispute it", () => {
    const html = render(
      { ...agreement, helperConfirmedAt: new Date("2026-10-25T12:00:00Z") },
      RECEIVER,
      ["confirm", "dispute"],
    );

    expect(html).toContain("Confirm help received");
    expect(html).toContain(">Dispute</button>");
    // The window to dispute closes when the points are released automatically.
    expect(html).toContain("Until then, you can dispute it");
  });

  it("F15: both parties of a disputed agreement read the reason", () => {
    const disputed: AgreementListItem = {
      ...agreement,
      status: "disputed",
      helperConfirmedAt: new Date("2026-10-25T12:00:00Z"),
      dispute: { reason: "The helper never showed up.", status: "open" },
    };

    const forHelper = render(disputed, HELPER, []);
    expect(forHelper).toContain("Receiver Student has disputed that the help was given");
    expect(forHelper).toContain("The helper never showed up.");

    const forReceiver = render(disputed, RECEIVER, []);
    expect(forReceiver).toContain("You have disputed that the help was given");
    expect(forReceiver).toContain("The helper never showed up.");
  });

  it("F16: an upheld dispute tells the receiver that the points were returned", () => {
    const html = render(
      {
        ...agreement,
        status: "cancelled",
        cancelledAt: new Date("2026-10-26T12:00:00Z"),
        dispute: { reason: "The helper never showed up.", status: "upheld" },
      },
      RECEIVER,
      [],
    );

    expect(html).toContain("A moderator upheld your dispute");
  });

  it("F16: a rejected dispute tells the helper that the points were released", () => {
    const html = render(
      {
        ...agreement,
        status: "completed",
        completedAt: new Date("2026-10-26T12:00:00Z"),
        dispute: { reason: "The helper never showed up.", status: "rejected" },
      },
      HELPER,
      [],
    );

    expect(html).toContain("A moderator found that the help was given");
    expect(html).toContain("released to you");
  });

  it("F16: an upheld dispute tells the helper that the points were returned to the receiver", () => {
    const html = render(
      {
        ...agreement,
        status: "cancelled",
        cancelledAt: new Date("2026-10-26T12:00:00Z"),
        dispute: { reason: "The helper never showed up.", status: "upheld" },
      },
      HELPER,
      [],
    );

    expect(html).toContain("A moderator upheld the dispute");
    expect(html).toContain(`returned to ${agreement.receiverName}`);
  });

  it("F16: a rejected dispute tells the receiver that the points were released to the helper", () => {
    const html = render(
      {
        ...agreement,
        status: "completed",
        completedAt: new Date("2026-10-26T12:00:00Z"),
        dispute: { reason: "The helper never showed up.", status: "rejected" },
      },
      RECEIVER,
      [],
    );

    expect(html).toContain("A moderator found that the help was given");
    expect(html).toContain(`released to ${agreement.helperName}`);
  });

  it("F16, F22: a dispute closed because the post was removed reads as a removed post", () => {
    const html = render(
      {
        ...agreement,
        status: "cancelled",
        cancelledAt: new Date("2026-10-26T12:00:00Z"),
        post: { ...agreement.post, status: "removed" },
        dispute: { reason: "The helper never showed up.", status: "upheld" },
      },
      RECEIVER,
      [],
    );

    expect(html).not.toContain("A moderator upheld your dispute");
    expect(html).toContain("Cancelled on 26 Oct 2026");
  });

  it("F12: the title can take focus, so AgreementActions can move focus there after an action", () => {
    const html = render(agreement, RECEIVER, ["confirm"]);

    // The <h2> itself, with both the id useAnswerFocus looks for and tabIndex -1.
    expect(html).toMatch(new RegExp(`<h2[^>]*id="${cardTitleId(agreement.id)}"[^>]*tabindex="-1"`));
  });
});
