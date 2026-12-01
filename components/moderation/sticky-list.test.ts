import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { useDecidedElsewhere } from "./decided-elsewhere";
import { type StickyItem, StickyList } from "./sticky-list";

// Only the first render can run here, without a browser. That a card stays when a new
// list from the server leaves it out is checked by hand on a preview, see the pull request.
function render(items: StickyItem[]) {
  return renderToStaticMarkup(
    createElement(StickyList, { items, empty: "Nothing here", done: "No more here." }),
  );
}

// Prints what useDecidedElsewhere() gives inside the list.
function Probe() {
  return createElement("p", null, `decided elsewhere: ${useDecidedElsewhere()}`);
}

const card = (id: string): StickyItem => ({ id, node: createElement("p", null, `Card ${id}`) });

describe("StickyList", () => {
  it("F16, F21, F22: shows the empty state when the server sends nothing", () => {
    const html = render([]);

    expect(html).toBe("Nothing here");
  });

  it("F16, F21, F22: shows the cards in the server's order, without the done line", () => {
    const html = render([card("b"), card("a")]);

    expect(html).toContain("<p>Card b</p>");
    expect(html.indexOf("Card b")).toBeLessThan(html.indexOf("Card a"));
    expect(html).not.toContain("Nothing here");
    expect(html).not.toContain("No more here.");
  });

  // false is also the default outside StickyList, so this only guards against the list
  // marking a card as decided on the first render. That a card the server drops is marked
  // needs a second list from the server and is checked by hand on a preview.
  it("F16, F21, F22: does not mark a card the server sends as decided elsewhere on the first render", () => {
    const html = render([{ id: "a", node: createElement(Probe) }]);

    expect(html).toContain("decided elsewhere: false");
  });
});
