"use client";

import { type ReactNode, useState } from "react";

import { DecidedElsewhereContext } from "@/components/moderation/decided-elsewhere";
import { mergeKept } from "@/components/moderation/merge-kept";

export type StickyItem = { id: string; node: ReactNode };

// F16, F21, F22: a list on /moderation whose cards stay while the page is open. Any
// revalidatePath in a Server Action draws the current page again, whatever the path, so
// the server's list drops a card the moment the moderator decides it. This list keeps
// the card, in its place, so the actions in it keep their state: the card stays dimmed
// with the receipt, and the list does not jump under the mouse. A card the server no
// longer sends, but the moderator did not decide here, was decided elsewhere: by another
// moderator, or because removing a post decided its disputes (F22). The list tells the
// actions in that card through DecidedElsewhereContext, and they dim it and show what a
// click would have said, in place of the buttons. Loading the page again starts from the
// server's list, so decided cards are gone.
export function StickyList({
  items,
  empty,
  done,
}: {
  items: StickyItem[];
  // Shown when the server sends nothing and no card was shown since the page was loaded.
  empty: ReactNode;
  // Shown under the kept cards when the server sends nothing, so the moderator sees that
  // the list is done without loading the page again.
  done: ReactNode;
}) {
  // The server's last list, to see when a new one arrives. Updating state while rendering
  // is how React adjusts state to new props without an extra render.
  const [serverItems, setServerItems] = useState(items);
  const [kept, setKept] = useState(items);
  if (items !== serverItems) {
    setServerItems(items);
    setKept(mergeKept(kept, items));
  }

  if (kept.length === 0) return empty;
  const sent = new Set(items.map((item) => item.id));
  return (
    <>
      <ul className="flex flex-col gap-4">
        {kept.map((item) => (
          <li key={item.id}>
            <DecidedElsewhereContext value={!sent.has(item.id)}>
              {item.node}
            </DecidedElsewhereContext>
          </li>
        ))}
      </ul>
      {items.length === 0 ? <p className="text-sm text-muted-foreground">{done}</p> : null}
    </>
  );
}
