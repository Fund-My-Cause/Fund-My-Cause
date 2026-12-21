/**
 * Throttle metrics — Issue #675
 *
 * Tracks throttled requests for observability.
 * In production, emit to Prometheus / Datadog / CloudWatch.
 */

// In-process counter (replace with Prometheus Counter in production)
const counters = new Map<string, number>();

/** Return current throttle metrics snapshot. */
export function getThrottleMetrics(): Record<string, number> {
  return Object.fromEntries(counters);
}
