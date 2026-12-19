/**
 * Behavioural tests for PagerDutyIntegration and PagerDutyTransport.
 *
 * axios is mocked so every HTTP call is asserted without touching the network.
 */
import axios from "axios";
import {
  PagerDutyIntegration,
  PagerDutyTransport,
  buildPagerDutyTransportFromEnv,
} from "../pagerduty-integration";
import type { AlertPayload } from "../alert-transport";

jest.mock("axios");

type MockClient = {
  get: jest.Mock;
  post: jest.Mock;
  put: jest.Mock;
};

const mockedAxios = axios as unknown as {
  create: jest.Mock;
  post: jest.Mock;
};

let client: MockClient;

function buildIntegration(integrationKey?: string): PagerDutyIntegration {
  return new PagerDutyIntegration("api-key", integrationKey);
}

const createRequest = {
  title: "Disk full",
  description: "Volume at 99%",
  severity: "critical" as const,
  service_id: "SVC1",
  labels: { team: "platform" },
};

const incidentRecord = {
  id: "PD1",
  incident_number: 42,
  title: "Disk full",
  description: "Volume at 99%",
  status: "triggered",
  created_at: "2026-01-01T00:00:00Z",
  updated_at: "2026-01-01T00:00:00Z",
  html_url: "https://pd.invalid/PD1",
};

beforeEach(() => {
  client = { get: jest.fn(), post: jest.fn(), put: jest.fn() };
  mockedAxios.create.mockReturnValue(client);
  mockedAxios.post.mockReset();
  delete process.env.PAGERDUTY_INTEGRATION_KEY;
  delete process.env.PAGERDUTY_API_KEY;
  delete process.env.PAGERDUTY_SERVICE_ID;
});

describe("PagerDutyIntegration construction", () => {
  it("configures an axios client with the API token header", () => {
    buildIntegration();
    expect(mockedAxios.create).toHaveBeenCalledWith(
      expect.objectContaining({
        baseURL: "https://api.pagerduty.com",
        headers: expect.objectContaining({
          Authorization: "Token token=api-key",
        }),
      }),
    );
  });

  it("falls back to PAGERDUTY_INTEGRATION_KEY from the environment", async () => {
    process.env.PAGERDUTY_INTEGRATION_KEY = "env-routing-key";
    mockedAxios.post.mockResolvedValue({
      data: { dedup_key: "dk-1", status: "success" },
    });

    await buildIntegration().createEvent("t", "d", "info");

    expect(mockedAxios.post).toHaveBeenCalledWith(
      "https://events.pagerduty.com/v2/enqueue",
      expect.objectContaining({ routing_key: "env-routing-key" }),
      expect.anything(),
    );
  });
});

describe("createIncident", () => {
  it("posts an incident and maps the response", async () => {
    client.post.mockResolvedValue({
      data: { incidents: [{ ...incidentRecord }] },
    });

    const result = await buildIntegration().createIncident(createRequest);

    expect(client.post).toHaveBeenCalledWith(
      "/incidents",
      expect.objectContaining({
        incidents: [
          expect.objectContaining({
            title: "Disk full",
            urgency: "high",
            severity: "critical",
            service: { id: "SVC1", type: "service_reference" },
            custom_fields: { team: "platform" },
          }),
        ],
      }),
    );
    expect(result).toMatchObject({
      id: "PD1",
      incident_number: 42,
      severity: "critical",
      service_id: "SVC1",
      urgency: "high",
    });
  });

  it("honours an explicit low urgency", async () => {
    client.post.mockResolvedValue({
      data: { incidents: [{ ...incidentRecord }] },
    });

    const result = await buildIntegration().createIncident({
      ...createRequest,
      urgency: "low",
    });

    expect(result.urgency).toBe("low");
  });

  it("wraps HTTP failures in a descriptive error", async () => {
    client.post.mockRejectedValue(new Error("500 upstream"));

    await expect(
      buildIntegration().createIncident(createRequest),
    ).rejects.toThrow(/Failed to create PagerDuty incident/);
  });
});

describe("incident state transitions", () => {
  it("acknowledges an incident with the supplied user", async () => {
    client.put.mockResolvedValue({ status: 200, data: {} });

    const result = await buildIntegration().acknowledgeIncident("PD1", "U9");

    expect(client.put).toHaveBeenCalledWith(
      "/incidents/PD1",
      expect.objectContaining({
        incidents: [
          expect.objectContaining({
            status: "acknowledged",
            acknowledgements: [
              expect.objectContaining({
                acknowledger: expect.objectContaining({ id: "U9" }),
              }),
            ],
          }),
        ],
      }),
    );
    expect(result).toEqual(
      expect.objectContaining({ success: true, incident_id: "PD1" }),
    );
  });

  it("defaults the acknowledger when no user is supplied", async () => {
    client.put.mockResolvedValue({ status: 200, data: {} });

    await buildIntegration().acknowledgeIncident("PD1");

    const body = client.put.mock.calls[0][1];
    expect(JSON.stringify(body)).toContain("monitoring-service");
  });

  it("reports a non-200 acknowledgement as unsuccessful", async () => {
    client.put.mockResolvedValue({ status: 202, data: {} });

    const result = await buildIntegration().acknowledgeIncident("PD1");
    expect(result.success).toBe(false);
  });

  it("resolves an incident", async () => {
    client.put.mockResolvedValue({ status: 200, data: {} });

    const result = await buildIntegration().resolveIncident("PD1");

    expect(client.put).toHaveBeenCalledWith(
      "/incidents/PD1",
      expect.objectContaining({
        incidents: [expect.objectContaining({ status: "resolved" })],
      }),
    );
    expect(result).toEqual(
      expect.objectContaining({ success: true, incident_id: "PD1" }),
    );
  });

  it("reports a failed resolve without throwing", async () => {
    client.put.mockRejectedValue(new Error("timeout"));

    const result = await buildIntegration().resolveIncident("PD1");
    expect(result.success).toBe(false);
  });

  it("assigns an incident to a user", async () => {
    client.put.mockResolvedValue({ status: 200, data: {} });

    const result = await buildIntegration().assignIncident("PD1", "U7");

    expect(result).toEqual(
      expect.objectContaining({
        success: true,
        incident_id: "PD1",
        assigned_to: "U7",
      }),
    );
  });

  it("reports a non-200 assignment as unsuccessful", async () => {
    client.put.mockResolvedValue({ status: 500, data: {} });
    const result = await buildIntegration().assignIncident("PD1", "U7");
    expect(result.success).toBe(false);
  });

  it("escalates an incident to a policy", async () => {
    client.put.mockResolvedValue({ status: 200, data: {} });

    const result = await buildIntegration().escalateIncident("PD1", "EP1");

    expect(result).toEqual(
      expect.objectContaining({ success: true, escalation_policy: "EP1" }),
    );
  });

  it("reports a non-200 escalation as unsuccessful", async () => {
    client.put.mockResolvedValue({ status: 400, data: {} });
    const result = await buildIntegration().escalateIncident("PD1", "EP1");
    expect(result.success).toBe(false);
  });
});

describe("reads", () => {
  it("fetches and maps an incident, applying defaults for missing fields", async () => {
    client.get.mockResolvedValue({
      data: {
        incident: {
          id: "PD1",
          incident_number: 42,
          title: "Disk full",
          status: "acknowledged",
          created_at: "c",
          updated_at: "u",
          html_url: "h",
          urgency: "high",
          assignments: [],
        },
      },
    });

    const incident = await buildIntegration().getIncident("PD1");

    expect(incident).toMatchObject({
      id: "PD1",
      description: "",
      severity: "unknown",
      service_id: "",
      assignments: [],
    });
  });

  it("wraps incident lookup failures", async () => {
    client.get.mockRejectedValue(new Error("404"));
    await expect(buildIntegration().getIncident("missing")).rejects.toThrow(
      /Failed to get incident/,
    );
  });

  it("maps on-call users, passing the schedule filter when given", async () => {
    client.get.mockResolvedValue({
      data: { oncalls: [{ user: { id: "U1", summary: "Ada" } }] },
    });

    const users = await buildIntegration().getOnCallUsers("SCH1");

    expect(client.get).toHaveBeenCalledWith("/oncalls", {
      params: { schedule_ids: ["SCH1"] },
    });
    expect(users).toEqual([{ id: "U1", name: "Ada" }]);
  });

  it("omits the schedule filter when none is supplied", async () => {
    client.get.mockResolvedValue({ data: { oncalls: [] } });
    await buildIntegration().getOnCallUsers();
    expect(client.get).toHaveBeenCalledWith("/oncalls", { params: {} });
  });

  it("returns an empty list when on-call lookup fails", async () => {
    client.get.mockRejectedValue(new Error("down"));
    await expect(buildIntegration().getOnCallUsers()).resolves.toEqual([]);
  });

  it("returns incident alerts, or an empty list when absent or failing", async () => {
    client.get.mockResolvedValueOnce({ data: { alerts: [{ id: "A1" }] } });
    await expect(buildIntegration().getIncidentAlerts("PD1")).resolves.toEqual([
      { id: "A1" },
    ]);

    client.get.mockResolvedValueOnce({ data: {} });
    await expect(buildIntegration().getIncidentAlerts("PD1")).resolves.toEqual(
      [],
    );

    client.get.mockRejectedValueOnce(new Error("down"));
    await expect(buildIntegration().getIncidentAlerts("PD1")).resolves.toEqual(
      [],
    );
  });

  it("returns a service, or null on failure", async () => {
    client.get.mockResolvedValueOnce({ data: { service: { id: "SVC1" } } });
    await expect(buildIntegration().getService("SVC1")).resolves.toEqual({
      id: "SVC1",
    });

    client.get.mockRejectedValueOnce(new Error("404"));
    await expect(buildIntegration().getService("nope")).resolves.toBeNull();
  });

  it("lists services and maps them to id and name", async () => {
    client.get.mockResolvedValueOnce({
      data: { services: [{ id: "S1", name: "API", extra: true }] },
    });
    await expect(buildIntegration().listServices()).resolves.toEqual([
      { id: "S1", name: "API" },
    ]);

    client.get.mockRejectedValueOnce(new Error("down"));
    await expect(buildIntegration().listServices()).resolves.toEqual([]);
  });

  it("tests the connection by status code", async () => {
    client.get.mockResolvedValueOnce({ status: 200 });
    await expect(buildIntegration().testConnection()).resolves.toBe(true);

    client.get.mockResolvedValueOnce({ status: 401 });
    await expect(buildIntegration().testConnection()).resolves.toBe(false);

    client.get.mockRejectedValueOnce(new Error("network"));
    await expect(buildIntegration().testConnection()).resolves.toBe(false);
  });
});

describe("writes that do not throw on failure", () => {
  it("adds a note and reports success or failure", async () => {
    client.post.mockResolvedValueOnce({ data: {} });
    await expect(
      buildIntegration().addNoteToIncident("PD1", "hi"),
    ).resolves.toBe(true);

    client.post.mockRejectedValueOnce(new Error("nope"));
    await expect(
      buildIntegration().addNoteToIncident("PD1", "hi"),
    ).resolves.toBe(false);
  });
});

describe("createEvent (Events API v2)", () => {
  it("enqueues a trigger event and returns the dedup key", async () => {
    mockedAxios.post.mockResolvedValue({
      data: { dedup_key: "dk-9", status: "success" },
    });

    const result = await buildIntegration("rk-1").createEvent(
      "Title",
      "Body",
      "error",
    );

    expect(mockedAxios.post).toHaveBeenCalledWith(
      "https://events.pagerduty.com/v2/enqueue",
      expect.objectContaining({
        routing_key: "rk-1",
        event_action: "trigger",
        payload: expect.objectContaining({
          summary: "Title",
          severity: "error",
        }),
      }),
      expect.anything(),
    );
    expect(result).toEqual({ event_id: "dk-9", status: "success" });
  });

  it("wraps enqueue failures", async () => {
    mockedAxios.post.mockRejectedValue(new Error("400"));
    await expect(
      buildIntegration().createEvent("t", "d", "info"),
    ).rejects.toThrow(/Failed to create PagerDuty event/);
  });
});

describe("PagerDutyTransport", () => {
  const alert: AlertPayload = {
    ruleId: "high-error-rate",
    severity: "critical",
    message: "Error rate 12%",
    context: { service: "api", count: 3 },
    timestamp: "2026-01-01T00:00:00Z",
  } as AlertPayload;

  it("forwards an alert as a PagerDuty incident with stringified labels", async () => {
    client.post.mockResolvedValue({
      data: { incidents: [{ ...incidentRecord }] },
    });
    const integration = buildIntegration();
    const transport = new PagerDutyTransport({
      integration,
      serviceId: "SVC-A",
      urgency: "low",
    });

    const results = await transport.send(alert);

    expect(results).toEqual([{ channel: "pagerduty", success: true }]);
    expect(client.post).toHaveBeenCalledWith(
      "/incidents",
      expect.objectContaining({
        incidents: [
          expect.objectContaining({
            title: "[CRITICAL] high-error-rate",
            urgency: "low",
            custom_fields: { service: "api", count: "3" },
          }),
        ],
      }),
    );
  });

  it("defaults urgency to high", async () => {
    client.post.mockResolvedValue({
      data: { incidents: [{ ...incidentRecord }] },
    });
    const transport = new PagerDutyTransport({
      integration: buildIntegration(),
      serviceId: "SVC-A",
    });

    await transport.send(alert);

    expect(client.post.mock.calls[0][1].incidents[0].urgency).toBe("high");
  });

  it("reports a failed delivery with the error message", async () => {
    client.post.mockRejectedValue(new Error("pd down"));
    const transport = new PagerDutyTransport({
      integration: buildIntegration(),
      serviceId: "SVC-A",
    });

    const results = await transport.send(alert);

    expect(results[0].success).toBe(false);
    expect(results[0].channel).toBe("pagerduty");
    expect(results[0].error).toMatch(/Failed to create PagerDuty incident/);
  });
});

describe("buildPagerDutyTransportFromEnv", () => {
  it("returns null unless both API key and service id are set", () => {
    expect(buildPagerDutyTransportFromEnv()).toBeNull();

    process.env.PAGERDUTY_API_KEY = "k";
    expect(buildPagerDutyTransportFromEnv()).toBeNull();
  });

  it("builds a transport when configured", () => {
    process.env.PAGERDUTY_API_KEY = "k";
    process.env.PAGERDUTY_SERVICE_ID = "SVC-ENV";

    expect(buildPagerDutyTransportFromEnv()).toBeInstanceOf(PagerDutyTransport);
  });
});
