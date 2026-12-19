/**
 * Route-level tests for the monitoring-service HTTP API (src/index.ts).
 *
 * The real Express app is started on an isolated port so the full middleware
 * and handler stack is exercised. PagerDuty is mocked so no network calls are
 * made, and the notifier transports are the in-memory doubles from notifier.ts.
 */
import axios from "axios";
import { emailTransport, slackTransport } from "../notifier";

const mockCreateIncident = jest.fn();

jest.mock("../pagerduty-integration", () => {
  const actual = jest.requireActual("../pagerduty-integration");
  return {
    ...actual,
    PagerDutyIntegration: jest.fn().mockImplementation(() => ({
      createIncident: mockCreateIncident,
    })),
  };
});

// Isolated port; set before importing index so the server binds to it.
const TEST_PORT = 9098;
process.env.PORT = String(TEST_PORT);
process.env.PAGERDUTY_API_KEY = "test-pd-key";
process.env.PAGERDUTY_SERVICE_ID = "test-service";

// eslint-disable-next-line import/first
import { server } from "../index";

const baseUrl = `http://localhost:${TEST_PORT}`;
const http = axios.create({ baseURL: baseUrl, validateStatus: () => true });

const validIncident = {
  alert_name: "DiskFull",
  severity: "warning",
  description: "Disk usage above 90%",
};

beforeEach(() => {
  emailTransport.clear();
  slackTransport.clear();
  mockCreateIncident.mockReset();
  mockCreateIncident.mockResolvedValue({ id: "PD-123" });
  delete process.env.SIMULATION_MODE;
  delete process.env.PROMETHEUS_URL;
});

afterAll((done) => {
  server.close(done);
});

describe("service discovery and health endpoints", () => {
  it("GET / returns the service banner", async () => {
    const res = await http.get("/");
    expect(res.status).toBe(200);
    expect(res.data).toEqual({
      message: "Fund My Cause Monitoring Service",
      version: "1.0.0",
    });
  });

  it("GET /health reports healthy with dependency status", async () => {
    const res = await http.get("/health");
    expect(res.status).toBe(200);
    expect(res.data.status).toBe("healthy");
    expect(res.data.services).toEqual({
      incident_engine: "ok",
      pagerduty: "ok",
    });
    expect(typeof res.data.uptime).toBe("number");
    expect(typeof res.data.timestamp).toBe("string");
  });

  it("GET /healthz returns the liveness probe payload", async () => {
    const res = await http.get("/healthz");
    expect(res.status).toBe(200);
    expect(res.data.status).toBe("ok");
  });

  it("GET /readyz returns the readiness probe payload", async () => {
    const res = await http.get("/readyz");
    expect(res.status).toBe(200);
    expect(res.data.ready).toBe(true);
    expect(res.data.checks).toEqual({ incident_engine: "ok", pagerduty: "ok" });
  });

  it("GET /metrics exposes prometheus metrics", async () => {
    const res = await http.get("/metrics");
    expect(res.status).toBe(200);
    expect(String(res.headers["content-type"])).toContain("text/plain");
    expect(res.data).toContain("incidents_created_total");
    expect(res.data).toContain("response_time_seconds");
  });
});

describe("POST /incidents", () => {
  it("rejects requests missing required fields with 400", async () => {
    const res = await http.post("/incidents", { alert_name: "Only name" });
    expect(res.status).toBe(400);
    expect(res.data.error).toMatch(/Missing required fields/);
    expect(emailTransport.delivered).toHaveLength(0);
  });

  it("creates a non-critical incident with defaults and notifies email and slack", async () => {
    const res = await http.post("/incidents", validIncident);

    expect(res.status).toBe(201);
    expect(res.data).toMatchObject({
      alert_name: "DiskFull",
      severity: "warning",
      category: "application",
      source: "alertmanager",
      status: "open",
      escalation_level: 1,
      assigned_to: null,
      labels: {},
      annotations: {},
    });
    expect(res.data.id).toMatch(/^incident-\d+$/);
    expect(mockCreateIncident).not.toHaveBeenCalled();
    expect(emailTransport.delivered).toHaveLength(1);
    expect(slackTransport.delivered).toHaveLength(1);
  });

  it("uses caller-supplied category, source, labels and annotations", async () => {
    const res = await http.post("/incidents", {
      ...validIncident,
      category: "database",
      source: "prometheus",
      triggered_at: "2026-01-01T00:00:00.000Z",
      labels: { team: "platform" },
      annotations: { runbook: "https://example.invalid/rb" },
    });

    expect(res.status).toBe(201);
    expect(res.data).toMatchObject({
      category: "database",
      source: "prometheus",
      triggered_at: "2026-01-01T00:00:00.000Z",
      labels: { team: "platform" },
      annotations: { runbook: "https://example.invalid/rb" },
    });
    expect(emailTransport.delivered[0].context).toMatchObject({
      category: "database",
      source: "prometheus",
    });
  });

  it("creates a PagerDuty incident for critical severity and adopts its id", async () => {
    const res = await http.post("/incidents", {
      alert_name: "PrimaryDown",
      severity: "critical",
      description: "Primary database unreachable",
      category: "database",
    });

    expect(res.status).toBe(201);
    expect(mockCreateIncident).toHaveBeenCalledWith(
      expect.objectContaining({
        title: "PrimaryDown",
        severity: "critical",
        service_id: "test-service",
        labels: { category: "database", source: "alertmanager" },
      }),
    );
    expect(res.data.id).toBe("PD-123");
  });

  it("still creates the incident when PagerDuty fails", async () => {
    mockCreateIncident.mockRejectedValueOnce(new Error("PagerDuty 503"));

    const res = await http.post("/incidents", {
      ...validIncident,
      severity: "critical",
    });

    expect(res.status).toBe(201);
    expect(res.data.id).toMatch(/^incident-\d+$/);
    expect(emailTransport.delivered).toHaveLength(1);
  });

  it("still returns 201 when email and slack delivery both fail", async () => {
    emailTransport.shouldFail = true;
    slackTransport.shouldFail = true;

    const res = await http.post("/incidents", validIncident);

    expect(res.status).toBe(201);
    expect(emailTransport.delivered).toHaveLength(0);
    expect(slackTransport.delivered).toHaveLength(0);
  });

  it("normalizes unknown severities to warning for the alert payload", async () => {
    await http.post("/incidents", { ...validIncident, severity: "sev-9" });
    expect(emailTransport.delivered[0].severity).toBe("warning");
  });
});

describe("GET /incidents/:id", () => {
  it("returns 404 for an unknown incident", async () => {
    const res = await http.get("/incidents/does-not-exist");
    expect(res.status).toBe(404);
    expect(res.data).toEqual({ error: "Incident not found" });
  });

  it("returns a previously created incident", async () => {
    const created = await http.post("/incidents", validIncident);
    const res = await http.get(`/incidents/${created.data.id}`);

    expect(res.status).toBe(200);
    expect(res.data.id).toBe(created.data.id);
    expect(res.data.alert_name).toBe("DiskFull");
  });
});

describe("PUT /incidents/:id", () => {
  it("returns 404 when updating an unknown incident", async () => {
    const res = await http.put("/incidents/missing", { status: "resolved" });
    expect(res.status).toBe(404);
    expect(res.data).toEqual({ error: "Incident not found" });
  });

  it("applies partial updates and returns the updated incident", async () => {
    const created = await http.post("/incidents", validIncident);

    const res = await http.put(`/incidents/${created.data.id}`, {
      status: "in-progress",
      assigned_to: "oncall@example.invalid",
      escalation_level: 2,
      notes: "Investigating",
    });

    expect(res.status).toBe(200);
    expect(res.data).toMatchObject({
      status: "in-progress",
      assigned_to: "oncall@example.invalid",
      escalation_level: 2,
    });
  });

  it("accepts a resolution and returns the resolved incident", async () => {
    const created = await http.post("/incidents", validIncident);

    const res = await http.put(`/incidents/${created.data.id}`, {
      status: "resolved",
    });

    expect(res.status).toBe(200);
    expect(res.data.status).toBe("resolved");
  });
});

describe("GET /incidents", () => {
  it("lists incidents and honours status and severity filters", async () => {
    const open = await http.post("/incidents", {
      ...validIncident,
      alert_name: "FilterOpen",
      severity: "info",
    });
    const resolved = await http.post("/incidents", {
      ...validIncident,
      alert_name: "FilterResolved",
      severity: "info",
    });
    await http.put(`/incidents/${resolved.data.id}`, { status: "resolved" });

    const res = await http.get("/incidents", {
      params: { status: "resolved", severity: "info" },
    });

    expect(res.status).toBe(200);
    expect(Array.isArray(res.data)).toBe(true);
    const ids = res.data.map((i: { id: string }) => i.id);
    expect(ids).toContain(resolved.data.id);
    expect(ids).not.toContain(open.data.id);
  });

  it("applies limit and offset pagination", async () => {
    const res = await http.get("/incidents", {
      params: { limit: 1, offset: 0 },
    });
    expect(res.status).toBe(200);
    expect(res.data.length).toBeLessThanOrEqual(1);
  });
});

describe("POST /alerts (Alertmanager webhook)", () => {
  it("accepts a full Alertmanager webhook envelope", async () => {
    const payload = {
      version: "4",
      groupKey: "group-1",
      status: "firing",
      receiver: "monitoring-service",
      groupLabels: {},
      commonLabels: { alertname: "HighErrorRate", severity: "critical" },
      commonAnnotations: {},
      externalURL: "",
      alerts: [
        {
          status: "firing",
          labels: {
            alertname: "HighErrorRate",
            severity: "critical",
            service: "api",
          },
          annotations: {},
          startsAt: "2026-01-01T00:00:00.000Z",
        },
      ],
    };

    const res = await http.post("/alerts", payload);

    expect(res.status).toBe(201);
    expect(res.data.id).toMatch(/^alert-\d+$/);
    expect(typeof res.data.rules_evaluated).toBe("number");
    expect(typeof res.data.rules_fired).toBe("number");
    expect(res.data.created_at).toEqual(expect.any(String));
  });

  it("wraps a bare single-alert body into an envelope", async () => {
    const res = await http.post("/alerts", {
      status: "resolved",
      labels: { alertname: "HighErrorRate", severity: "warning" },
      annotations: { summary: "recovered" },
      startsAt: "2026-01-01T00:00:00.000Z",
    });

    expect(res.status).toBe(201);
    expect(res.data.rules_evaluated).toBeGreaterThanOrEqual(0);
  });

  it("defaults a bare alert with no fields to firing with empty labels", async () => {
    const res = await http.post("/alerts", {});
    expect(res.status).toBe(201);
    expect(typeof res.data.rules_fired).toBe("number");
  });
});

describe("GET /alerts/:id", () => {
  it("returns 404 for an unknown alert", async () => {
    const res = await http.get("/alerts/unknown-alert");
    expect(res.status).toBe(404);
    expect(res.data).toEqual({ error: "Alert not found" });
  });
});

describe("POST /remediate", () => {
  it("rejects requests missing incident_id or action with 400", async () => {
    const res = await http.post("/remediate", { action: "scale_up" });
    expect(res.status).toBe(400);
    expect(res.data.error).toMatch(/incident_id, action/);
  });

  it("reports failure for an unknown incident", async () => {
    const res = await http.post("/remediate", {
      incident_id: "nope",
      action: "scale_up",
    });
    expect(res.status).toBe(200);
    expect(res.data.success).toBe(false);
    expect(res.data.message).toBe("Incident not found");
  });

  it("reports failure for an unknown remediation action", async () => {
    const created = await http.post("/incidents", validIncident);
    const res = await http.post("/remediate", {
      incident_id: created.data.id,
      action: "reboot_universe",
    });
    expect(res.status).toBe(200);
    expect(res.data.success).toBe(false);
    expect(res.data.message).toMatch(/Unknown action/);
  });

  it("executes a known remediation action against an incident", async () => {
    const created = await http.post("/incidents", validIncident);
    const res = await http.post("/remediate", {
      incident_id: created.data.id,
      action: "scale_up",
      parameters: { replicas: 3 },
    });
    expect(res.status).toBe(200);
    expect(res.data.incident_id).toBe(created.data.id);
    expect(res.data.action).toBe("scale_up");
    expect(typeof res.data.success).toBe("boolean");
  });
});

describe("POST /analyze", () => {
  it("returns a synthetic analysis in simulation mode", async () => {
    process.env.SIMULATION_MODE = "true";

    const res = await http.post("/analyze", {
      metric: "error_rate",
      threshold: 5,
      window: 300,
    });

    expect(res.status).toBe(200);
    expect(res.data.metric).toBe("error_rate");
  });

  it("returns 500 when no Prometheus endpoint is configured", async () => {
    const res = await http.post("/analyze", {
      metric: "error_rate",
      threshold: 5,
      window: 300,
    });

    expect(res.status).toBe(500);
    expect(res.data).toEqual({ error: "Failed to analyze metric" });
  });
});

describe("POST /costs", () => {
  it("records a cost entry with a generated id and default timestamp", async () => {
    const res = await http.post("/costs", {
      category: "compute",
      amount: 12.5,
    });

    expect(res.status).toBe(201);
    expect(res.data).toMatchObject({ category: "compute", amount: 12.5 });
    expect(res.data.id).toMatch(/^cost-\d+$/);
    expect(res.data.timestamp).toEqual(res.data.recorded_at);
  });

  it("keeps a caller-supplied timestamp", async () => {
    const res = await http.post("/costs", {
      category: "storage",
      amount: 1,
      timestamp: "2026-02-02T00:00:00.000Z",
    });

    expect(res.status).toBe(201);
    expect(res.data.timestamp).toBe("2026-02-02T00:00:00.000Z");
  });
});
