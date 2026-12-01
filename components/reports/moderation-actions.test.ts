import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { DecidedElsewhereContext } from "@/components/moderation/decided-elsewhere";
import { TextsProvider } from "@/components/texts/texts-provider";
import { en } from "@/lib/texts/en";

import { ModerationActions } from "./moderation-actions";

// The buttons call Server Actions; rendering only needs them to exist.
vi.mock("@/app/actions/reports", () => ({
  removeReportedPost: vi.fn<() => Promise<{ ok: true }>>(),
  dismissReports: vi.fn<() => Promise<{ ok: true }>>(),
}));

const POST_ID = "44444444-4444-4444-8444-444444444444";

function render(decidedElsewhere: boolean) {
  const actions = createElement(ModerationActions, { postId: POST_ID });
  const inList = createElement(DecidedElsewhereContext, { value: decidedElsewhere }, actions);
  return renderToStaticMarkup(createElement(TextsProvider, { texts: en }, inList));
}

describe("ModerationActions", () => {
  it("F21, F22: the moderator can remove the post or dismiss its reports", () => {
    const html = render(false);

    expect(html).toContain("Remove post");
    expect(html).toContain("Dismiss reports");
    expect(html).not.toContain("data-handled");
  });

  it("F21, F22: a post decided elsewhere shows that its reports were handled, without the buttons", () => {
    const html = render(true);

    expect(html).toContain(en.moderation.refusal.noOpenReports);
    expect(html).not.toContain("Remove post");
    expect(html).not.toContain("Dismiss reports");
    // The card is dimmed like one the moderator decided here.
    expect(html).toContain("data-handled");
  });
});
