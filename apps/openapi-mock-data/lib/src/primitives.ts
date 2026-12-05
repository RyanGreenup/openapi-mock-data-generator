import type { Faker } from "@faker-js/faker";

const dateLength = 10;
// Return JSON null for types with no supported primitive mapping.
// oxlint-disable-next-line unicorn/no-null
const unsupported = null;

function numberExample(
  faker: Faker,
  schema: Record<string, unknown>,
  integer: boolean,
): number {
  const { minimum, maximum } = schema;
  const upper = typeof maximum === "number" ? maximum : undefined;
  const min = typeof minimum === "number" ? minimum : Math.min(1, upper ?? 1);
  const max = upper ?? Math.max(100, min);
  return integer
    ? faker.number.int({ min: Math.ceil(min), max: Math.floor(max) })
    : faker.number.float({ min, max });
}

function stringExample(faker: Faker, format: unknown): string {
  switch (format) {
    case "date-time": {
      return faker.date.recent().toISOString();
    }
    case "date": {
      return faker.date.recent().toISOString().slice(0, dateLength);
    }
    case "email": {
      return faker.internet.email();
    }
    case "uuid": {
      return faker.string.uuid();
    }
    case "uri": {
      return faker.internet.url();
    }
    case "password": {
      return faker.internet.password();
    }
    default: {
      return faker.lorem.words({ min: 1, max: 3 });
    }
  }
}

/**
 * Sample a primitive using the declared type and format.
 * @param faker - Faker instance for this generation request.
 * @param schema - Primitive schema containing format or numeric bounds.
 * @param type - Effective schema type.
 * @returns A generated primitive or JSON null for unsupported types.
 */
function primitiveSample(
  faker: Faker,
  schema: Record<string, unknown>,
  type: unknown,
): unknown {
  switch (type) {
    case "integer": {
      return numberExample(faker, schema, true);
    }
    case "number": {
      return numberExample(faker, schema, false);
    }
    case "boolean": {
      return faker.datatype.boolean();
    }
    case "string": {
      return stringExample(faker, schema["format"]);
    }
    default: {
      return unsupported;
    }
  }
}

export { primitiveSample };
