"use client";

import { useEffect, useRef } from "react";

// A confirmation that swaps the buttons in place, as ModerationActions, ClosePostButton,
// DisputeActions and AgreementActions do, removes the button that had focus, and the
// browser then puts focus on the page itself. A student on the keyboard would have to
// start from the top. This moves focus to the safe choice when the confirmation appears,
// so one more Enter keeps things as they were, and back to the button that asked when
// the student keeps them. After the action itself, the buttons may be gone, and the
// message in the <output> is announced instead.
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
