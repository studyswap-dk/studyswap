import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { DashboardNavigation } from "./dashboard-navigation";

// The navigation marks the page the student is on. The tests render it on /posts unless
// they say otherwise.
let pathname = "/posts";
vi.mock("next/navigation", () => ({ usePathname: () => pathname }));

function render(pendingProposals: number, on = "/posts") {
  pathname = on;
  return renderToStaticMarkup(
    createElement(DashboardNavigation, { isModerator: false, pendingProposals }),
  );
}

describe("DashboardNavigation", () => {
  it("F9, NF5: shows how many proposals wait for the student's answer at Proposals", () => {
    const html = render(2);

    expect(html).toMatch(/Proposals<span aria-hidden="true"[^>]*>2<\/span>/);
    expect(html).toContain('<span class="sr-only">, 2 proposals waiting for your answer</span>');
    // Below xl the links are in the menu, so its button says it too.
    expect(html).toContain(
      'aria-label="Open navigation menu, 2 proposals waiting for your answer"',
    );
  });

  it("F9, NF5: says proposal in the singular when one waits", () => {
    expect(render(1)).toContain("1 proposal waiting for your answer");
  });

  it("F9, NF5: shows no number when nothing waits", () => {
    const html = render(0);

    expect(html).not.toContain("waiting for your answer");
    expect(html).toContain('aria-label="Open navigation menu"');
  });

  it("F9, NF5: inverts the number on Proposals when the student is on /proposals", () => {
    const onPosts = render(2);
    const onProposals = render(2, "/proposals");

    expect(onPosts).toMatch(/bg-primary text-primary-foreground[^"]*">2</);
    expect(onProposals).toMatch(/bg-primary-foreground text-primary[^"]*">2</);
  });
});
