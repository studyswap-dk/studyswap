"use client";

import { useEffect, useId, useRef, useState, useTransition } from "react";

import { type DisputeResolutionResult, rejectDispute, upholdDispute } from "@/app/actions/disputes";
import { useConfirmFocus } from "@/components/confirm/use-confirm-focus";
import { useTexts } from "@/components/texts/texts-provider";
import { Button } from "@/components/ui/button";
import type { DisputeOutcome } from "@/domain/dispute";

const CHOICES: Record<
  DisputeOutcome,
  {
    label: string;
    confirm: string;
    explanation: string;
    run: (agreementId: string) => Promise<DisputeResolutionResult>;
  }
> = {
  rejected: {
    label: "The help was given",
    confirm: "Yes, release the points to the helper",
    explanation: "The dispute is rejected, and the points are released to the helper.",
    run: rejectDispute,
  },
  upheld: {
    label: "The help was not given",
    confirm: "Yes, return the points to the receiver",
    explanation:
      "The dispute is upheld, the agreement is cancelled, and the receiver gets the points back.",
    run: upholdDispute,
  },
};

// Refusals that mean another moderator already decided it, so the buttons are hidden.
type RefusalCode = Extract<DisputeResolutionResult, { ok: false }>["code"];
const DECIDED: readonly RefusalCode[] = ["notDisputed", "notFound"];

// F16: a decision moves points and cannot be undone, so the moderator confirms it first.
export function DisputeActions({ agreementId }: { agreementId: string }) {
  const [isPending, startTransition] = useTransition();
  const [chosen, setChosen] = useState<DisputeOutcome | null>(null);
  // The choice the moderator pressed last, so focus goes back to that button on Back.
  const [lastChosen, setLastChosen] = useState<DisputeOutcome | null>(null);
  const { safeRef, triggerRef } = useConfirmFocus(chosen !== null);
  const explanationId = useId();
  const [answer, setAnswer] = useState<{
    outcome: DisputeOutcome;
    result: DisputeResolutionResult;
  } | null>(null);
  // The buttons are disabled while the action runs, so focus has nowhere to go. When the
  // answer comes, focus moves to it, so a keyboard user goes on from this card instead of
  // from the top of the page, and a screen reader reads the receipt or the reason.
  const outputRef = useRef<HTMLOutputElement>(null);
  useEffect(() => {
    if (answer !== null) outputRef.current?.focus();
  }, [answer]);
  const texts = useTexts().dispute;

  // NF1: the server answers with a code, and the text is chosen here.
  const message =
    answer === null
      ? null
      : answer.result.ok
        ? texts.done[answer.outcome]
        : texts.refusal[answer.result.code];

  const decided = answer !== null && (answer.result.ok || DECIDED.includes(answer.result.code));

  // The confirmation closes before the call, as in ModerationActions, AgreementActions
  // and ClosePostButton.
  function run(outcome: DisputeOutcome) {
    setChosen(null);
    startTransition(async () => {
      setAnswer({ outcome, result: await CHOICES[outcome].run(agreementId) });
    });
  }

  return (
    // data-handled dims the card: see OpenDisputeCard.
    <div className="flex flex-col gap-2" data-handled={decided || undefined}>
      {decided ? null : chosen === null ? (
        <div className="flex flex-wrap gap-2">
          {(["rejected", "upheld"] as const).map((outcome) => (
            <Button
              key={outcome}
              ref={outcome === lastChosen ? triggerRef : undefined}
              size="sm"
              variant="outline"
              disabled={isPending}
              onClick={() => {
                setChosen(outcome);
                setLastChosen(outcome);
              }}
            >
              {isPending && outcome === lastChosen ? "Saving..." : CHOICES[outcome].label}
            </Button>
          ))}
        </div>
      ) : (
        <>
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              disabled={isPending}
              aria-describedby={explanationId}
              onClick={() => run(chosen)}
            >
              {CHOICES[chosen].confirm}
            </Button>
            <Button
              ref={safeRef}
              size="sm"
              variant="outline"
              disabled={isPending}
              aria-describedby={explanationId}
              onClick={() => setChosen(null)}
            >
              Back
            </Button>
          </div>
          {/* Below the buttons, as in ModerationActions and ClosePostButton. */}
          <p id={explanationId} className="text-sm text-muted-foreground">
            {CHOICES[chosen].explanation}
          </p>
        </>
      )}
      {/* Always in the page, so a screen reader announces the message. */}
      <output
        ref={outputRef}
        tabIndex={-1}
        aria-live="polite"
        className={
          answer?.result.ok === false
            ? "block text-sm text-destructive"
            : "block text-sm text-muted-foreground"
        }
      >
        {message}
      </output>
    </div>
  );
}
