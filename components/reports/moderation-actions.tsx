"use client";

import { useId, useState, useTransition } from "react";

import { dismissReports, type ModerationResult, removeReportedPost } from "@/app/actions/reports";
import { cardTitleId } from "@/components/confirm/card-title-id";
import { useAnswerFocus, useConfirmFocus } from "@/components/confirm/use-confirm-focus";
import { useDecidedElsewhere } from "@/components/moderation/decided-elsewhere";
import { useTexts } from "@/components/texts/texts-provider";
import { Button } from "@/components/ui/button";
import type { ModerationAction } from "@/domain/report";

const BUTTONS: Record<
  ModerationAction,
  {
    label: string;
    pending: string;
    variant: "destructive" | "outline";
    run: (postId: string) => Promise<ModerationResult>;
  }
> = {
  remove: {
    label: "Remove post",
    pending: "Removing...",
    variant: "destructive",
    run: removeReportedPost,
  },
  dismiss: {
    label: "Dismiss reports",
    pending: "Dismissing...",
    variant: "outline",
    run: dismissReports,
  },
};

// The refusals that mean the post was already handled, in another tab or by another
// moderator.
type RefusalCode = Extract<ModerationResult, { ok: false }>["code"];
const HANDLED: readonly RefusalCode[] = ["postNotFound", "noOpenReports"];

// F21, F22: what a moderator can do with a reported post. Removing it cannot be undone,
// so the first press only asks the moderator to press again.
export function ModerationActions({ postId }: { postId: string }) {
  const [isPending, startTransition] = useTransition();
  const [pressed, setPressed] = useState<ModerationAction | null>(null);
  const [confirmRemove, setConfirmRemove] = useState(false);
  // Decided elsewhere while the page was open, see StickyList. Then an open question goes
  // away by itself, as in AgreementActions.
  const decidedElsewhere = useDecidedElsewhere();
  const confirming = confirmRemove && !decidedElsewhere;
  const { safeRef, triggerRef } = useConfirmFocus(confirming);
  const explanationId = useId();
  const [answer, setAnswer] = useState<{
    action: ModerationAction;
    result: ModerationResult;
  } | null>(null);
  useAnswerFocus(answer, cardTitleId(postId));
  const texts = useTexts().moderation;

  // After a success, or a refusal that means someone else got there first, nothing more can
  // be done with the post, so the buttons are hidden and the card is dimmed.
  const handled = answer !== null && (answer.result.ok || HANDLED.includes(answer.result.code));
  // Decided elsewhere, not here: the buttons give way to what a click would have said. Not
  // while an action runs, because the new list can come just before its own answer. Not
  // announced: it appears after the moderator's action on another card, whose title then
  // has focus and whose receipt is read.
  const goneElsewhere = decidedElsewhere && !handled && !isPending;

  // NF1: the server answers with a code, and the text is chosen here. An earlier refusal
  // is left out once the post was decided elsewhere.
  const message =
    answer === null || goneElsewhere
      ? null
      : answer.result.ok
        ? texts.done[answer.action]
        : texts.refusal[answer.result.code];

  function run(action: ModerationAction) {
    setPressed(action);
    setConfirmRemove(false);
    startTransition(async () => {
      setAnswer({ action, result: await BUTTONS[action].run(postId) });
    });
  }

  return (
    // data-handled dims the card: see ReportedPostCard on /moderation.
    <div className="flex flex-col gap-2" data-handled={handled || decidedElsewhere || undefined}>
      {handled ? null : goneElsewhere ? (
        <p className="text-sm text-muted-foreground">{texts.refusal.noOpenReports}</p>
      ) : (
        <div className="flex flex-wrap gap-2">
          {confirming ? (
            <>
              <Button
                size="sm"
                variant="destructive"
                aria-describedby={explanationId}
                onClick={() => run("remove")}
              >
                Yes, remove the post
              </Button>
              <Button
                ref={safeRef}
                size="sm"
                variant="outline"
                aria-describedby={explanationId}
                onClick={() => setConfirmRemove(false)}
              >
                Keep it
              </Button>
            </>
          ) : (
            (["remove", "dismiss"] as const).map((action) => {
              const button = BUTTONS[action];
              return (
                <Button
                  key={action}
                  ref={action === "remove" ? triggerRef : undefined}
                  size="sm"
                  variant={button.variant}
                  disabled={isPending}
                  onClick={() => {
                    if (action !== "remove") return run(action);
                    // A reason from an earlier try does not belong under the new question.
                    setAnswer(null);
                    setConfirmRemove(true);
                  }}
                >
                  {isPending && pressed === action ? button.pending : button.label}
                </Button>
              );
            })
          )}
        </div>
      )}
      {confirming ? (
        <p id={explanationId} className="text-sm text-muted-foreground">
          The post and its conversations are hidden, and running agreements on it are cancelled
          without moving points.
        </p>
      ) : null}
      {/* Always in the page, so a screen reader announces the message when it appears. */}
      <output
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
