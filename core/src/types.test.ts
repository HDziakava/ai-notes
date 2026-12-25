import { describe, expect, it } from "vitest";
import { CreateNoteInputSchema } from "./types.js";

describe("CreateNoteInputSchema", () => {
  it("accepts a valid note", () => {
    const result = CreateNoteInputSchema.safeParse({ title: "Hello", content: "" });
    expect(result.success).toBe(true);
  });

  it("rejects an empty title", () => {
    const result = CreateNoteInputSchema.safeParse({ title: "", content: "x" });
    expect(result.success).toBe(false);
  });
});
