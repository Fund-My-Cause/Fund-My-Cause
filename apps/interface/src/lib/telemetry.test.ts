/**
 * Tests for lib/telemetry.ts — Issue #1919
 * Covers BusinessMetrics, PerformanceMetrics, CostMetrics class methods
 * and the getTracer/getMeter error guards without touching OTEL networking.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';

// ── Minimal in-process OTEL mocks ─────────────────────────────────────────────

function makeCounter() {
  const add = vi.fn();
  return { add, _calls: () => add.mock.calls };
}

function makeHistogram() {
  const record = vi.fn();
  return { record, _calls: () => record.mock.calls };
}

function makeMeter() {
  const counters: Record<string, ReturnType<typeof makeCounter>> = {};
  const histograms: Record<string, ReturnType<typeof makeHistogram>> = {};
  return {
    createCounter: vi.fn((name: string) => {
      counters[name] = makeCounter();
      return counters[name];
    }),
    createHistogram: vi.fn((name: string) => {
      histograms[name] = makeHistogram();
      return histograms[name];
    }),
    createUpDownCounter: vi.fn((name: string) => {
      counters[name] = makeCounter();
      return counters[name];
    }),
    _counters: counters,
    _histograms: histograms,
  };
}

// Import classes directly — we do NOT call initTelemetry so no OTEL SDK starts.
import { BusinessMetrics, PerformanceMetrics, CostMetrics } from './telemetry';

// ── BusinessMetrics ───────────────────────────────────────────────────────────

describe('BusinessMetrics', () => {
  let meter: ReturnType<typeof makeMeter>;
  let bm: BusinessMetrics;

  beforeEach(() => {
    meter = makeMeter();
    bm = new BusinessMetrics(meter as any);
  });

  it('recordCampaignCreated creates counter and adds 1', () => {
    bm.recordCampaignCreated('c1', 10_000_000);
    expect(meter.createCounter).toHaveBeenCalledWith('campaign_total_created', expect.any(Object));
    const counter = meter._counters['campaign_total_created'];
    expect(counter.add).toHaveBeenCalledWith(1, { campaign_id: 'c1', target_amount: 10_000_000 });
  });

  it('recordDonation creates counter and adds amount', () => {
    bm.recordDonation('c2', 500, 'XLM');
    const counter = meter._counters['campaign_donations_total'];
    expect(counter.add).toHaveBeenCalledWith(500, { campaign_id: 'c2', currency: 'XLM' });
  });

  it('recordCampaignSuccess adds 1 with campaign id', () => {
    bm.recordCampaignSuccess('c3');
    const counter = meter._counters['campaign_success_total'];
    expect(counter.add).toHaveBeenCalledWith(1, { campaign_id: 'c3' });
  });

  it('recordUserSignup adds 1 without labels', () => {
    bm.recordUserSignup();
    const counter = meter._counters['new_user_signups_total'];
    expect(counter.add).toHaveBeenCalledWith(1);
  });

  it('recordTVLChange uses up-down counter', () => {
    bm.recordTVLChange(50_000);
    const counter = meter._counters['tvl_total'];
    expect(counter.add).toHaveBeenCalledWith(50_000);
  });

  it('recordBlockchainTransaction increments success counter on success', () => {
    bm.recordBlockchainTransaction(true, 1000, 100);
    const counter = meter._counters['blockchain_transactions_total'];
    expect(counter.add).toHaveBeenCalledWith(1, { gas_used: 1000, gas_price: 100 });
  });

  it('recordBlockchainTransaction increments failure counter on failure', () => {
    bm.recordBlockchainTransaction(false, 0, 0);
    const counter = meter._counters['blockchain_transaction_failures_total'];
    expect(counter.add).toHaveBeenCalledWith(1);
  });

  it('recordSmartContractCall records failure only when success=false', () => {
    bm.recordSmartContractCall(false, 'contribute');
    const counter = meter._counters['smart_contract_calls_failed_total'];
    expect(counter.add).toHaveBeenCalledWith(1, { function_name: 'contribute' });
  });

  it('recordSmartContractCall does not create failure counter on success', () => {
    bm.recordSmartContractCall(true, 'contribute');
    expect(meter._counters['smart_contract_calls_failed_total']).toBeUndefined();
  });
});

// ── PerformanceMetrics ────────────────────────────────────────────────────────

describe('PerformanceMetrics', () => {
  let meter: ReturnType<typeof makeMeter>;
  let pm: PerformanceMetrics;

  beforeEach(() => {
    meter = makeMeter();
    pm = new PerformanceMetrics(meter as any);
  });

  it('recordHttpRequest increments request counter', () => {
    pm.recordHttpRequest('GET', '/api/campaigns', 200, 0.05);
    const counter = meter._counters['http_requests_total'];
    expect(counter.add).toHaveBeenCalledWith(1, { method: 'GET', path: '/api/campaigns', status: 200 });
  });

  it('recordHttpRequest records duration histogram', () => {
    pm.recordHttpRequest('POST', '/api/donate', 201, 0.12);
    const hist = meter._histograms['http_request_duration_seconds'];
    expect(hist.record).toHaveBeenCalledWith(0.12, { method: 'POST', path: '/api/donate', status: 201 });
  });

  it('recordHttpRequest increments error counter for 4xx', () => {
    pm.recordHttpRequest('GET', '/api/missing', 404, 0.01);
    const counter = meter._counters['http_errors_total'];
    expect(counter.add).toHaveBeenCalledWith(1, { method: 'GET', path: '/api/missing', status: 404 });
  });

  it('recordHttpRequest does not increment error counter for 2xx', () => {
    pm.recordHttpRequest('GET', '/api/campaigns', 200, 0.05);
    expect(meter._counters['http_errors_total']).toBeUndefined();
  });

  it('recordDatabaseQuery records histogram', () => {
    pm.recordDatabaseQuery(0.002, 'SELECT', true);
    const hist = meter._histograms['db_query_duration_seconds'];
    expect(hist.record).toHaveBeenCalledWith(0.002, { operation: 'SELECT', success: true });
  });

  it('recordCacheOperation increments hits counter on hit', () => {
    pm.recordCacheOperation(true, 'get', 0.001);
    const counter = meter._counters['cache_hits_total'];
    expect(counter.add).toHaveBeenCalledWith(1, { operation: 'get' });
  });

  it('recordCacheOperation increments misses counter on miss', () => {
    pm.recordCacheOperation(false, 'get', 0.001);
    const counter = meter._counters['cache_misses_total'];
    expect(counter.add).toHaveBeenCalledWith(1, { operation: 'get' });
  });

  it('recordAPILatency records histogram', () => {
    pm.recordAPILatency('/v1/campaigns', 0.3, 'campaign-service');
    const hist = meter._histograms['api_request_duration_seconds'];
    expect(hist.record).toHaveBeenCalledWith(0.3, { endpoint: '/v1/campaigns', service: 'campaign-service' });
  });
});

// ── CostMetrics ───────────────────────────────────────────────────────────────

describe('CostMetrics', () => {
  let meter: ReturnType<typeof makeMeter>;
  let cm: CostMetrics;

  beforeEach(() => {
    meter = makeMeter();
    cm = new CostMetrics(meter as any);
  });

  it('recordComputeCost adds amount with region', () => {
    cm.recordComputeCost(12.5, 'us-east-1');
    const counter = meter._counters['cost_compute_total'];
    expect(counter.add).toHaveBeenCalledWith(12.5, { region: 'us-east-1' });
  });

  it('recordStorageCost adds amount with storage type', () => {
    cm.recordStorageCost(5.0, 's3');
    const counter = meter._counters['cost_storage_total'];
    expect(counter.add).toHaveBeenCalledWith(5.0, { storage_type: 's3' });
  });

  it('recordBandwidthCost adds amount', () => {
    cm.recordBandwidthCost(3.25);
    const counter = meter._counters['cost_bandwidth_total'];
    expect(counter.add).toHaveBeenCalledWith(3.25);
  });
});

// ── getTracer / getMeter error guards ─────────────────────────────────────────

describe('getTracer / getMeter before initTelemetry', () => {
  it('getTracer throws when not initialized', async () => {
    const { getTracer } = await import('./telemetry');
    expect(() => getTracer()).toThrow('Tracer not initialized');
  });

  it('getMeter throws when not initialized', async () => {
    const { getMeter } = await import('./telemetry');
    expect(() => getMeter()).toThrow('Meter not initialized');
  });
});
