#!/usr/bin/env node

import type { CommandDef } from "citty";

import tab from "@bomb.sh/tab/citty";
import { generateMockResponses } from "@ryangreenup/openapi-mock-data-lib";
import { defineCommand, runMain } from "citty";
import { readFile, writeFile } from "node:fs/promises";
import { parse } from "yaml";

const createCliCommand = (): CommandDef =>
  defineCommand({
    meta: {
      description: "Generate mock data from an OpenAPI spec",
      name: "openapi-mock-data-cli",
      version: "0.0.1",
    },
    subCommands: {
      generate: defineCommand({
        args: {
          spec: {
            description: "Path to a JSON or YAML OpenAPI document.",
            required: true,
            type: "positional",
          },
          output: {
            alias: "o",
            description: "Write JSON to this path instead of stdout.",
            type: "string",
          },
          seed: {
            description: "Integer seed for reproducible samples.",
            type: "string",
          },
          count: {
            default: "1",
            description:
              "Number of fixtures per response. Must be a positive integer.",
            type: "string",
          },
        } as const,
        meta: {
          description: "Generate JSON response fixtures.",
          name: "generate",
        },
        run: async ({ args }) => {
          const seed = args.seed === undefined ? undefined : Number(args.seed);
          if (
            seed !== undefined &&
            (args.seed?.trim() === "" || !Number.isSafeInteger(seed))
          ) {
            throw new Error("--seed must be a safe integer");
          }
          const spec: unknown = parse(await readFile(args.spec, "utf8"));
          const responses = generateMockResponses(
            spec,
            seed === undefined
              ? { count: Number(args.count) }
              : { seed, count: Number(args.count) },
          );
          // JSON.stringify requires null to request indentation without a replacer.
          // oxlint-disable-next-line unicorn/no-null
          const json = `${JSON.stringify(responses, null, 2)}\n`;
          if (args.output === undefined) {
            process.stdout.write(json);
          } else {
            await writeFile(args.output, json);
          }
        },
      }),
    },
  });

/**
 * Run the generator or shell completion command.
 * @param args - Command line arguments without the executable and script.
 * @returns A promise that resolves when the command finishes.
 */
async function main(args: string[] = process.argv.slice(2)): Promise<void> {
  const command = createCliCommand();
  await tab(command);
  await runMain(command, { rawArgs: args });
}

if (import.meta.main) {
  try {
    await main();
  } catch (error: unknown) {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  }
}

export { createCliCommand, main };
