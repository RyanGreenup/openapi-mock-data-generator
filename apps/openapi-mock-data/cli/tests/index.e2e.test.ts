import type { SpawnSyncReturns } from "node:child_process";

import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";

vi.setConfig({ testTimeout: 10_000 });

const run = (...args: string[]): SpawnSyncReturns<string> =>
  spawnSync(process.execPath, ["./dist/index.mjs", ...args], {
    encoding: "utf8",
  });

describe("cli", () => {
  it("generates seeded fixtures from YAML to stdout or a JSON file", () => {
    const dir = mkdtempSync(join(tmpdir(), "openapi-mock-data-"));
    try {
      const spec = join(dir, "openapi.yaml");
      const output = join(dir, "responses.json");
      writeFileSync(
        spec,
        `openapi: 3.0.3
paths:
  /users:
    get:
      responses:
        '200':
          content:
            application/json:
              schema:
                type: string
                format: email
`,
      );
      const stdout = run("generate", spec, "--seed", "42", "--count", "3");
      const fixtures: unknown = JSON.parse(stdout.stdout);
      const email: unknown = expect.stringMatching(/^[^@]+@[^@]+$/u);

      expect(stdout).toMatchObject({ status: 0, stderr: "" });
      expect(fixtures).toMatchObject(
        Array.from({ length: 3 }, () => ({
          method: "GET",
          path: "/users",
          status: "200",
          body: email,
        })),
      );
      expect(
        run("generate", spec, "--seed", "42", "--count", "3", "-o", output),
      ).toMatchObject({ status: 0, stderr: "", stdout: "" });
      expect(readFileSync(output, "utf8")).toBe(stdout.stdout);

      const defaultRun = run("generate", spec, "--seed", "42");
      const defaultFixtures: unknown = JSON.parse(defaultRun.stdout);

      expect(defaultFixtures).toHaveLength(1);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("reports invalid seeds without emitting JSON", () => {
    const invalid = run("generate", "unused.yaml", "--seed", "not-an-integer");

    expect(invalid).toMatchObject({ status: 1, stdout: "" });
    expect(invalid.stderr).toContain("--seed must be a safe integer");
  });

  it.each(["bash", "zsh", "fish", "powershell"])(
    "generates a %s completion script",
    (shell) => {
      const { stdout, stderr, status } = run("complete", shell);

      expect({ status, stderr }).toStrictEqual({ status: 0, stderr: "" });
      expect(stdout).toContain("openapi-mock-data-cli");
    },
  );

  it("includes generation options in the completion definition", () => {
    const { stdout, stderr, status } = run("complete", "fig");

    expect({ status, stderr }).toStrictEqual({ status: 0, stderr: "" });
    expect(stdout).toContain('"name": "openapi-mock-data-cli generate"');
    expect(stdout).toContain('"--output"');
    expect(stdout).toContain('"--count"');
  });
});
