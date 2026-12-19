/** Startup smoke coverage for the monitoring service entry point (#1875). */

import { afterAll, beforeAll, describe, expect, it } from "@jest/globals";
import type { Server } from "http";

describe("monitoring service startup", () => {
  let server: Server;
  let baseUrl: string;
  const previousPort = process.env.PORT;

  beforeAll(async () => {
    process.env.PORT = "0";
    jest.isolateModules(() => {
      ({ server } = require("../index") as { server: Server });
    });
    await new Promise<void>((resolve) => server.once("listening", resolve));

    const address = server.address();
    if (!address || typeof address === "string") {
      throw new Error("Monitoring service did not bind to a TCP port");
    }
    baseUrl = `http://127.0.0.1:${address.port}`;
  });

  afterAll(async () => {
    if (server?.listening) {
      await new Promise<void>((resolve, reject) =>
        server.close((error) => (error ? reject(error) : resolve())),
      );
    }
    if (previousPort === undefined) delete process.env.PORT;
    else process.env.PORT = previousPort;
  });

  it("starts the HTTP server and serves the liveness endpoint", async () => {
    const response = await fetch(`${baseUrl}/healthz`);

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual(
      expect.objectContaining({ status: "ok", timestamp: expect.any(String) }),
    );
  });
});
