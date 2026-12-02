import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import type { PostSearch as PostSearchValues } from "@/lib/post-search";

import { PostSearch } from "./post-search";

const SEARCH: PostSearchValues = {
  query: "",
  type: undefined,
  tagIds: [],
  sort: "newest",
  mine: false,
};

function render(search: PostSearchValues) {
  return renderToStaticMarkup(createElement(PostSearch, { search, tagOptions: [] }));
}

describe("PostSearch", () => {
  it("F6: My posts is a toggle that is off, and sends nothing, when the address has no mine=1", () => {
    const html = render(SEARCH);

    expect(html).toMatch(/<button[^>]*aria-pressed="false"[^>]*>.*My posts<\/button>/);
    expect(html).not.toContain('name="mine"');
  });

  it("F6: My posts is pressed, and the form keeps it, when the address has mine=1", () => {
    const html = render({ ...SEARCH, mine: true });

    expect(html).toMatch(/<button[^>]*aria-pressed="true"[^>]*>.*My posts<\/button>/);
    expect(html).toContain('<input type="hidden" name="mine" value="1"/>');
  });
});
