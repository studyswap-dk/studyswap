import { describe, expect, it } from "vitest";

import { mergeKept } from "./merge-kept";

const item = (id: string, version = 1) => ({ id, version });

describe("mergeKept", () => {
  it("F16, F21, F22: keeps an item the server no longer sends, in its old place", () => {
    const previous = [item("a"), item("b"), item("c")];

    expect(mergeKept(previous, [item("a"), item("c")])).toEqual(previous);
  });

  it("F16, F21, F22: keeps every item when the server sends none", () => {
    const previous = [item("a"), item("b")];

    expect(mergeKept(previous, [])).toEqual(previous);
  });

  it("F16, F21, F22: takes the server's new version of an item it still sends", () => {
    expect(mergeKept([item("a"), item("b")], [item("a", 2), item("b")])).toEqual([
      item("a", 2),
      item("b"),
    ]);
  });

  it("F16, F21, F22: puts a new item last, after the kept ones", () => {
    expect(mergeKept([item("a"), item("b")], [item("c"), item("b")])).toEqual([
      item("a"),
      item("b"),
      item("c"),
    ]);
  });

  it("F16, F21, F22: keeps the server's order for several new items", () => {
    expect(mergeKept([item("a")], [item("c"), item("b")])).toEqual([
      item("a"),
      item("c"),
      item("b"),
    ]);
  });

  it("F16, F21, F22: shows the server's list as it is when nothing was shown before", () => {
    const next = [item("b"), item("a")];

    expect(mergeKept([], next)).toEqual(next);
  });

  it("F16, F21, F22: is empty when nothing was shown and the server sends nothing", () => {
    expect(mergeKept([], [])).toEqual([]);
  });
});
