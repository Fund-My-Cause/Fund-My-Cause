/**
 * Branch-coverage tests for the alert pipeline: notifier handlers, the
 * webhook/metric rule evaluator, and the multi-channel AlertTransport.
 */
import axios from "axios";
import { NotifierTransport } from "../notifier";
import {
  AlertRuleEvaluator,
  type AlertmanagerWebhookPayload,
} from "../alert-rule";
import {
  AlertTransport,
  buildAlertTransportFromEnv,
  type AlertPayload,
} from "../alert-transport";

jest.mock("axios");

const basePayload: AlertPayload = {
  ruleId: "test-rule",
  severity: "warning",
  message: "something happened",
  context: { service: "api", attempts: 2 },
  timestamp: "2026-01-01T00:00:00.000Z",
};

const oneAlert = {
  status: "firing" as const,
  labels: { alertname: "Anything" },
  annotations: {},
  startsAt: "",
};

function envelope(
  alerts: AlertmanagerWebhookPayload["alerts"],
): AlertmanagerWebhookPayload {
  return {
    version: "4",
    groupKey: "g",
    status: "firing",
    receiver: "monitoring-service",
    groupLabels: {},
    commonLabels: {},
    commonAnnotations: {},
    externalURL: "",
    alerts,
  };
}

describe("NotifierTransport", () => {
  it("reports success when the handler completes", async () => {
    const handler = jest.fn().mockResolvedValue(undefined);
    const transport = new NotifierTransport("email", handler);

    await expect(transport.send(basePayload)).resolves.toEqual([
      { channel: "email", success: true },
    ]);
    expect(handler).toHaveBeenCalledWith(basePayload);
  });

  it("captures Error failures with their message", async () => {
    const transport = new NotifierTransport("slack", () => {
      throw new Error("boom");
    });

    await expect(transport.send(basePayload)).resolves.toEqual([
      { channel: "slack", success: false, error: "boom" },
    ]);
  });

  it("stringifies non-Error rejections", async () => {
    const transport = new NotifierTransport("slack", () =>
      Promise.reject("plain string"),
    );

    const [result] = await transport.send(basePayload);
    expect(result).toMatchObject({ success: false, error: "plain string" });
  });
});

describe("AlertRuleEvaluator webhook path", () => {
  it("fires the high-latency rule and uses its annotation as the message", async () => {
    const evaluator = new AlertRuleEvaluator(null);

    const results = await evaluator.evaluate(
      envelope([
        {
          status: "firing",
          labels: { alertname: "HighLatency", service: "api", quantile: "p95" },
          annotations: { description: "p95 over SLO" },
          startsAt: "2026-01-01T00:00:00.000Z",
        },
      ]),
    );

    const fired = results.find((r) => r.ruleId === "high-latency" && r.fired);
    expect(fired).toMatchObject({ fired: true });
    expect(fired?.payload).toMatchObject({
      message: "p95 over SLO",
      context: { service: "api", quantile: "p95" },
    });
  });

  it("falls back to generated messages and defaults when annotations/labels are missing", async () => {
    const evaluator = new AlertRuleEvaluator(null);

    const results = await evaluator.evaluate(
      envelope([
        {
          status: "firing",
          labels: { alertname: "SlowRequests" },
          annotations: {},
          startsAt: "",
        },
        {
          status: "firing",
          labels: { alertname: "DiskSpaceLow" },
          annotations: {},
          startsAt: "",
        },
      ]),
    );

    const latency = results.find((r) => r.ruleId === "high-latency" && r.fired);
    expect(latency?.payload?.message).toBe(
      "High latency detected on unknown service",
    );
    expect(latency?.payload?.context).toEqual({ service: "", quantile: "p99" });

    const disk = results.find((r) => r.ruleId === "disk-space-low" && r.fired);
    expect(disk?.payload?.message).toBe("Low disk space on unknown");
    expect(disk?.payload?.context).toEqual({ instance: "", mountpoint: "/" });
  });

  it("fires the catch-all critical rule for any critical firing alert", async () => {
    const evaluator = new AlertRuleEvaluator(null);

    const results = await evaluator.evaluate(
      envelope([
        {
          status: "firing",
          labels: { alertname: "Whatever", severity: "critical" },
          annotations: {},
          startsAt: "2026-01-01T00:00:00.000Z",
        },
      ]),
    );

    expect(results.find((r) => r.ruleId === "catch-all-critical")?.fired).toBe(
      true,
    );
  });

  it("does not fire any webhook rule for resolved alerts", async () => {
    const evaluator = new AlertRuleEvaluator(null);

    const results = await evaluator.evaluate(
      envelope([
        {
          status: "resolved",
          labels: { alertname: "HighLatency", severity: "critical" },
          annotations: {},
          startsAt: "",
        },
      ]),
    );

    expect(results.filter((r) => r.fired)).toHaveLength(0);
  });

  it("records a matcher exception as an evaluation error instead of throwing", async () => {
    const evaluator = new AlertRuleEvaluator(null);
    (evaluator as unknown as { webhookRules: unknown[] }).webhookRules = [
      {
        id: "broken-matcher",
        severity: "info",
        matches: () => {
          throw new Error("bad label shape");
        },
        buildMessage: () => "",
        buildContext: () => ({}),
      },
    ];

    const results = await evaluator.evaluate(envelope([oneAlert]));

    expect(results).toEqual([
      expect.objectContaining({
        ruleId: "broken-matcher",
        fired: false,
        error: "Rule.matches() threw: bad label shape",
      }),
    ]);
  });

  it("stringifies non-Error matcher exceptions", async () => {
    const evaluator = new AlertRuleEvaluator(null);
    (evaluator as unknown as { webhookRules: unknown[] }).webhookRules = [
      {
        id: "throws-string",
        severity: "info",
        matches: () => {
          throw "nope";
        },
        buildMessage: () => "",
        buildContext: () => ({}),
      },
    ];

    const results = await evaluator.evaluate(envelope([oneAlert]));
    expect(results[0].error).toBe("Rule.matches() threw: nope");
  });

  it("delivers fired alerts through the configured transport", async () => {
    const send = jest
      .fn()
      .mockResolvedValue([{ channel: "mock", success: true }]);
    const evaluator = new AlertRuleEvaluator({ send } as never);

    const results = await evaluator.evaluate(
      envelope([
        {
          status: "firing",
          labels: { alertname: "DiskSpaceLow" },
          annotations: {},
          startsAt: "",
        },
      ]),
    );

    expect(send).toHaveBeenCalledTimes(1);
    expect(results.find((r) => r.ruleId === "disk-space-low")).toMatchObject({
      fired: true,
      deliveryResults: [{ channel: "mock", success: true }],
    });
  });

  it("captures transport failures per rule without aborting evaluation", async () => {
    const send = jest.fn().mockRejectedValue(new Error("channel offline"));
    const evaluator = new AlertRuleEvaluator({ send } as never);

    const results = await evaluator.evaluate(
      envelope([
        {
          status: "firing",
          labels: { alertname: "DiskSpaceLow" },
          annotations: {},
          startsAt: "",
        },
      ]),
    );

    expect(results.find((r) => r.ruleId === "disk-space-low")).toMatchObject({
      fired: true,
      error: "Delivery failed: channel offline",
    });
  });

  it("exposes the ids of every registered webhook and metric rule", () => {
    const evaluator = new AlertRuleEvaluator(null);
    const ids = evaluator.getRuleIds();
    expect(ids).toEqual(
      expect.arrayContaining([
        "high-latency",
        "disk-space-low",
        "catch-all-critical",
      ]),
    );
  });

  it("evaluateAlert wraps a single alert in a webhook envelope", async () => {
    const evaluator = new AlertRuleEvaluator(null);
    const results = await evaluator.evaluateAlert({
      status: "firing",
      labels: { alertname: "DiskSpaceLow" },
      annotations: {},
      startsAt: "",
    });
    expect(results.find((r) => r.ruleId === "disk-space-low")?.fired).toBe(
      true,
    );
  });
});

describe("AlertTransport multi-channel delivery", () => {
  let post: jest.Mock;

  beforeEach(() => {
    post = jest.fn();
    (axios.create as unknown as jest.Mock).mockReturnValue({ post });
  });

  it("delivers to webhook, slack and email channels and reports each outcome", async () => {
    post.mockResolvedValue({ status: 200 });
    const transport = new AlertTransport({
      channels: [
        {
          type: "webhook",
          url: "https://hooks.invalid/a",
          headers: { "X-Team": "ops" },
        },
        { type: "slack", webhookUrl: "https://hooks.slack.invalid/b" },
        {
          type: "email",
          smtpEndpoint: "https://mail.invalid/send",
          from: "alerts@example.invalid",
          to: "oncall@example.invalid",
        },
      ],
    });

    const results = await transport.send(basePayload);

    expect(results.map((r) => r.channel)).toEqual([
      "webhook",
      "slack",
      "email",
    ]);
    expect(results.every((r) => r.success)).toBe(true);
    expect(post).toHaveBeenCalledWith(
      "https://hooks.invalid/a",
      expect.anything(),
      expect.objectContaining({ headers: { "X-Team": "ops" } }),
    );
    expect(post.mock.calls[2][1].text).toContain("Severity: warning");
    expect(post.mock.calls[2][1].text).toContain("  attempts: 2");
  });

  it("marks non-2xx responses as unsuccessful with the status code", async () => {
    post.mockResolvedValue({ status: 503 });
    const transport = new AlertTransport({
      channels: [{ type: "webhook", url: "https://hooks.invalid/down" }],
    });

    const [result] = await transport.send(basePayload);

    expect(result).toMatchObject({
      channel: "webhook",
      success: false,
      statusCode: 503,
    });
  });

  it("captures a thrown transport error per channel", async () => {
    post.mockRejectedValue(new Error("ECONNRESET"));
    const transport = new AlertTransport({
      channels: [
        { type: "slack", webhookUrl: "https://hooks.slack.invalid/x" },
      ],
    });

    const [result] = await transport.send(basePayload);

    expect(result.success).toBe(false);
    expect(result.error).toContain("ECONNRESET");
  });

  it("reports unknown channel types as failures rather than throwing", async () => {
    const transport = new AlertTransport({
      channels: [{ type: "pigeon", address: "roof" } as never],
    });

    const [result] = await transport.send(basePayload);

    expect(result).toMatchObject({
      success: false,
      error: "Unknown channel type: pigeon",
    });
  });
});

describe("buildAlertTransportFromEnv", () => {
  const saved = { ...process.env };

  afterEach(() => {
    process.env = { ...saved };
  });

  it("returns null when no channel is configured", () => {
    delete process.env.ALERT_WEBHOOK_URL;
    delete process.env.SLACK_WEBHOOK_URL;
    delete process.env.EMAIL_SMTP_ENDPOINT;
    delete process.env.EMAIL_FROM;
    delete process.env.EMAIL_TO;

    expect(buildAlertTransportFromEnv()).toBeNull();
  });

  it("builds a transport from every configured channel", () => {
    process.env.ALERT_WEBHOOK_URL = "https://hooks.invalid/env";
    process.env.SLACK_WEBHOOK_URL = "https://hooks.slack.invalid/env";
    process.env.EMAIL_SMTP_ENDPOINT = "https://mail.invalid/env";
    process.env.EMAIL_FROM = "from@example.invalid";
    process.env.EMAIL_TO = "to@example.invalid";

    expect(buildAlertTransportFromEnv()).toBeInstanceOf(AlertTransport);
  });

  it("skips email when any of its three settings is missing", () => {
    delete process.env.ALERT_WEBHOOK_URL;
    delete process.env.SLACK_WEBHOOK_URL;
    process.env.EMAIL_SMTP_ENDPOINT = "https://mail.invalid/env";
    delete process.env.EMAIL_FROM;
    process.env.EMAIL_TO = "to@example.invalid";

    expect(buildAlertTransportFromEnv()).toBeNull();
  });
});
