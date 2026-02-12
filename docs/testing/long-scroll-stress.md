# Long Scroll Stress Document

This document is intentionally verbose to test long-page behavior, sticky panels, active heading tracking, and scroll progress.

## Test goals

1. Validate smooth heading activation in the right pane.
2. Validate copy buttons on multiple fenced code blocks.
3. Validate table rendering after repeated large sections.
4. Validate internal markdown links and browser hash behavior.

## Section 01 - Intake

The intake stage accepts events and standardizes them into a common envelope.
Each event includes `id`, `timestamp`, `source`, `type`, and `payload`.

```yaml
event:
  id: evt_1001
  source: webhook
  type: post.created
  timestamp: 2026-02-13T05:32:10Z
  payload:
    user_id: u_2001
    post_id: p_8003
```

## Section 02 - Validation

Validation applies schema checks, required fields, and type coercion.
Reject malformed records early to preserve downstream capacity.

| Rule | Severity | Description |
| --- | --- | --- |
| missing `id` | error | record is dropped |
| invalid `timestamp` | error | record is dropped |
| unknown enum value | warn | value mapped to `unknown` |
| oversized payload | error | record is quarantined |

## Section 03 - Enrichment

Enrichment adds region, tenant, and policy tags.

```text
input -> canonical event -> enrich context -> write queue
```

## Section 04 - Queueing

Queueing introduces a controlled asynchronous boundary.

```bash
queuectl stats --topic events_ingest --window 15m
queuectl lag --topic events_ingest --partition all
```

## Section 05 - Consumers

Consumers process events in batches with checkpoint commits.

```python
def process_batch(items):
    for item in items:
        handle(item)
    commit_offset()
```

## Section 06 - Storage

Storage writes to hot and cold layers.

| Layer | Retention | Query profile |
| --- | --- | --- |
| hot | 7 days | low-latency dashboard |
| warm | 90 days | ad-hoc analytics |
| cold | 365 days | audit export |

## Section 07 - Serving

Serving endpoints should keep response models consistent and cache-safe.

```http
GET /v1/events?limit=50&cursor=abc123 HTTP/1.1
Host: docs.internal
Accept: application/json
```

## Section 08 - Failure strategy

Use finite retries and isolate poison records.

1. Retry transient errors up to 3 attempts.
2. Route persistent failures to dead-letter queue.
3. Attach `x-request-id` in every structured log.

## Section 09 - Observability

Track throughput, lag, and failure rates.

| Metric | Target | Alert |
| --- | --- | --- |
| ingest rps | >= 1500 | below 900 for 10m |
| p95 latency | <= 240ms | above 320ms for 5m |
| error rate | <= 0.5% | above 1.0% for 5m |

## Section 10 - Security

Never log secrets.
Rotate keys and use scoped tokens for all producer and consumer roles.

```json
{
  "token_type": "Bearer",
  "scope": ["events:read", "events:write"],
  "expires_in": 3600
}
```

## Section 11 - Capacity planning

Project capacity with headroom of 30-40% above peak.
Run load tests before any expected traffic event.

## Section 12 - Regression drills

Execute monthly drills:

- schema mismatch drill
- delayed queue drill
- partial region outage drill
- rollback readiness drill

## Section 13 - Data quality

Quality checks should run continuously and publish scorecards.

| Check | Condition | Owner |
| --- | --- | --- |
| duplicate id ratio | < 0.1% | ingest |
| null payload ratio | < 0.05% | producer |
| parse failure ratio | < 0.2% | schema |

## Section 14 - Release gates

Promote a release only after:

1. Integration tests are green.
2. Canary metrics are stable.
3. Error budget remains within threshold.

## Section 15 - Rollback

Rollback should be executable in under 5 minutes.
Keep one-click automation and an audited playbook.

```bash
releasectl rollback --service ingest-api --to stable
releasectl status --service ingest-api
```

## Section 16 - Link checks

Jump to [Overview](../overview.md), [Introduction](../getting-started/introduction.md), and [Rate Limits](../fundamentals/rate-limits.md).

## Section 17 - Final matrix

| Stage | Reliability score | Notes |
| --- | --- | --- |
| intake | 9/10 | stable under normal burst |
| validation | 8/10 | schema drift handled |
| enrichment | 8/10 | dependency latency sensitive |
| queueing | 9/10 | well isolated |
| consumers | 8/10 | retry tuning needed |
| serving | 9/10 | cache hit ratio high |

## Section 18 - End

Long document complete.
Use this page to validate sticky nav behavior and scroll progress over extended content.
