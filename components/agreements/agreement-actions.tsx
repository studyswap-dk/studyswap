"use client";

import { useId, useState, useTransition } from "react";

import {
  type AgreementActionResult,
  cancelAgreement,
  confirmAgreement,
  markAgreementDone,
} from "@/app/actions/agreements";
import { DisputeAgreementButton } from "@/components/agreements/dispute-agreement-button";
import { cardTitleId } from "@/components/confirm/card-title-id";
import { useAnswerFocus, useConfirmFocus } from "@/components/confirm/use-confirm-focus";
import { useTexts } from "@/components/texts/texts-provider";
import { Button } from "@/components/ui/button";
import type { PartyAction } from "@/domain/agreement";

// F15: dispute needs a reason, so it has its own button with a form.
const BUTTONS: Record<
  Exclude<PartyAction, "dispute">,
  {
    label: string;
    pending: string;
    variant: "default" | "outline";
    run: (id: string) => Promise<AgreementActionResult>;
  }
> = {
  markDone: {
    label: "Mark help as given",
    pending: "Saving...",
    variant: "default",
    run: markAgreementDone,
  },
  confirm: {
    label: "Confirm help received",
    pending: "Confirming...",
    variant: "default",
    run: confirmAgreement,
  },
  // F11 outlined, so it does not compete with the action that moves the agreement on.
  cancel: {
    label: "Cancel agreement",
    pending: "Cancelling...",
    variant: "outline",
    run: cancelAgreement,
  },
};

// The page decides which actions the student may take, with availableActions() from
// domain/agreement.ts, which asks the same decide() the server uses. The server checks
// again, so a button that is out of date only gives a refusal.
//
// F11: cancelling cannot be undone, so the first press only asks the student to press
// again, as "Remove post" does in the moderation and "Close post" on a post.
export function AgreementActions({
  agreementId,
  actions,
}: {
  agreementId: string;
  actions: PartyAction[];
}) {
  const [isPending, startTransition] = useTransition();
  // Which button was pressed, so only that one says it is working. All of them are
  // disabled until the answer comes, so two actions cannot be sent at once.
  const [pressed, setPressed] = useState<PartyAction | null>(null);
  // The answer together with the action it answers, so the text matches that action.
  const [answer, setAnswer] = useState<{ kind: PartyAction; result: AgreementActionResult } | null>(
    null,
  );
  const [confirmCancel, setConfirmCancel] = useState(false);
  // NF5.1: the page follows the other party, so cancelling may stop being allowed while
  // the student is asked to confirm it. Then the question goes away by itself.
  const confirming = confirmCancel && actions.includes("cancel");
  const { safeRef, triggerRef } = useConfirmFocus(confirming);
  useAnswerFocus(answer, cardTitleId(agreementId));
  const explanationId = useId();
  const texts = useTexts().agreement;

  if (actions.length === 0 && answer === null) return null;

  function run(kind: Exclude<PartyAction, "dispute">) {
    setPressed(kind);
    setConfirmCancel(false);
    startTransition(async () => {
      setAnswer({ kind, result: await BUTTONS[kind].run(agreementId) });
    });
  }

  // NF1: the server answers with a code, and the text is chosen here for the student
  // who reads it.
  const message =
    answer === null
      ? null
      : answer.result.ok
        ? texts.done[answer.kind]
        : texts.refusal[answer.result.code];

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-2">
        {confirming ? (
          <>
            <Button
              size="sm"
              variant="destructive"
              aria-describedby={explanationId}
              onClick={() => run("cancel")}
            >
              Yes, cancel the agreement
            </Button>
            <Button
              ref={safeRef}
              size="sm"
              variant="outline"
              aria-describedby={explanationId}
              onClick={() => setConfirmCancel(false)}
            >
              Keep it
            </Button>
          </>
        ) : (
          actions.map((kind) => {
            if (kind === "dispute") {
              return (
                <DisputeAgreementButton
                  key={kind}
                  agreementId={agreementId}
                  disabled={isPending}
                  onAnswer={(result) => setAnswer({ kind, result })}
                />
              );
            }
            const button = BUTTONS[kind];
            return (
              <Button
                key={kind}
                ref={kind === "cancel" ? triggerRef : undefined}
                size="sm"
                variant={button.variant}
                disabled={isPending}
                onClick={() => {
                  if (kind !== "cancel") return run(kind);
                  setAnswer(null);
                  setConfirmCancel(true);
                }}
              >
                {isPending && pressed === kind ? button.pending : button.label}
              </Button>
            );
          })
        )}
      </div>
      {confirming ? (
        <p id={explanationId} className="text-sm text-muted-foreground">
          The agreement ends for both of you, and the reserved points are free again. It cannot be
          undone.
        </p>
      ) : null}
      {/* Always in the page, so a screen reader announces the message when it appears.
          <output> is a status region of its own. After a success the card itself shows
          the new state, so the message is only for screen readers and the same thing is
          not said twice. A refusal changes nothing on the card, so it is shown. */}
      <output
        aria-live="polite"
        className={
          answer === null
            ? "block text-sm text-muted-foreground"
            : answer.result.ok
              ? "sr-only"
              : "block text-sm text-destructive"
        }
      >
        {message}
      </output>
    </div>
  );
}
