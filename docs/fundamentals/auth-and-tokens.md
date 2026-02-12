# Auth And Tokens

Authentication decides who can access each endpoint.

## Token types

- App token for service-level requests.
- User token for user-scoped actions.

## Common flow

```text
Client -> Auth Server -> Access Token -> API Request
```

## Practical advice

1. Rotate secrets regularly.
2. Store refresh tokens securely.
3. Log token failures with request ids.

## Read next

- [Rate Limits](./rate-limits.md)
