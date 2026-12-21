import { parseEnv } from "./env";

describe("parseEnv", () => {
  it("applies defaults and converts boolean flags to booleans", () => {
    expect(parseEnv({})).toMatchObject({
      NEXT_PUBLIC_API_URL: "http://localhost:3001",
      NEXT_PUBLIC_APP_URL: "http://localhost:3000",
      NEXT_PUBLIC_ENVIRONMENT: "development",
      NEXT_PUBLIC_ENABLE_ANALYTICS: false,
      NEXT_PUBLIC_ENABLE_DEBUG: false,
      NEXT_PUBLIC_LOG_LEVEL: "info",
    });
  });

  it("parses configured values into the typed shape", () => {
    expect(
      parseEnv({
        NEXT_PUBLIC_API_URL: "https://api.example.com",
        NEXT_PUBLIC_APP_URL: "https://example.com",
        NEXT_PUBLIC_ENVIRONMENT: "production",
        NEXT_PUBLIC_ENABLE_ANALYTICS: "true",
        NEXT_PUBLIC_ENABLE_DEBUG: "false",
        NEXT_PUBLIC_LOG_LEVEL: "warn",
        NEXT_PUBLIC_WS_URL: "wss://api.example.com/socket",
      }),
    ).toMatchObject({
      NEXT_PUBLIC_ENVIRONMENT: "production",
      NEXT_PUBLIC_ENABLE_ANALYTICS: true,
      NEXT_PUBLIC_ENABLE_DEBUG: false,
      NEXT_PUBLIC_LOG_LEVEL: "warn",
      NEXT_PUBLIC_WS_URL: "wss://api.example.com/socket",
    });
  });

  it.each([
    [{ NEXT_PUBLIC_API_URL: "not a url" }, "NEXT_PUBLIC_API_URL"],
    [{ NEXT_PUBLIC_ENVIRONMENT: "preview" }, "NEXT_PUBLIC_ENVIRONMENT"],
    [{ NEXT_PUBLIC_ENABLE_DEBUG: "yes" }, "NEXT_PUBLIC_ENABLE_DEBUG"],
    [{ NEXT_PUBLIC_LOG_LEVEL: "trace" }, "NEXT_PUBLIC_LOG_LEVEL"],
    [{ NEXT_PUBLIC_WS_URL: "http://[" }, "NEXT_PUBLIC_WS_URL"],
  ])("rejects invalid settings and names the field", (input, field) => {
    expect(() => parseEnv(input as Record<string, string>)).toThrow(
      field as string,
    );
  });
});
