# Webhook Setup

Webhooks send events to your callback URL.

## Prerequisites

- Public HTTPS endpoint.
- Shared secret for signature validation.
- Retry-safe receiver logic.

## Register endpoint

```json
{
  "url": "https://example.com/hooks/events",
  "events": ["post.created", "user.updated"]
}
```

## Verify signatures

1. Read raw request body.
2. Compute HMAC with shared secret.
3. Compare with header signature.

## Related

- [Webhook Retries](./retries.md)
