import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import type { Post } from "@/lib/posts";

import { PostsList } from "./posts-list";

const SEARCH = { query: "", type: undefined, tagIds: [], sort: "newest" as const };

const base: Post = {
  id: "44444444-4444-4444-8444-444444444444",
  type: "offering",
  title: "Help with SQL joins",
  description: "I can explain joins.",
  tags: [],
  createdAt: new Date("2026-11-30T12:00:00Z"),
  authorName: "Test Student",
  authorProgramme: null,
  conversationCount: null,
  pendingProposalCount: null,
  authorRating: null,
};

function render(post: Post) {
  return renderToStaticMarkup(
    createElement(PostsList, {
      posts: {
        items: [post],
        tagOptions: [],
        total: 1,
        pages: 1,
        page: 1,
        offset: 0,
        firstItem: 1,
        lastItem: 1,
        unavailable: false,
      },
      search: SEARCH,
    }),
  );
}

describe("PostsList", () => {
  it("F9: the student's own post links to /proposals when proposals wait for an answer", () => {
    const html = render({ ...base, conversationCount: 3, pendingProposalCount: 2 });

    expect(html).toMatch(/<a [^>]*href="\/proposals"[^>]*>2 proposals waiting<\/a>/);
    // Above the title's link, which covers the card, so a click reaches it.
    expect(html).toMatch(/<a class="[^"]*relative z-10[^"]*" href="\/proposals"/);
    expect(html).toContain("3 conversations");
  });

  it("F9: says proposal in the singular when one waits", () => {
    expect(render({ ...base, conversationCount: 1, pendingProposalCount: 1 })).toContain(
      "1 proposal waiting",
    );
  });

  it("F9: the student's own post shows no link when nothing waits", () => {
    const html = render({ ...base, conversationCount: 1, pendingProposalCount: 0 });

    expect(html).not.toContain('href="/proposals"');
    expect(html).toContain("1 conversation");
  });

  it("F9: another student's post never shows the proposals waiting for its author", () => {
    const html = render({ ...base, authorRating: { average: 4, count: 2 } });

    expect(html).not.toContain('href="/proposals"');
    expect(html).not.toContain("conversation");
  });
});
