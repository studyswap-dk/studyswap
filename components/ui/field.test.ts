import { describe, expect, it } from "vitest";

import { fieldIds } from "./field";

describe("fieldIds", () => {
  it("NF1: names the error and the description after the control", () => {
    const ids = fieldIds("title", { error: true, description: true });
    expect(ids.errorId).toBe("title-error");
    expect(ids.descriptionId).toBe("title-description");
  });

  it("NF1: points at both when both are on the screen, the error first", () => {
    expect(fieldIds("reason", { error: true, description: true }).describedBy).toBe(
      "reason-error reason-description",
    );
  });

  it("NF1: points only at the description when there is no error", () => {
    expect(fieldIds("title", { error: false, description: true }).describedBy).toBe(
      "title-description",
    );
  });

  it("NF1: points only at the error when the error takes the description's place", () => {
    expect(fieldIds("title", { error: true, description: false }).describedBy).toBe("title-error");
  });

  it("NF1: points at nothing when neither is on the screen", () => {
    expect(fieldIds("type", { error: false, description: false }).describedBy).toBeUndefined();
  });
});
