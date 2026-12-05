import type { Faker as FakerInstance } from "@faker-js/faker";

import { en, Faker } from "@faker-js/faker";

import { primitiveSample } from "./primitives.js";

type Fields = Record<string, unknown>;
interface Context {
  document: Fields;
  faker: FakerInstance;
  count: number;
  responses: MockResponse[];
}
interface Branch {
  depth: number;
  seen: Set<string>;
}
interface MockResponse {
  method: string;
  path: string;
  status: string;
  mediaType: string | undefined;
  body: unknown;
}

const methods = new Set([
  "get",
  "put",
  "post",
  "delete",
  "options",
  "head",
  "patch",
  "trace",
]);
const mediaPreference = ["application/json", "text/plain", "application/xml"];
const maxDepth = 8;
const maxItems = 5;
// JSON fixtures represent absent bodies and recursive leaves explicitly.
// oxlint-disable-next-line unicorn/no-null
const emptyBody = null;

function isFields(value: unknown): value is Fields {
  return typeof value === "object" && Boolean(value) && !Array.isArray(value);
}

function fields(value: unknown): Fields {
  return isFields(value) ? value : {};
}

function preferred(types: unknown[]): string | undefined {
  return (
    mediaPreference.find((type) => types.includes(type)) ??
    types.find((type): type is string => typeof type === "string")
  );
}

// Only local references are resolved; generation never fetches remote schemas.
function resolve(
  document: Fields,
  value: unknown,
  seen = new Set<string>(),
): Fields {
  let node = fields(value);
  while (typeof node["$ref"] === "string") {
    const ref = node["$ref"];
    if (!ref.startsWith("#/") || seen.has(ref)) {
      return {};
    }
    seen.add(ref);
    let target: unknown = document;
    for (const token of decodeURIComponent(ref.slice(2)).split("/")) {
      const key = token.replaceAll("~1", "/").replaceAll("~0", "~");
      const entries = fields(target);
      target = Object.hasOwn(entries, key) ? entries[key] : undefined;
    }
    node = fields(target);
  }
  return node;
}

function properties(document: Fields, schema: Fields, branch: Branch): Fields {
  if (branch.depth > maxDepth) {
    return {};
  }
  const parts: unknown[] = Array.isArray(schema["allOf"])
    ? schema["allOf"]
    : [];
  const combined: Fields = Object.create(null) as Fields; // oxlint-disable-line unicorn/no-null, typescript/no-unsafe-type-assertion
  for (const part of parts) {
    const seen = new Set(branch.seen);
    Object.assign(
      combined,
      properties(document, resolve(document, part, seen), {
        depth: branch.depth + 1,
        seen,
      }),
    );
  }
  return Object.assign(combined, fields(schema["properties"]));
}

function nestedSample(
  context: Context,
  value: unknown,
  branch: Branch,
): unknown {
  return sample(context, value, {
    depth: branch.depth + 1,
    seen: new Set(branch.seen),
  });
}

function typedSample(
  context: Context,
  schema: Fields,
  branch: Branch,
): unknown {
  const type: unknown = Array.isArray(schema["type"])
    ? schema["type"][0]
    : schema["type"];
  if (
    type === "object" ||
    schema["properties"] !== undefined ||
    schema["allOf"] !== undefined
  ) {
    const entries = Object.entries(
      properties(context.document, schema, branch),
    );
    return Object.fromEntries(
      entries.map(([key, child]) => [
        key,
        nestedSample(context, child, branch),
      ]),
    );
  }
  if (type === "array") {
    const { minItems, maxItems: limit } = schema;
    const min = typeof minItems === "number" ? minItems : 2;
    const max = typeof limit === "number" ? limit : maxItems;
    const length = Math.max(0, Math.min(min, max, maxItems));
    return Array.from({ length }, () =>
      nestedSample(context, schema["items"], branch),
    );
  }
  return primitiveSample(context.faker, schema, type);
}

// Example precedence and primitive mappings follow Bruno's mock example generator.
function sample(context: Context, value: unknown, branch: Branch): unknown {
  if (branch.depth > maxDepth) {
    return emptyBody;
  }
  const schema = resolve(context.document, value, branch.seen);
  const enumeration: unknown[] = Array.isArray(schema["enum"])
    ? schema["enum"]
    : [];
  for (const fixed of [
    schema["example"],
    schema["const"],
    schema["default"],
    enumeration[0],
  ]) {
    if (fixed !== undefined) {
      return fixed;
    }
  }
  const alternatives: unknown[] = Array.isArray(schema["oneOf"])
    ? schema["oneOf"]
    : [];
  const choices: unknown[] = Array.isArray(schema["anyOf"])
    ? schema["anyOf"]
    : [];
  const [choice] = alternatives.length > 0 ? alternatives : choices;
  return choice === undefined
    ? typedSample(context, schema, branch)
    : nestedSample(context, choice, branch);
}

function responseBody(
  context: Context,
  response: Fields,
  mediaType: string,
): unknown {
  const media = fields(fields(response["content"])[mediaType]);
  const swaggerExample = fields(response["examples"])[mediaType];
  const example = resolve(
    context.document,
    Object.values(fields(media["examples"]))[0],
  );
  for (const candidate of [
    media["example"],
    example["value"],
    swaggerExample,
  ]) {
    if (candidate !== undefined) {
      return candidate;
    }
  }
  const schema = media["schema"] ?? response["schema"];
  return sample(context, schema, { depth: 0, seen: new Set() });
}

function appendOperationResponses(
  context: Context,
  operation: Fields,
  route: Pick<MockResponse, "method" | "path">,
): void {
  const produces = operation["produces"] ?? context.document["produces"];
  const fallback = Array.isArray(produces) ? preferred(produces) : undefined;
  for (const [status, entry] of Object.entries(
    fields(operation["responses"]),
  )) {
    if (status !== "default") {
      const response = resolve(context.document, entry);
      const content = fields(response["content"]);
      const examples = fields(response["examples"]);
      const mediaType =
        preferred(Object.keys(content)) ??
        preferred(Object.keys(examples)) ??
        fallback;
      for (let index = 0; index < context.count; index += 1) {
        const body = responseBody(context, response, mediaType ?? "");
        context.responses.push({ ...route, status, mediaType, body });
      }
    }
  }
}

/**
 * Build JSON fixtures from the response examples or schemas in a parsed OpenAPI document.
 * @param spec - Parsed OpenAPI or Swagger document.
 * @param options - Optional Faker seed and positive fixture count per response (default: 1).
 * @returns Fixtures grouped by operation response, using its preferred media type.
 */
function generateMockResponses(
  spec: unknown,
  options: { seed?: number; count?: number } = {},
): MockResponse[] {
  const document = fields(spec);
  if (
    typeof document["openapi"] !== "string" &&
    document["swagger"] !== "2.0"
  ) {
    throw new Error("Expected an OpenAPI or Swagger document");
  }
  const count = options.count ?? 1;
  if (!Number.isSafeInteger(count) || count < 1) {
    throw new RangeError("Fixture count must be a positive safe integer");
  }
  const faker = new Faker({ locale: en });
  if (options.seed !== undefined) {
    faker.seed(options.seed);
    faker.setDefaultRefDate("2025-01-01T00:00:00.000Z");
  }
  const context: Context = { document, faker, count, responses: [] };
  for (const [path, item] of Object.entries(fields(document["paths"]))) {
    for (const [method, operation] of Object.entries(resolve(document, item))) {
      if (methods.has(method)) {
        appendOperationResponses(context, fields(operation), {
          method: method.toUpperCase(),
          path,
        });
      }
    }
  }
  return context.responses;
}

export { type MockResponse, generateMockResponses };
