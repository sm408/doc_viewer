# Rate Limits

Per-endpoint limits protect service stability.

## How limits are evaluated

Requests are counted inside a fixed time window.

| Concept | Description |
| --- | --- |
| Time window | Usually 15 minutes or 24 hours |
| App scope | Limit shared by one app token |
| User scope | Limit tied to one user token |

## Checking headers

```http
x-rate-limit-limit: 900
x-rate-limit-remaining: 847
x-rate-limit-reset: 1760918400
```

### Header meaning

| Header | Meaning |
| --- | --- |
| `x-rate-limit-limit` | Maximum calls allowed |
| `x-rate-limit-remaining` | Calls left in current window |
| `x-rate-limit-reset` | Unix time when window resets |

## Handling 429 responses

1. Stop immediate retries.
2. Wait until reset time.
3. Resume with backoff.
