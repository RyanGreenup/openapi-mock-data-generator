import { runCommand } from "citty";
import { describe, expect, it, vi } from "vitest";

import { createCliCommand } from "../src/index.js";

vi.setConfig({ testTimeout: 5000 });

describe("generation arguments", () => {
  it("rejects fractional seeds before opening the spec", async () => {
    await expect(
      runCommand(createCliCommand(), {
        rawArgs: ["generate", "unused.yaml", "--seed", "1.5"],
      }),
    ).rejects.toThrow("--seed must be a safe integer");
  });
});
