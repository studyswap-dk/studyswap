"use client";

import { useEffect, useRef } from "react";

// A confirmation that swaps the buttons in place, as ModerationActions, ClosePostButton,
// DisputeActions and AgreementActions do, removes the button that had focus, and the
// browser then puts focus on the page itself. A student on the keyboard would have to
// start from the top. This moves focus to the safe choice when the confirmation appears,
// so one more Enter keeps things as they were, and back to the button that asked when
// the student keeps them. After the action itself, useAnswerFocus takes over.
export function useConfirmFocus(confirming: boolean) {
  const safeRef = useRef<HTMLButtonElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const wasConfirming = useRef(false);

  useEffect(() => {
    // After React has drawn the new buttons, so the one to focus exists.
    if (confirming) safeRef.current?.focus();
    // Only when the student leaves a confirmation, not when the page is first drawn.
    else if (wasConfirming.current) triggerRef.current?.focus();
    wasConfirming.current = confirming;
  }, [confirming]);

  return { safeRef, triggerRef };
}

// While an action runs, its buttons are disabled, and after it they may be gone, so focus
// falls to the page and a keyboard user would start from the top. When the answer comes,
// this moves focus to the title of the card the action belongs to, so the student goes
// on from there. Not to the <output> with the answer: it is a live region, and a screen
// reader could then read the answer twice, once for the focus and once for the update.
// The title gets the id from cardTitleId() and tabIndex={-1}, so it can take focus
// without being a stop for Tab. A cleared answer (null) moves nothing. preventScroll,
// because the title of a tall card may be above the screen while the student clicked
// at its bottom, and the page must not jump under the mouse. The next Tab scrolls.
export function useAnswerFocus(answer: unknown, titleId: string) {
  useEffect(() => {
    if (answer !== null) document.getElementById(titleId)?.focus({ preventScroll: true });
  }, [answer, titleId]);
}
