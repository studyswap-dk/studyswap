import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { ReviewRating } from "./review-rating";

function render(average: number, count: number, single = false) {
  return renderToStaticMarkup(createElement(ReviewRating, { summary: { average, count }, single }));
}

function fills(html: string) {
  return [...html.matchAll(/data-fill="([^"]+)"/g)].map((match) => Number(match[1]));
}

describe("ReviewRating", () => {
  it("F18: a student with reviews shows the average and how many reviews it is from", () => {
    const html = render(4.5, 2);

    expect(html).toContain("4.5 / 5");
    expect(html).toContain("(2 reviews)");
    expect(html).toContain('aria-label="4.5 out of 5 stars from 2 reviews"');
  });

  it("F18: a student without reviews says so instead of showing zero stars", () => {
    const html = render(0, 0);

    expect(html).toContain("No reviews yet.");
    expect(html).not.toContain("/ 5");
  });

  it("F18: 4.5 fills four stars and half of the fifth", () => {
    expect(fills(render(4.5, 2))).toEqual([1, 1, 1, 1, 0.5]);
  });

  it("F18: the stars follow the average rounded to one decimal, like the text", () => {
    const html = render(3.26, 3);

    expect(html).toContain("3.3 / 5");
    expect(fills(html).map((fill) => Math.round(fill * 10) / 10)).toEqual([1, 1, 1, 0.3]);
  });

  it("F18: a whole average is shown without a decimal", () => {
    const html = render(4, 1);

    expect(html).toContain("4 / 5");
    expect(html).toContain("(1 review)");
    expect(fills(html)).toEqual([1, 1, 1, 1]);
  });

  it("F17: a single review's own score is shown without how many reviews it is from", () => {
    const html = render(4, 1, true);

    expect(html).toContain("4 / 5");
    expect(html).not.toContain("review)");
    expect(html).toContain('aria-label="4 out of 5 stars"');
  });
});
