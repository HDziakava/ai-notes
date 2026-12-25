import { afterEach, describe, expect, it, vi } from "vitest";
import { SERVER_NAME, startServer } from "./server.js";

describe("mcp server placeholder", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("exposes a server name", () => {
    expect(SERVER_NAME).toBe("ai-notes");
  });

  it("never writes to stdout", () => {
    const stdout = vi.spyOn(process.stdout, "write");
    const log = vi.spyOn(console, "log");
    vi.spyOn(console, "error").mockImplementation(() => undefined);

    startServer();

    expect(stdout).not.toHaveBeenCalled();
    expect(log).not.toHaveBeenCalled();
  });
});
