import {
  Redacted,
  loadJwtSecret,
  setSecretProvider,
  type SecretProvider,
} from "../shared-secrets";

const STRONG_SECRET = "a".repeat(40);

function providerWith(
  values: Record<string, string | undefined>,
): SecretProvider {
  return { get: (key) => values[key] };
}

describe("Redacted", () => {
  it("never exposes the raw value through string or JSON coercion", () => {
    const secret = new Redacted("super-secret-value");

    expect(String(secret)).toBe("[REDACTED]");
    expect(JSON.stringify({ secret })).toBe('{"secret":"[REDACTED]"}');
  });

  it("only returns the raw value through an explicit reveal()", () => {
    expect(new Redacted("value").reveal()).toBe("value");
  });
});

describe("loadJwtSecret", () => {
  afterEach(() => setSecretProvider(null));

  it("returns a valid secret from the active provider", () => {
    setSecretProvider(providerWith({ JWT_SECRET: STRONG_SECRET }));

    expect(loadJwtSecret()).toBe(STRONG_SECRET);
  });

  it("throws when the secret is missing or blank", () => {
    setSecretProvider(providerWith({ JWT_SECRET: "   " }));

    expect(() => loadJwtSecret()).toThrow(
      "Secret 'JWT_SECRET' is required but not set",
    );
  });

  it("rejects well-known default values", () => {
    setSecretProvider(providerWith({ JWT_SECRET: "test-secret" }));

    expect(() => loadJwtSecret()).toThrow(/default\/example value/);
  });
});
