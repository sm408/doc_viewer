# Webhook Retries

Retries should be predictable and safe.

## Retry pattern

| Attempt | Delay |
| --- | --- |
| 1 | 10s |
| 2 | 30s |
| 3 | 120s |
| 4 | 300s |

## Idempotency

Use event id as a dedupe key. If the same event arrives again, return success without reprocessing.

## Failure handling

- Respond with `2xx` for accepted events.
- Use `5xx` only for transient server failures.
- Avoid `4xx` unless payload is invalid forever.
