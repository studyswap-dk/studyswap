"use client";

import { createContext, useContext } from "react";

// F16, F21, F22: whether the card around an action was decided elsewhere, so the server
// no longer sends it: by another moderator, or because removing a post decided its
// disputes (F22). StickyList sets it for each card it keeps. Outside StickyList it is
// false, so the actions work as they always did.
export const DecidedElsewhereContext = createContext(false);

export function useDecidedElsewhere() {
  return useContext(DecidedElsewhereContext);
}
