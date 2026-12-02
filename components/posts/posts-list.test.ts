import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import type { Post } from "@/lib/posts";

import { PostsList } from "./posts-list";

import type { PostSearch } from "@/lib/post-search";

const SEARCH: PostSearch = { query: "", type: undefined, tagIds: [], sort: "newest", mine: false };

const base: Post = {
  id: "44444444-4444-4444-8444-444444444444",
  type: "offering",
  status: "open",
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

function render(post: Post | null, search: PostSearch = SEARCH, pages = 1) {
  return renderToStaticMarkup(
    createElement(PostsList, {
      posts: {
        items: post ? [post] : [],
        tagOptions: [],
        total: post ? pages : 0,
        pages,
        page: 1,
        offset: 0,
        firstItem: post ? 1 : 0,
        lastItem: post ? 1 : 0,
        unavailable: false,
      },
      search,
    }),
  );
}

describe("PostsList", () => {
  it("F9: the student's own post links to /proposals when proposals wait for an answer", () => {
    const html = render({ ...base, conversationCount: 3, pendingProposalCount: 2 });

    expect(html).toMatch(
      /<a [^>]*href="\/proposals"[^>]*>2 <span class="sr-only">proposals <\/span>waiting<span class="sr-only"> for your answer<\/span><\/a>/,
    );
    // Above the title's link, which covers the card, so a click reaches it.
    expect(html).toMatch(/<a class="[^"]*relative z-10[^"]*" href="\/proposals"/);
    expect(html).toContain("3 conversations");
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

  it("F6: a closed post under My posts is marked Closed, and an open one is not", () => {
    const mine = { ...SEARCH, mine: true };

    expect(render({ ...base, status: "closed", conversationCount: 0 }, mine)).toContain(
      ">Closed</span>",
    );
    expect(render({ ...base, conversationCount: 0 }, mine)).not.toContain("Closed");
  });

  it("F6: the page links keep My posts and the rest of the search", () => {
    const html = render(base, { ...SEARCH, query: "sql", mine: true }, 2);

    expect(html).toContain('href="/posts?q=sql&amp;mine=1&amp;page=2"');
  });

  it("F6: an empty My posts says that the student has no posts yet", () => {
    const html = render(null, { ...SEARCH, mine: true });

    expect(html).toContain("You have no posts yet");
    expect(html).not.toContain("Be the first");
  });
});
