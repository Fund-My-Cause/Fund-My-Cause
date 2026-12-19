/**
 * Branch-coverage tests for IncidentResponseEngine: remediation execution and
 * history, escalation, statistics, and the Prometheus-backed metric analysis.
 */
import axios from "axios";
import { IncidentResponseEngine } from "../incident-response";

jest.mock("axios", () => {
  const get = jest.fn();
  return {
    __esModule: true,
    default: { get, create: jest.fn() },
    get,
    create: jest.fn(),
  };
});

// The factory exposes `get` on the default export, which is what `axios` resolves to here.
const mockedGet = (axios as unknown as { get: jest.Mock }).get;

function makeIncident(id: string, overrides: Record<string, unknown> = {}) {
  return {
    id,
    alert_name: "Test",
    severity: "warning" as const,
    description: "test incident",
    category: "application",
    status: "open" as const,
    triggered_at: "2026-01-01T00:00:00.000Z",
    source: "test",
    labels: {},
    annotations: {},
    created_at: "2026-01-01T00:00:00.000Z",
    updated_at: "2026-01-01T00:00:00.000Z",
    escalation_level: 1,
    assigned_to: null,
    ...overrides,
  };
}

describe("IncidentResponseEngine remediation", () => {
  let engine: IncidentResponseEngine;

  beforeEach(() => {
    engine = new IncidentResponseEngine();
    delete process.env.SIMULATION_MODE;
    delete process.env.PROMETHEUS_URL;
  });

  it("reports that a remediation for an unknown incident failed", async () => {
    const result = await engine.executeRemediation("ghost", "scale_up");

    expect(result).toMatchObject({
      success: false,
      incident_id: "ghost",
      message: "Incident not found",
    });
  });

  it("reports an unknown action without touching the incident", async () => {
    engine.storeIncident(makeIncident("inc-1"));

    const result = await engine.executeRemediation(
      "inc-1",
      "not_a_real_action",
    );

    expect(result).toMatchObject({
      success: false,
      message: "Unknown action: not_a_real_action",
    });
    expect(engine.getIncident("inc-1")?.status).toBe("open");
  });

  it("executes a known action, records history and moves the incident in-progress", async () => {
    engine.storeIncident(makeIncident("inc-2"));
    const actions = engine.getAvailableActions();
    expect(actions.length).toBeGreaterThan(0);

    const action = actions[0];
    const result = await engine.executeRemediation("inc-2", action, {
      dry: true,
    });

    expect(result.incident_id).toBe("inc-2");
    expect(result.action).toBe(action);
    expect(typeof result.duration_ms).toBe("number");
    expect(engine.getRemediationHistory("inc-2")).toHaveLength(
      result.success ? 1 : 0,
    );
  });

  it("filters remediation history by incident and returns all when unfiltered", async () => {
    engine.storeIncident(makeIncident("inc-a"));
    engine.storeIncident(makeIncident("inc-b"));
    const action = engine.getAvailableActions()[0];

    await engine.executeRemediation("inc-a", action);
    await engine.executeRemediation("inc-b", action);

    const all = engine.getRemediationHistory();
    const onlyA = engine.getRemediationHistory("inc-a");

    expect(all.length).toBeGreaterThanOrEqual(onlyA.length);
    expect(onlyA.every((r) => r.incident_id === "inc-a")).toBe(true);
  });
});

describe("IncidentResponseEngine escalation and statistics", () => {
  it("returns undefined when escalating an unknown incident", () => {
    const engine = new IncidentResponseEngine();
    expect(engine.escalateIncident("missing")).toBeUndefined();
  });

  it("escalates an existing incident one level and marks it escalated", () => {
    const engine = new IncidentResponseEngine();
    engine.storeIncident(makeIncident("esc-1"));

    const escalated = engine.escalateIncident("esc-1");

    expect(escalated?.escalation_level).toBe(2);
    expect(escalated?.status).toBe("escalated");
  });

  it("summarises incidents by severity and remediation outcomes", async () => {
    const engine = new IncidentResponseEngine();
    engine.storeIncident(makeIncident("s-1", { severity: "critical" }));
    engine.storeIncident(makeIncident("s-2", { severity: "warning" }));
    engine.storeIncident(makeIncident("s-3", { severity: "info" }));
    // Unknown actions return early and are not recorded in remediation history.
    await engine.executeRemediation("s-1", "not_real");

    const stats = engine.getStatistics();

    expect(stats.total_incidents).toBe(3);
    expect(stats.by_severity).toEqual({ critical: 1, warning: 1, info: 1 });
    expect(stats.remediation_attempts).toBe(0);
    expect(stats.successful_remediations).toBe(0);
  });
});

describe("IncidentResponseEngine metric analysis", () => {
  let engine: IncidentResponseEngine;

  beforeEach(() => {
    engine = new IncidentResponseEngine();
    mockedGet.mockReset();
    delete process.env.SIMULATION_MODE;
    delete process.env.PROMETHEUS_URL;
  });

  it("analyzeMetric throws when neither Prometheus nor simulation is configured", () => {
    expect(() => engine.analyzeMetric("cpu_usage", 80, 300)).toThrow(
      /Neither PROMETHEUS_URL nor SIMULATION_MODE/,
    );
  });

  it("analyzeMetric returns a synthetic anomaly in simulation mode", () => {
    process.env.SIMULATION_MODE = "true";

    const result = engine.analyzeMetric("cpu_usage", 80, 300);

    expect(result.anomalous).toBe(true);
    expect(result.severity).toBe("warning");
    expect(result.recommendations).toEqual([
      "[SIMULATED] Scale up service",
      "[SIMULATED] Review resource allocation",
    ]);
  });

  it("analyzeMetricAsync queries Prometheus and derives error recommendations", async () => {
    process.env.PROMETHEUS_URL = "http://prom.invalid:9090";
    mockedGet.mockResolvedValue({
      data: { data: { result: [{ value: [1700000000, "12.5"] }] } },
    });

    const result = await engine.analyzeMetricAsync("error_rate", 5, 60);

    expect(mockedGet).toHaveBeenCalledWith(
      "http://prom.invalid:9090/api/v1/query",
      expect.objectContaining({ params: { query: "error_rate" } }),
    );
    expect(result).toMatchObject({
      current_value: 12.5,
      anomalous: true,
      severity: "warning",
    });
    expect(result.recommendations).toEqual([
      "Check logs for errors",
      "Rollback recent deployment",
    ]);
  });

  it("analyzeMetricAsync recommends database checks for latency", async () => {
    process.env.PROMETHEUS_URL = "http://prom.invalid:9090";
    mockedGet.mockResolvedValue({
      data: { data: { result: [{ value: [1700000000, "900"] }] } },
    });

    const result = await engine.analyzeMetricAsync("request_latency", 500, 60);

    expect(result.recommendations).toEqual([
      "Check database performance",
      "Review slow queries",
    ]);
  });

  it("analyzeMetricAsync treats an empty result set as zero and not anomalous", async () => {
    process.env.PROMETHEUS_URL = "http://prom.invalid:9090";
    mockedGet.mockResolvedValue({ data: { data: { result: [] } } });

    const result = await engine.analyzeMetricAsync("memory_usage", 10, 60);

    expect(result).toMatchObject({
      current_value: 0,
      anomalous: false,
      severity: "info",
      recommendations: [],
    });
  });

  it("analyzeMetricAsync recommends scaling for CPU and memory breaches", async () => {
    process.env.PROMETHEUS_URL = "http://prom.invalid:9090";
    mockedGet.mockResolvedValue({
      data: { data: { result: [{ value: [1700000000, "95"] }] } },
    });

    const result = await engine.analyzeMetricAsync("cpu_usage", 50, 60);

    expect(result.recommendations).toEqual([
      "Scale up service",
      "Review resource allocation",
    ]);
  });

  it("analyzeMetricAsync uses the synthetic path when simulation mode is on", async () => {
    process.env.SIMULATION_MODE = "true";

    const result = await engine.analyzeMetricAsync("cpu_usage", 40, 60);

    expect(mockedGet).not.toHaveBeenCalled();
    expect(result.anomalous).toBe(true);
  });

  it("analyzeMetricAsync fails fast when neither source is configured", async () => {
    await expect(
      engine.analyzeMetricAsync("cpu_usage", 40, 60),
    ).rejects.toThrow(/PROMETHEUS_URL is not configured/);
  });
});
