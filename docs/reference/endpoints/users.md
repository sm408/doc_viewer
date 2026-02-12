# Users Endpoint

This page covers user profile reads.

## Get user by id

`GET /v2/users/{id}`

## Search users

`GET /v2/users/search`

### Query params

| Name | Description |
| --- | --- |
| `q` | Search text |
| `limit` | Items per page |
| `cursor` | Pagination pointer |

## Troubleshooting

If results are empty, verify:

- Your token scope includes user read access.
- Search query is at least two characters.
