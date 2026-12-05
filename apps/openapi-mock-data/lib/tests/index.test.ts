import { describe, expect, it, vi } from "vitest";

import { generateMockResponses } from "../src/index.js";

vi.setConfig({ testTimeout: 5000 });

// Keep JSON null distinct from missing example values.
// oxlint-disable-next-line unicorn/no-null
const jsonNull = null;

describe("generateMockResponses", () => {
  it("samples referenced schemas reproducibly and preserves explicit examples", () => {
    const spec = {
      openapi: "3.1.0",
      components: {
        schemas: {
          User: {
            type: "object",
            properties: {
              id: { type: "string", format: "uuid" },
              age: { type: "integer", minimum: 18, maximum: 18 },
              friend: { $ref: "#/components/schemas/User" },
            },
          },
        },
      },
      paths: {
        "/users/{id}": {
          get: {
            responses: {
              "200": {
                content: {
                  "application/json": {
                    schema: { $ref: "#/components/schemas/User" },
                  },
                },
              },
              "404": {
                content: {
                  "application/json": {
                    example: jsonNull,
                    schema: { type: "string" },
                  },
                },
              },
            },
          },
        },
      },
    };

    const results = generateMockResponses(spec, { seed: 1 });

    expect(results).toStrictEqual(generateMockResponses(spec, { seed: 1 }));
    expect(results[0]?.body).not.toStrictEqual(
      generateMockResponses(spec, { seed: 2 })[0]?.body,
    );

    const uuid: unknown = expect.stringMatching(/^[\da-f-]{36}$/u);

    expect(results).toMatchObject([
      {
        method: "GET",
        path: "/users/{id}",
        status: "200",
        body: {
          id: uuid,
          age: 18,
          friend: jsonNull,
        },
      },
      { status: "404", body: jsonNull },
    ]);
  });

  it("generates the requested count for every response without replacing explicit examples", () => {
    const spec = {
      openapi: "3.1.0",
      paths: {
        "/items": {
          get: {
            responses: {
              "200": {
                content: {
                  "application/json": {
                    schema: { type: "string", format: "uuid" },
                  },
                },
              },
              "404": {
                content: { "application/json": { example: "Not found" } },
              },
            },
          },
        },
      },
    };
    const options = { seed: 2, count: 3 };
    const fixtures = generateMockResponses(spec, options);
    const generated = fixtures.filter(({ status }) => status === "200");
    const explicit = fixtures.filter(({ status }) => status === "404");

    expect(generated).toHaveLength(3);
    expect(new Set(generated.map(({ body }) => body)).size).toBe(3);
    expect(explicit.map(({ body }) => body)).toStrictEqual([
      "Not found",
      "Not found",
      "Not found",
    ]);
    expect(fixtures).toStrictEqual(generateMockResponses(spec, options));
  });

  it.each([
    0,
    -1,
    1.5,
    Number.NaN,
    Number.POSITIVE_INFINITY,
    Number.MAX_SAFE_INTEGER + 1,
  ])("rejects invalid fixture count %s", (count) => {
    expect(() =>
      generateMockResponses({ openapi: "3.1.0", paths: {} }, { count }),
    ).toThrow("Fixture count must be a positive safe integer");
  });

  it("selects Swagger response examples using the preferred media type", () => {
    expect(
      generateMockResponses({
        swagger: "2.0",
        paths: {
          "/items": {
            get: {
              responses: {
                "200": {
                  examples: {
                    "text/plain": "text",
                    "application/json": { items: [] },
                  },
                },
              },
            },
          },
        },
      }),
    ).toMatchObject([{ mediaType: "application/json", body: { items: [] } }]);
  });
});
