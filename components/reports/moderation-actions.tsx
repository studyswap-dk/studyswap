"use client";

import { useEffect, useId, useRef, useState, useTransition } from "react";

import { dismissReports, type ModerationResult, removeReportedPost } from "@/app/actions/reports";
import { useConfirmFocus } from "@/components/confirm/use-confirm-focus";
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
  const { safeRef, triggerRef } = useConfirmFocus(confirmRemove);
  const explanationId = useId();
  const [answer, setAnswer] = useState<{
    action: ModerationAction;
    result: ModerationResult;
  } | null>(null);
  // The buttons are disabled while the action runs, so focus has nowhere to go. When the
  // answer comes, focus moves to it, so a keyboard user goes on from this card instead of
  // from the top of the page, and a screen reader reads the receipt or the reason.
  const outputRef = useRef<HTMLOutputElement>(null);
  useEffect(() => {
    if (answer !== null) outputRef.current?.focus();
  }, [answer]);
  const texts = useTexts().moderation;

  // NF1: the server answers with a code, and the text is chosen here.
  const message =
    answer === null
      ? null
      : answer.result.ok
        ? texts.done[answer.action]
        : texts.refusal[answer.result.code];

  // After a success, or a refusal that means someone else got there first, nothing more can
  // be done with the post, so the buttons are hidden and the card is dimmed.
  const handled = answer !== null && (answer.result.ok || HANDLED.includes(answer.result.code));

  function run(action: ModerationAction) {
    setPressed(action);
    setConfirmRemove(false);
    startTransition(async () => {
      setAnswer({ action, result: await BUTTONS[action].run(postId) });
    });
  }

  return (
    // data-handled dims the card: see ReportedPostCard on /moderation.
    <div className="flex flex-col gap-2" data-handled={handled || undefined}>
      {handled ? null : (
        <div className="flex flex-wrap gap-2">
          {confirmRemove ? (
            <>
              <Button
                size="sm"
                variant="destructive"
                disabled={isPending}
                aria-describedby={explanationId}
                onClick={() => run("remove")}
              >
                Yes, remove the post
              </Button>
              <Button
                ref={safeRef}
                size="sm"
                variant="outline"
                disabled={isPending}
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
                  onClick={() => (action === "remove" ? setConfirmRemove(true) : run(action))}
                >
                  {isPending && pressed === action ? button.pending : button.label}
                </Button>
              );
            })
          )}
        </div>
      )}
      {confirmRemove ? (
        <p id={explanationId} className="text-sm text-muted-foreground">
          The post and its conversations are hidden, and running agreements on it are cancelled
          without moving points.
        </p>
      ) : null}
      {/* Always in the page, so a screen reader announces the message when it appears. */}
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
