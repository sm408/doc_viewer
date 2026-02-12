# Posts Endpoint

This reference page describes post read operations.

## Get post by id

`GET /v2/posts/{id}`

### Parameters

| Name | Type | Required |
| --- | --- | --- |
| `id` | string | yes |
| `expand` | string[] | no |

### Example response

```json
{
  "id": "p_101",
  "text": "Hello docs",
  "author_id": "u_7"
}
```

## List posts

`GET /v2/posts`

Supports pagination with `cursor` and `limit`.
