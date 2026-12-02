import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { ConversationItem } from "./conversation-item";

const NOW = new Date("2026-12-02T10:00:00Z");

function render(props: { agreement?: boolean; closed?: boolean; withMessage?: boolean }) {
  return renderToStaticMarkup(
    createElement(ConversationItem, {
      href: "/posts/44444444-4444-4444-8444-444444444444/conversations/x",
      name: "Test Student",
      about: "Help with SQL joins",
      lastMessage: props.withMessage
        ? { body: "Hi", createdAt: new Date("2026-12-02T09:00:00Z"), fromMe: false }
        : null,
      agreement: props.agreement,
      closed: props.closed,
      now: NOW,
    }),
  );
}

describe("ConversationItem", () => {
  it("F9: a conversation with a running agreement is marked, also for a screen reader", () => {
    const html = render({ agreement: true, withMessage: true });

    expect(html).toContain('Agreement<span class="sr-only"> with this student</span>');
    // Blue, like the proposals waiting on a post, so it stands out from "Closed".
    expect(html).toMatch(/<span[^>]*class="[^"]*bg-primary[^"]*"[^>]*>Agreement/);
  });

  it("F9: a conversation without a running agreement is not marked", () => {
    expect(render({ withMessage: true, closed: true })).not.toContain("Agreement");
  });

  it("F9: the mark is shown when no one has written yet and the post is open", () => {
    expect(render({ agreement: true })).toContain("Agreement");
  });
});
