/**
 * Retry helper for the Hermes "Think → Act → Observe" loop.
 *
 * Wraps an async tool-call so a transient failure (e.g., Stripe 500) is
 * caught, the agent reads the error, and retries. Tracks attempt count +
 * last error so demos can surface recovery in the KPI line.
 *
 * Used by all 3 projects to satisfy the NousResearch pillar: "agent reads
 * error, corrects, successfully retries".
 */

export interface RetryOpts {
  /** Maximum attempts including the first call. Defaults to 3. */
  maxAttempts: number;
  /** Base back-off delay (ms); multiplied by attempt number. Defaults to 100. */
  baseDelayMs: number;
  /** Predicate for whether an error is worth retrying. Defaults to all. */
  isRetryable: (err: unknown) => boolean;
}

export interface PartialRetryOpts {
  maxAttempts?: number;
  baseDelayMs?: number;
  isRetryable?: (err: unknown) => boolean;
}

export interface RetryResult<T> {
  result: T | undefined;
  attempts: number;
  lastError: unknown;
}

/**
 * Marker error for transient infrastructure failures (Stripe 5xx, MCP 500,
 * etc.). Permanent errors (Stripe 4xx, validation) should NOT extend this.
 */
export class TransientStripeError extends Error {
  readonly httpStatus: number;
  constructor(message: string, httpStatus = 500) {
    super(message);
    this.name = "TransientStripeError";
    this.httpStatus = httpStatus;
  }
}

const sleep = (ms: number): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, ms));

export async function withRetry<T>(
  fn: (attempt: number) => Promise<T>,
  opts: PartialRetryOpts = {},
): Promise<RetryResult<T>> {
  const maxAttempts = opts.maxAttempts ?? 3;
  const baseDelayMs = opts.baseDelayMs ?? 100;
  const isRetryable = opts.isRetryable ?? ((): boolean => true);

  let lastError: unknown = undefined;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const result = await fn(attempt);
      return { result, attempts: attempt, lastError: undefined };
    } catch (err) {
      lastError = err;
      if (!isRetryable(err) || attempt >= maxAttempts) break;
      await sleep(baseDelayMs * attempt);
    }
  }
  return { result: undefined, attempts: maxAttempts, lastError };
}
