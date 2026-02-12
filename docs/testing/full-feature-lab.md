# Full Feature Markdown Lab

This page is intentionally long and dense so you can test layout, scrolling, table rendering, code copy, inline code, and link handling in one place.

## Quick checklist

- Test heading navigation in the right-side table of contents.
- Test left pane folder navigation.
- Test top-level tab scope switching.
- Test code copy icon state transition.
- Test table density and readable spacing.

## Inline styles

Use `inline code`, **bold text**, *italic text*, ~~strikethrough~~, and links in one paragraph.
Go to [Rate Limits](../fundamentals/rate-limits.md) or [Webhook Setup](../guides/webhooks/setup.md).
External link test: [Example](https://example.com).

## Callout styles

> This is a note style blockquote.

> You can use this for warning-like text when quick scanning matters more than long prose.

---

## Response payload sample

```json
{
  "status": "ok",
  "request_id": "req_0042",
  "metrics": {
    "latency_ms_p50": 128,
    "latency_ms_p95": 245,
    "error_rate": 0.004
  },
  "regions": ["us-east", "eu-west", "ap-south"]
}
```

## Header reference table

| Header | Description | Example |
| --- | --- | --- |
| `x-rate-limit-limit` | Total requests allowed per window | `900` |
| `x-rate-limit-remaining` | Remaining requests in the current window | `847` |
| `x-rate-limit-reset` | Unix timestamp for window reset | `1705420800` |
| `x-request-id` | Correlation id for support | `req_0042` |
| `x-trace-sampled` | Whether trace data was sampled | `true` |

## Endpoint matrix

| Method | Endpoint | Per App | Per User |
| --- | --- | --- | --- |
| GET | `/v2/users/me` | 900/15min | 900/15min |
| GET | `/v2/users/:id` | 900/15min | 900/15min |
| GET | `/v2/users/by/username/:username` | 900/15min | 900/15min |
| GET | `/v2/tweets/:id` | 450/15min | 900/15min |
| GET | `/v2/tweets` | 3500/15min | 5000/15min |
| POST | `/v2/tweets` | 200/24hr | 300/24hr |
| DELETE | `/v2/tweets/:id` | 50/15min | 100/15min |
| GET | `/v2/lists/:id` | 75/15min | 75/15min |
| GET | `/v2/lists/:id/members` | 75/15min | 75/15min |
| POST | `/v2/lists/:id/members` | 25/15min | 25/15min |
| DELETE | `/v2/lists/:id/members/:user_id` | 25/15min | 25/15min |
| GET | `/v2/spaces/:id` | 300/15min | 300/15min |
| GET | `/v2/spaces/search` | 180/15min | 180/15min |
| GET | `/v2/dm_events` | 80/15min | 80/15min |
| POST | `/v2/dm_conversations/:id/messages` | 40/15min | 40/15min |

## Multiple code fences

### Bash

```bash
curl -X GET "https://api.example.com/v2/users/me" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Accept: application/json"
```

### Python

```python
import requests
import time

def fetch_with_backoff(url, headers, attempts=4):
    for index in range(attempts):
        response = requests.get(url, headers=headers, timeout=12)
        if response.status_code != 429:
            return response
        reset_at = int(response.headers.get("x-rate-limit-reset", "0"))
        sleep_for = max(reset_at - int(time.time()), 1)
        time.sleep(sleep_for)
    return response
```

### SQL

```sql
select endpoint,
       count(*) as calls,
       round(avg(latency_ms), 2) as avg_latency
from request_log
where created_at >= now() - interval '15 minutes'
group by endpoint
order by calls desc;
```

### HTTP

```http
GET /v2/tweets?ids=171,172,173 HTTP/1.1
Host: api.example.com
Authorization: Bearer <token>
Accept: application/json
```

## Deep heading stack

### Group A

A short paragraph for `Group A`.

#### Group A.1

1. Validate auth token.
2. Resolve endpoint permissions.
3. Apply rate bucket decision.

#### Group A.2

- Ensure retries are idempotent.
- Cap exponential backoff.
- Log `x-request-id` on every failure.

### Group B

This section exists for TOC depth testing and scroll selection behavior.

#### Group B.1

| Signal | Threshold | Action |
| --- | --- | --- |
| P95 latency | > 300ms | Scale read workers |
| 5xx rate | > 1.0% | Trigger rollback gate |
| Queue lag | > 30s | Add consumers |

#### Group B.2

> Keep the primary path fast; move expensive diagnostics off the request path.

### Group C

Read [Local Workflow](../getting-started/local-workflow.md) for development setup.

## Final notes

This is the end of the lab document.
If rendering, copy, and TOC all work here, the viewer is in good shape.
